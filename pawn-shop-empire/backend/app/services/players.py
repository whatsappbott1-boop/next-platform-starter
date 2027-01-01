"""Loads and stores the reducer state from its relational tables."""

import json
import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import delete, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from .. import economy
from ..models import AdVerification, DailyReward, GameConfiguration, Mission, PlayerCurrencies, PlayerInventory, PlayerProfile, PlayerProgress, Transaction, User
from ..settings import Settings

COLUMNS = {"cash", "gems", "level", "xp", "reputation", "day", "items"}
MAX_CLOCK_SKEW = 300
SSV_WAIT_SECONDS = 24 * 3600
# Each of these needs a customer at the counter.
DEALS = {"item_bought", "item_sold", "loan_given", "loan_repaid", "loan_extended"}
DEAL_STATS = ("bought", "sold", "loans", "loans_repaid", "loans_extended")


async def active_config(s: AsyncSession) -> GameConfiguration:
    return (await s.scalars(select(GameConfiguration).where(GameConfiguration.active))).one()


async def config_for(s: AsyncSession, version: int, settings: Settings) -> GameConfiguration:
    """Offline clients may have played under a config retired days ago; judge them by the rules they saw."""
    cutoff = datetime.now(UTC) - timedelta(days=settings.config_grace_days)
    row = await s.scalar(select(GameConfiguration).where(GameConfiguration.version == version, or_(GameConfiguration.active, GameConfiguration.retired_at > cutoff)))
    return row or await active_config(s)


async def create(s: AsyncSession, cfg: dict) -> User:
    user = User()
    s.add(user)
    await s.flush()
    s.add(PlayerProfile(user_id=user.id, revision=0, anchor_ts=0, client_blob=""))
    state = economy.new_state(cfg)
    s.add(PlayerCurrencies(user_id=user.id, cash=state["cash"], gems=state["gems"]))
    s.add(PlayerProgress(user_id=user.id, **{k: state[k] for k in ("level", "xp", "reputation", "day")}, details=_details(state)))
    await s.flush()
    return user


def _details(state: dict) -> dict:
    return {k: v for k, v in state.items() if k not in COLUMNS}


async def lock(s: AsyncSession, user_id: uuid.UUID) -> PlayerProfile:
    return (await s.scalars(select(PlayerProfile).where(PlayerProfile.user_id == user_id).with_for_update())).one()


async def load(s: AsyncSession, user_id: uuid.UUID) -> dict:
    cur = (await s.scalars(select(PlayerCurrencies).where(PlayerCurrencies.user_id == user_id))).one()
    pro = (await s.scalars(select(PlayerProgress).where(PlayerProgress.user_id == user_id))).one()
    items = await s.scalars(select(PlayerInventory).where(PlayerInventory.user_id == user_id).order_by(PlayerInventory.position))
    state = json.loads(json.dumps(pro.details))
    state.update(cash=cur.cash, gems=cur.gems, level=pro.level, xp=pro.xp, reputation=pro.reputation, day=pro.day)
    state["items"] = {i.uid: {"product_id": i.product_id, "condition": i.condition, "rarity": i.rarity, "authentic": i.authentic, "defects": list(i.defects), "value": i.value, "cost": i.cost, "ready_day": i.ready_day, "cleaned": i.cleaned} for i in items}
    return economy.upgrade_state(state)


async def store(s: AsyncSession, user_id: uuid.UUID, state: dict) -> None:
    cur = (await s.scalars(select(PlayerCurrencies).where(PlayerCurrencies.user_id == user_id))).one()
    cur.cash, cur.gems = state["cash"], state["gems"]
    pro = (await s.scalars(select(PlayerProgress).where(PlayerProgress.user_id == user_id))).one()
    pro.level, pro.xp, pro.reputation, pro.day, pro.details = state["level"], state["xp"], state["reputation"], state["day"], _details(state)
    existing = {i.uid: i for i in await s.scalars(select(PlayerInventory).where(PlayerInventory.user_id == user_id))}
    gone = existing.keys() - state["items"].keys()
    if gone:
        await s.execute(delete(PlayerInventory).where(PlayerInventory.user_id == user_id, PlayerInventory.uid.in_(gone)))
    owned = state["stats"].get("bought", 0) + state["stats"].get("forfeited", 0)
    for position, (uid, item) in enumerate(state["items"].items()):
        if row := existing.get(uid):
            for k, v in item.items():
                if getattr(row, k) != v:  # cleaned or repaired
                    setattr(row, k, v)
        else:
            s.add(PlayerInventory(user_id=user_id, uid=uid, position=owned * 100 + position, **item))
    await s.flush()


