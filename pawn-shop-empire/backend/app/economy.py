"""Server-side economy reducer: a port of unity/Assets/PawnShopEmpire/Core/Ledger.cs.

Both sides use integer maths only. tests/test_economy.py replays operations recorded by the C# client
and requires identical state and identical errors, so a change on one side alone fails CI.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from math import isqrt
from typing import Any

BP = 10_000
MAX_INSPECTIONS_PER_ENCOUNTER = 6
MIN_ENCOUNTERS_PER_DAY = 3
GENUINE_SCRAP_BP = 2500
RARITY_ORDER = ["common", "uncommon", "rare", "epic", "legendary"]

State = dict[str, Any]
Config = dict[str, Any]


def _div(a: int, b: int) -> int:
    """C# integer division truncates towards zero; Python's floors."""
    q = abs(a) // abs(b)
    return q if (a >= 0) == (b >= 0) else -q


def mul_bp(value: int, bp: int) -> int:
    return _div(value * bp, BP)


def fnv1a(s: str) -> int:
    h = 2166136261
    for b in s.encode("ascii"):
        h = ((h ^ b) * 16777619) & 0xFFFFFFFF
    return h


def utc_date(ts: int) -> str:
    return datetime.fromtimestamp(ts, UTC).strftime("%Y-%m-%d")


def _by_id(items: list[dict], id_: str | None) -> dict | None:
    return next((i for i in items if i["id"] == id_), None)


def new_state(cfg: Config) -> State:
    return {
        "cash": cfg["start"]["cash"], "gems": cfg["start"]["gems"], "xp": 0, "level": 1, "reputation": cfg["start"]["reputation"], "day": 1,
        "encounters_this_day": 0, "last_ts": 0, "boost_until": 0, "branch": 0,
        "items": {}, "loans": {}, "collection": {}, "event": {"week": 0, "progress": 0, "claimed": []}, "upgrades": {}, "tools": [t["id"] for t in cfg["tools"] if t["cost"] == 0], "stats": {},
        "today": {"date": "", "stats": {}, "missions": [], "ads": {}},
        "achievements": [], "daily": {"last_date": "", "streak": 0}, "entitlements": [], "purchases": [],
    }


def upgrade_state(s: State) -> State:
    """Fields that were added after the first release, for accounts stored before that."""
    s.setdefault("branch", 0)
    s.setdefault("loans", {})
    s.setdefault("collection", {})
    s.setdefault("event", {"week": 0, "progress": 0, "claimed": []})
    return s


def upgrade_value(cfg: Config, s: State, id_: str) -> int:
    return _by_id(cfg["upgrades"], id_)["values"][s["upgrades"].get(id_, 0)]


def item_value(cfg: Config, product: dict, condition: int, rarity: str, defects: list[str]) -> int:
    val = cfg["valuation"]
    v = mul_bp(product["base_value"], val["condition_floor_bp"] + condition * val["condition_slope_bp"])
    v = mul_bp(v, val["rarity_bp"][rarity])
    for d in defects:
        v = mul_bp(v, BP - cfg["defects"][d]["penalty_bp"])
    return max(1, v)


def missions_for(cfg: Config, day: str) -> list[dict]:
    pool = list(cfg["missions"]["pool"])
    picked = []
    for i in range(cfg["missions"]["per_day"]):
        if not pool:
            break
        picked.append(pool.pop(fnv1a(f"{day}:{i}") % len(pool)))
    return picked


def week_of(ts: int) -> int:
    """Weeks since 1970, starting on Monday (UTC)."""
    return (ts // 86400 + 3) // 7


def event_for(cfg: Config, week: int) -> dict:
    return cfg["events"]["pool"][week % len(cfg["events"]["pool"])]


def level_cash(cfg: Config, s: State, cash: int) -> int:
    return mul_bp(cash, BP + cfg["missions"]["level_cash_bp"] * (s["level"] - 1))


def _add_stat(cfg: Config, s: State, key: str, amount: int) -> None:
    s["stats"][key] = s["stats"].get(key, 0) + amount
    s["today"]["stats"][key] = s["today"]["stats"].get(key, 0) + amount
    if event_for(cfg, s["event"]["week"])["stat"] == key:
        s["event"]["progress"] += amount


def _add_reputation(cfg: Config, s: State, delta: int) -> None:
    s["reputation"] = max(0, min(cfg["reputation"]["max"], s["reputation"] + delta))


def _add_xp(cfg: Config, s: State, xp: int, ts: int) -> None:
    if s["branch"] > 0:
        xp = mul_bp(xp, BP + cfg["branch"]["xp_bp"] * s["branch"])
    if ts < s["boost_until"]:
        xp = mul_bp(xp, cfg["xp"]["boost_bp"])
    s["xp"] += xp
    thresholds = cfg["xp"]["thresholds"]
    while s["level"] < len(thresholds) and s["xp"] >= thresholds[s["level"]]:
        s["level"] += 1
        s["gems"] += cfg["level_rewards"]["gems"]
        milestone = cfg["level_rewards"]["milestones"].get(str(s["level"]))
        if milestone:
            s["cash"] += milestone["cash"]
            s["gems"] += milestone["gems"]


def apply(cfg: Config, s: State, op: dict) -> str | None:
    """Applies one operation, or returns an error code and leaves the state unchanged (bar the clock)."""
    ts = max(op["ts"], s["last_ts"])
    day = utc_date(ts)
    s["last_ts"] = ts
    if s["today"]["date"] != day:
        s["today"] = {"date": day, "stats": {}, "missions": [], "ads": {}}
    week = week_of(ts)
    if s["event"]["week"] != week:
        s["event"] = {"week": week, "progress": 0, "claimed": []}

    match op["type"]:
        case "item_bought":
            return _buy(cfg, s, op, ts)
        case "item_sold":
            return _sell(cfg, s, op, ts)
        case "item_scrapped":
            item = s["items"].get(op.get("uid"))
            if item is None:
                return "unknown_item"
            if item["ready_day"] > s["day"]:
                return "at_bench"
            s["cash"] += mul_bp(item["value"], GENUINE_SCRAP_BP if item["authentic"] else cfg["valuation"]["counterfeit_value_bp"])
            del s["items"][op["uid"]]
            return None
        case "fake_exposed":
            item = s["items"].get(op.get("uid"))
            if item is None:
                return "unknown_item"
            if item["authentic"]:
                return "not_a_fake"
            s["cash"] = max(0, s["cash"] - mul_bp(item["value"], cfg["reputation"]["fake_fine_bp"]))
            _add_reputation(cfg, s, cfg["reputation"]["fake_exposed"])
            del s["items"][op["uid"]]
            _add_stat(cfg, s, "fakes_exposed", 1)
            return None
        case "encounter":
            return _encounter(cfg, s, op, ts)
        case "upgrade":
            u = _by_id(cfg["upgrades"], op.get("ref"))
            if u is None:
                return "unknown_upgrade"
            lvl = s["upgrades"].get(u["id"], 0)
            if lvl >= len(u["costs"]):
                return "max_level"
            if s["level"] < u["min_levels"][lvl]:
                return "level_too_low"
            if s["cash"] < u["costs"][lvl]:
                return "insufficient_cash"
            s["cash"] -= u["costs"][lvl]
            s["upgrades"][u["id"]] = lvl + 1
            _add_stat(cfg, s, "upgrades", 1)
            _add_xp(cfg, s, cfg["xp"]["upgrade"], ts)
            return None
        case "tool_bought":
            t = _by_id(cfg["tools"], op.get("ref"))
            if t is None:
                return "unknown_tool"
            if t["id"] in s["tools"]:
                return "already_owned"
            if s["level"] < t["min_level"]:
                return "level_too_low"
            if s["cash"] < t["cost"]:
                return "insufficient_cash"
            s["cash"] -= t["cost"]
            s["tools"].append(t["id"])
            return None
        case "expert_inspection":
            cost = cfg["inspection"]["expert_gem_cost"]
            if s["gems"] < cost:
                return "insufficient_gems"
            s["gems"] -= cost
            return None
        case "day_ended":
            if s["encounters_this_day"] < MIN_ENCOUNTERS_PER_DAY:
                return "day_not_finished"
            s["encounters_this_day"] = 0
            s["day"] += 1
            rent = cfg["day"]["rent_base"] + cfg["day"]["rent_per_level"] * (s["level"] - 1)
            s["cash"] = max(0, s["cash"] - rent)
            if not s["items"] and not s["loans"] and s["cash"] < cfg["day"]["bailout_threshold"]:
                s["cash"] = cfg["day"]["bailout_cash"]
            _add_stat(cfg, s, "days", 1)
            return None
        case "mission_claimed":
            m = _by_id(missions_for(cfg, day), op.get("ref"))
            if m is None:
                return "mission_not_active"
            if m["id"] in s["today"]["missions"]:
                return "already_claimed"
            if s["today"]["stats"].get(m["stat"], 0) < m["target"]:
                return "not_completed"
            s["today"]["missions"].append(m["id"])
            s["cash"] += level_cash(cfg, s, m["cash"])
            s["gems"] += m["gems"]
            return None
        case "achievement_claimed":
            a = _by_id(cfg["achievements"], op.get("ref"))
            if a is None:
                return "unknown_achievement"
            if a["id"] in s["achievements"]:
                return "already_claimed"
            if s["stats"].get(a["stat"], 0) < a["target"]:
                return "not_completed"
            s["achievements"].append(a["id"])
            s["gems"] += a["gems"]
            return None
        case "daily_claimed":
            last = s["daily"]["last_date"]
            if day <= last:
                return "already_claimed"
            consecutive = bool(last) and date.fromisoformat(last) + timedelta(days=1) == date.fromisoformat(day)
            s["daily"] = {"last_date": day, "streak": s["daily"]["streak"] + 1 if consecutive else 1}
            r = cfg["daily_rewards"][(s["daily"]["streak"] - 1) % len(cfg["daily_rewards"])]
            s["cash"] += r["cash"]
            s["gems"] += r["gems"]
            return None
        case "ad_reward":
            return _ad_reward(cfg, s, op, ts)
        case "gem_exchange":
            g = _by_id(cfg["gem_exchange"], op.get("ref"))
            if g is None:
                return "unknown_pack"
            if s["gems"] < g["gems"]:
                return "insufficient_gems"
            s["gems"] -= g["gems"]
            s["cash"] += g["cash"]
            return None
        case "loan_given":
            return _lend(cfg, s, op, ts)
        case "loan_repaid" | "loan_extended" | "loan_forfeited":
            return _settle_loan(cfg, s, op, ts)
        case "item_restored":
            return _restore(cfg, s, op, ts)
        case "event_claimed":
            tiers = event_for(cfg, week)["tiers"]
            ref = op.get("ref") or ""
            if not (ref.isascii() and ref.isdigit()) or int(ref) >= len(tiers):
                return "unknown_event"
            tier = int(ref)
            if tier in s["event"]["claimed"]:
                return "already_claimed"
            if s["event"]["progress"] < tiers[tier]["target"]:
                return "not_completed"
            s["event"]["claimed"].append(tier)
            s["cash"] += level_cash(cfg, s, tiers[tier]["cash"])
            s["gems"] += tiers[tier]["gems"]
            return None
        case "branch_opened":
            b = cfg["branch"]
            if s["branch"] >= b["max"]:
                return "max_level"
            if s["level"] < b["min_level"]:
                return "level_too_low"
            s["branch"] += 1
            s["cash"] = mul_bp(cfg["start"]["cash"], BP + b["cash_bp"] * s["branch"])
            s["gems"] += b["gems"]
            s.update(level=1, xp=0, encounters_this_day=0, items={}, loans={}, upgrades={})
            s.pop("last_sale", None)
            _add_stat(cfg, s, "branches", 1)
            return None
    return "unknown_op"


def _examine(cfg: Config, s: State, op: dict) -> tuple[str | None, dict]:
    """Shared by buying and lending: is this an item that a customer could have brought?"""
    error = _implausible(cfg, s, op)
    if error:
        return error, {}
    p = _by_id(cfg["products"], op["product_id"])
    defects = list(op.get("defects") or [])
    return None, {
        "product_id": p["id"], "condition": op["condition"], "rarity": op["rarity"], "authentic": op["authentic"], "defects": defects,
        "value": item_value(cfg, p, op["condition"], op["rarity"], defects), "cost": op["price"], "ready_day": 0, "cleaned": False,
    }


def _implausible(cfg: Config, s: State, op: dict) -> str | None:
    p = _by_id(cfg["products"], op.get("product_id"))
    if p is None:
        return "unknown_product"
    if not op.get("uid") or op.get("price") is None or op.get("condition") is None or op.get("authentic") is None:
        return "malformed"
    if op["uid"] in s["items"] or op["uid"] in s["loans"]:
        return "duplicate_item"
    if s["level"] < p["min_level"]:
        return "level_too_low"
    if not 1 <= op["condition"] <= 100:
        return "bad_condition"
    if cfg["rarity_tables"][p["rarity_table"]].get(op.get("rarity"), 0) <= 0:
        return "bad_rarity"
    defects = op.get("defects") or []
    if len(set(defects)) != len(defects) or any(d not in cfg["defects"] or cfg["defects"][d]["check"] not in p["checks"] for d in defects):
        return "bad_defect"
    return None


def _collect(cfg: Config, s: State, item: dict) -> None:
    """The shop owns something new: it counts for the collection."""
    rarity, best = RARITY_ORDER.index(item["rarity"]), s["collection"].get(item["product_id"])
    if best is None:
        s["collection"][item["product_id"]] = rarity
        _add_stat(cfg, s, "collected", 1)
    elif rarity > best:
        s["collection"][item["product_id"]] = rarity


def _lend(cfg: Config, s: State, op: dict, ts: int) -> str | None:
    error, item = _examine(cfg, s, op)
    if error:
        return error
    if all(r["bp"] != op.get("rate") for r in cfg["loans"]["rates"]):
        return "bad_rate"
    if len(s["loans"]) >= upgrade_value(cfg, s, "vault"):
        return "vault_full"
    if item["cost"] < mul_bp(item["value"], cfg["negotiation"]["min_buy_bp"]):
        return "price_too_low"
    flawless = item_value(cfg, _by_id(cfg["products"], item["product_id"]), item["condition"], item["rarity"], [])
    if item["cost"] > mul_bp(flawless, cfg["loans"]["max_bp"]):
        return "price_too_high"
    if item["cost"] > s["cash"]:
        return "insufficient_cash"
    s["cash"] -= item["cost"]
    loan = {"item": item, "principal": item["cost"], "rate_bp": op["rate"], "due_day": s["day"] + cfg["loans"]["term_days"], "extensions": 0}
    if op.get("ref") is not None:
        loan["customer"] = op["ref"]
    s["loans"][op["uid"]] = loan
    _add_stat(cfg, s, "loans", 1)
    _add_reputation(cfg, s, cfg["reputation"]["deal"])
    _add_xp(cfg, s, cfg["xp"]["loan"], ts)
    return None


def _settle_loan(cfg: Config, s: State, op: dict, ts: int) -> str | None:
    loan = s["loans"].get(op.get("uid"))
    if loan is None:
        return "unknown_item"
    if s["day"] < loan["due_day"]:
        return "not_due"
    if op["type"] == "loan_forfeited":
        del s["loans"][op["uid"]]
        s["items"][op["uid"]] = loan["item"]  # even into a full storage: the pledge is already in the building
        _add_stat(cfg, s, "forfeited", 1)
        _collect(cfg, s, loan["item"])
        return None
    repaid = op["type"] == "loan_repaid"
    if not repaid and loan["extensions"] >= cfg["loans"]["max_extensions"]:
        return "max_extensions"
    fee = max(1, mul_bp(loan["principal"], loan["rate_bp"]))
    s["cash"] += loan["principal"] + fee if repaid else fee
    if repaid:
        del s["loans"][op["uid"]]
    else:
        loan["extensions"] += 1
        loan["due_day"] = s["day"] + cfg["loans"]["term_days"]
    _add_stat(cfg, s, "loans_repaid" if repaid else "loans_extended", 1)
    _add_stat(cfg, s, "interest", fee)
    _add_stat(cfg, s, "profit", fee)
    _add_reputation(cfg, s, cfg["reputation"]["deal"] + (cfg["reputation"]["good_deal"] if repaid else 0))
    _add_xp(cfg, s, (cfg["xp"]["loan"] if repaid else 0) + isqrt(fee), ts)
    return None


def _restore(cfg: Config, s: State, op: dict, ts: int) -> str | None:
    """Cleans an item or repairs one defect. It stays on the workbench until the next shop day."""
    item, what, r = s["items"].get(op.get("uid")), op.get("ref"), cfg["restore"]
    if item is None:
        return "unknown_item"
    if item["ready_day"] > s["day"]:
        return "at_bench"
    condition, defects, needs = item["condition"], list(item["defects"]), 0
    if what == "clean":
        if item["cleaned"]:
            return "already_cleaned"
        if condition >= r["clean_cap"]:
            return "nothing_to_clean"
        condition, share = min(r["clean_cap"], condition + r["clean_points"]), r["clean_bp"]
    else:
        if what not in defects:
            return "unknown_defect"
        defects.remove(what)
        d = cfg["defects"][what]
        if d["repair_bench"] <= 0:
            return "not_repairable"
        share, needs = d["repair_bp"], d["repair_bench"]
    value = item_value(cfg, _by_id(cfg["products"], item["product_id"]), condition, item["rarity"], defects)
    cost = max(1, mul_bp(value - item["value"], share))
    bench = s["upgrades"].get("bench", 0)
    if bench < needs:
        return "bench_too_low"
    if sum(i["ready_day"] > s["day"] for i in s["items"].values()) >= r["slots"][bench]:
        return "bench_full"
    if s["cash"] < cost:
        return "insufficient_cash"
    s["cash"] -= cost
    item.update(condition=condition, defects=defects, value=value, cost=item["cost"] + cost, ready_day=s["day"] + 1, cleaned=item["cleaned"] or what == "clean")
    _add_stat(cfg, s, "restored", 1)
    _add_xp(cfg, s, cfg["xp"]["restore"], ts)
    return None


def _buy(cfg: Config, s: State, op: dict, ts: int) -> str | None:
    error, item = _examine(cfg, s, op)
    if error:
        return error
    if len(s["items"]) >= upgrade_value(cfg, s, "storage"):
        return "storage_full"
    if item["cost"] < mul_bp(item["value"], cfg["negotiation"]["min_buy_bp"]):
        return "price_too_low"
    if item["cost"] > s["cash"]:
        return "insufficient_cash"

    s["cash"] -= item["cost"]
    s["items"][op["uid"]] = item
    _add_stat(cfg, s, "bought", 1)
    _add_stat(cfg, s, "bought_" + _by_id(cfg["products"], item["product_id"])["category"], 1)
    _collect(cfg, s, item)
    rarity = RARITY_ORDER.index(op["rarity"])
    if rarity >= 2:
        _add_stat(cfg, s, "bought_rare", 1)
    if rarity >= 4:
        _add_stat(cfg, s, "bought_legendary", 1)
    _add_reputation(cfg, s, cfg["reputation"]["deal"])
    _add_xp(cfg, s, cfg["xp"]["buy"], ts)
    return None


def _sell(cfg: Config, s: State, op: dict, ts: int) -> str | None:
    item = s["items"].get(op.get("uid"))
    if item is None:
        return "unknown_item"
    price = op.get("price")
    if price is None or price <= 0:
        return "malformed"
    if item["ready_day"] > s["day"]:
        return "at_bench"
    if price > mul_bp(item["value"], cfg["negotiation"]["max_sell_bp"]) + 1:
        return "price_too_high"
    profit = max(0, price - item["cost"])
    s["cash"] += price
    del s["items"][op["uid"]]
    s["last_sale"] = {"uid": op["uid"], "profit": profit}
    _add_stat(cfg, s, "sold", 1)
    _add_stat(cfg, s, "sold_" + _by_id(cfg["products"], item["product_id"])["category"], 1)
    _add_stat(cfg, s, "profit", profit)
    _add_reputation(cfg, s, cfg["reputation"]["deal"] + (cfg["reputation"]["good_deal"] if profit > 0 else 0))
    _add_xp(cfg, s, cfg["xp"]["sell"] + isqrt(profit), ts)
    return None


def _encounter(cfg: Config, s: State, op: dict, ts: int) -> str | None:
    inspections, found = op.get("inspections") or 0, op.get("defects_found") or 0
    if not 0 <= inspections <= MAX_INSPECTIONS_PER_ENCOUNTER or not 0 <= found <= inspections:
        return "malformed"
    match op.get("result"):
        case "deal" | "declined":
            pass
        case "walkout":
            _add_reputation(cfg, s, cfg["reputation"]["walkout"])
        case "false_accusation":
            _add_reputation(cfg, s, cfg["reputation"]["false_accusation"])
        case "fake_called":
            _add_reputation(cfg, s, cfg["reputation"]["fake_called"])
            _add_stat(cfg, s, "fakes_called", 1)
            _add_xp(cfg, s, cfg["xp"]["fake_called"], ts)
        case _:
            return "malformed"
    s["encounters_this_day"] += 1
    _add_stat(cfg, s, "encounters", 1)
    if inspections:
        _add_stat(cfg, s, "inspections", inspections)
    if found:
        _add_stat(cfg, s, "defects_found", found)
    return None


def _ad_reward(cfg: Config, s: State, op: dict, ts: int) -> str | None:
    placement = op.get("ref")
    ad = cfg["ads"]["rewarded"].get(placement)
    if ad is None:
        return "unknown_placement"
    used = s["today"]["ads"].get(placement, 0)
    if used >= ad["daily_cap"]:
        return "daily_cap"
    if placement == "double_sale":
        if not s.get("last_sale"):
            return "no_sale"
        s["cash"] += min(ad["max_bonus"], s["last_sale"]["profit"])
        del s["last_sale"]
    elif placement == "xp_boost":
        s["boost_until"] = ts + cfg["xp"]["boost_minutes"] * 60
    elif placement == "gems":
        s["gems"] += ad["gems"]
    s["today"]["ads"][placement] = used + 1
    _add_stat(cfg, s, "ads", 1)
    return None


def grant_purchase(s: State, product: dict) -> None:
    """Server-only: credits a store-verified purchase."""
    s["cash"] += product["cash"]
    s["gems"] += product["gems"]
    if product.get("entitlement") and product["entitlement"] not in s["entitlements"]:
        s["entitlements"].append(product["entitlement"])
    if product["id"] not in s["purchases"]:
        s["purchases"].append(product["id"])


def validate_config(cfg: Config) -> str | None:
    """Same rules as GameConfig.Validate, plus a full dry run, so a typo cannot reach players."""
    try:
        if cfg["schema_version"] != 1:
            return "unsupported schema_version"
        x = cfg["xp"]["thresholds"]
        if len(x) < 2 or x[0] != 0 or any(b <= a for a, b in zip(x, x[1:])):
            return "xp thresholds must start at 0 and increase"
        if not cfg["products"]:
            return "no products"
        tools = {t["id"] for t in cfg["tools"]}
        for p in cfg["products"]:
            if p["base_value"] <= 0 or p["weight"] <= 0:
                return f"{p['id']}: bad value/weight"
            if p["category"] not in cfg["categories"]:
                return f"{p['id']}: unknown category"
            if p["rarity_table"] not in cfg["rarity_tables"]:
                return f"{p['id']}: unknown rarity table"
            for c in p["checks"]:
                if c not in cfg["checks"] or cfg["checks"][c]["tool"] not in tools:
                    return f"{p['id']}: bad check {c}"
            if p["fake_bp"] > 0 and not any(cfg["checks"][c]["authenticity"] for c in p["checks"]):
                return f"{p['id']}: can be fake but has no authenticity check"
        for u in cfg["upgrades"]:
            if len(u["costs"]) != len(u["min_levels"]) or len(u["values"]) != len(u["costs"]) + 1:
                return f"{u['id']}: upgrade arrays mismatch"
        personalities = {p["id"] for p in cfg["personalities"]}
        for c in cfg["customers"]:
            if c["personality"] not in personalities:
                return f"{c['id']}: unknown personality"
        for key in ("valuation", "inspection", "defects", "day", "negotiation", "reputation", "level_rewards", "missions", "achievements", "daily_rewards", "gem_exchange", "ads", "iap", "limits", "loans", "restore", "events", "branch", "orders", "tags"):
            if key not in cfg:
                return f"missing section {key}"
        if not cfg["loans"]["rates"] or cfg["loans"]["term_days"] < 1:
            return "bad loans"
        bench = _by_id(cfg["upgrades"], "bench")
        if _by_id(cfg["upgrades"], "vault") is None or bench is None or len(cfg["restore"]["slots"]) != len(bench["values"]):
            return "bad restore slots"
        for e in cfg["events"]["pool"]:
            if not e["tiers"] or ("category" in e and e["category"] not in cfg["categories"]) or not e["stat"]:
                return f"{e['id']}: bad event"
        for d in cfg["defects"].values():
            if d["repair_bench"] < 0 or d["repair_bp"] < 0:
                return "bad repair"
        s = new_state(cfg)
        for op in ({"type": "daily_claimed"}, {"type": "encounter", "result": "declined"}, {"type": "ad_reward", "ref": "gems"}):
            apply(cfg, s, {"ts": 1_767_225_600, **op})
    except (KeyError, TypeError, IndexError, AttributeError) as e:
        return f"malformed config: {type(e).__name__} {e}"
    return None