def _guard(cfg: dict, state: dict, op: dict, anchor: int, now: int) -> str | None:
    """Checks that only make sense on the server: honest clocks and humanly possible speed."""
    if op["ts"] > now + MAX_CLOCK_SKEW:
        return "future_timestamp"
    stats = state["stats"]
    encounters = stats.get("encounters", 0)
    if op["type"] == "encounter":
        allowed = (max(op["ts"], state["last_ts"]) - anchor) // cfg["limits"]["min_seconds_per_deal"] + cfg["limits"]["deal_burst"]
        if encounters >= allowed:
            return "too_fast"
    if op["type"] in DEALS and sum(stats.get(k, 0) for k in DEAL_STATS) > encounters:
        return "deal_without_customer"
    return None


async def replay(s: AsyncSession, profile: PlayerProfile, created_at: datetime, state: dict, cfg: dict, ops: list[dict], settings: Settings) -> list[dict]:
    """Applies client operations in order. Every id is answered: applied, duplicate, rejected or deferred."""
    user_id = profile.user_id
    now = int(datetime.now(UTC).timestamp())
    if profile.anchor_ts == 0 and ops:
        # First contact. Play before the account existed (offline install) counts, up to a limit.
        profile.anchor_ts = max(min(ops[0]["ts"], now), int(created_at.timestamp()) - settings.offline_grace_days * 86400)
    known = set(await s.scalars(select(Transaction.op_id).where(Transaction.user_id == user_id, Transaction.op_id.in_([o["id"] for o in ops]))))
    results: list[dict] = []
    rows: list[dict] = []
    for op in ops:
        if op["id"] in known:
            results.append({"id": op["id"], "status": "duplicate"})
            continue
        error = _guard(cfg, state, op, profile.anchor_ts, now)
        verification = None
        if error is None and op["type"] == "ad_reward" and op.get("ref") in cfg["ads"]["require_ssv"]:
            verification = await s.scalar(select(AdVerification).where(AdVerification.nonce == (op.get("nonce") or ""), AdVerification.user_id == user_id, AdVerification.consumed.is_(False)).with_for_update())
            if verification is None:
                if now - op["ts"] < SSV_WAIT_SECONDS:
                    results.append({"id": op["id"], "status": "deferred"})
                    continue
                error = "ad_not_verified"
        cash, gems = state["cash"], state["gems"]
        error = error or economy.apply(cfg, state, op)
        if error:
            results.append({"id": op["id"], "status": "rejected", "error": error})
            continue
        known.add(op["id"])
        if verification is not None:
            verification.consumed = True
        rows.append({"user_id": user_id, "op_id": op["id"], "type": op["type"], "client_ts": op["ts"], "cash_delta": state["cash"] - cash, "gems_delta": state["gems"] - gems,
                     "payload": {k: v for k, v in op.items() if k not in ("id", "type", "ts") and v is not None}})
        if op["type"] == "daily_claimed":
            await s.execute(insert(DailyReward).values(user_id=user_id, reward_date=date.fromisoformat(state["daily"]["last_date"]), streak=state["daily"]["streak"], cash=state["cash"] - cash, gems=state["gems"] - gems))
        elif op["type"] == "mission_claimed":
            await s.execute(insert(Mission).values(user_id=user_id, mission_date=date.fromisoformat(state["today"]["date"]), mission_id=op["ref"]))
        results.append({"id": op["id"], "status": "applied"})
    if rows:
        await s.execute(insert(Transaction), rows)
    _flag_luck(profile, state)
    return results


def _flag_luck(profile: PlayerProfile, state: dict) -> None:
    """Item rolls happen on the device. Impossible luck is not blocked, only marked for review on the dashboard."""
    bought = state["stats"].get("bought", 0)
    if bought >= 100 and profile.flagged is None:
        if state["stats"].get("bought_rare", 0) > bought * 0.55 or state["stats"].get("bought_legendary", 0) > max(5, bought * 0.08):
            profile.flagged = "improbable item rarity"
