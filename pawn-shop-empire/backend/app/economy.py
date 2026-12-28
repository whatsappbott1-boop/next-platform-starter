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
        "encounters_this_day": 0, "last_ts": 0, "boost_until": 0,
        "items": {}, "upgrades": {}, "tools": [t["id"] for t in cfg["tools"] if t["cost"] == 0], "stats": {},
        "today": {"date": "", "stats": {}, "missions": [], "ads": {}},
        "achievements": [], "daily": {"last_date": "", "streak": 0}, "entitlements": [], "purchases": [],
    }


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


def _add_stat(s: State, key: str, amount: int) -> None:
    s["stats"][key] = s["stats"].get(key, 0) + amount
    s["today"]["stats"][key] = s["today"]["stats"].get(key, 0) + amount


def _add_reputation(cfg: Config, s: State, delta: int) -> None:
    s["reputation"] = max(0, min(cfg["reputation"]["max"], s["reputation"] + delta))


def _add_xp(cfg: Config, s: State, xp: int, ts: int) -> None:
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

    match op["type"]:
        case "item_bought":
            return _buy(cfg, s, op, ts)
        case "item_sold":
            return _sell(cfg, s, op, ts)
        case "item_scrapped":
            item = s["items"].get(op.get("uid"))
            if item is None:
                return "unknown_item"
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
            _add_stat(s, "fakes_exposed", 1)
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
            _add_stat(s, "upgrades", 1)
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
            if not s["items"] and s["cash"] < cfg["day"]["bailout_threshold"]:
                s["cash"] = cfg["day"]["bailout_cash"]
            _add_stat(s, "days", 1)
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
            s["cash"] += mul_bp(m["cash"], BP + cfg["missions"]["level_cash_bp"] * (s["level"] - 1))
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
    return "unknown_op"


def _buy(cfg: Config, s: State, op: dict, ts: int) -> str | None:
    p = _by_id(cfg["products"], op.get("product_id"))
    if p is None:
        return "unknown_product"
    if not op.get("uid") or op.get("price") is None or op.get("condition") is None or op.get("authentic") is None:
        return "malformed"
    if op["uid"] in s["items"]:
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
    if len(s["items"]) >= upgrade_value(cfg, s, "storage"):
        return "storage_full"
    value = item_value(cfg, p, op["condition"], op["rarity"], defects)
    if op["price"] < mul_bp(value, cfg["negotiation"]["min_buy_bp"]):
        return "price_too_low"
    if op["price"] > s["cash"]:
        return "insufficient_cash"

    s["cash"] -= op["price"]
    s["items"][op["uid"]] = {
        "product_id": p["id"], "condition": op["condition"], "rarity": op["rarity"], "authentic": op["authentic"],
        "defects": list(defects), "value": value, "cost": op["price"],
    }
    _add_stat(s, "bought", 1)
    _add_stat(s, "bought_" + p["category"], 1)
    rarity = RARITY_ORDER.index(op["rarity"])
    if rarity >= 2:
        _add_stat(s, "bought_rare", 1)
    if rarity >= 4:
        _add_stat(s, "bought_legendary", 1)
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
    if price > mul_bp(item["value"], cfg["negotiation"]["max_sell_bp"]) + 1:
        return "price_too_high"
    profit = max(0, price - item["cost"])
    s["cash"] += price
    del s["items"][op["uid"]]
    s["last_sale"] = {"uid": op["uid"], "profit": profit}
    _add_stat(s, "sold", 1)
    _add_stat(s, "sold_" + _by_id(cfg["products"], item["product_id"])["category"], 1)
    _add_stat(s, "profit", profit)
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
            _add_stat(s, "fakes_called", 1)
            _add_xp(cfg, s, cfg["xp"]["fake_called"], ts)
        case _:
            return "malformed"
    s["encounters_this_day"] += 1
    _add_stat(s, "encounters", 1)
    if inspections:
        _add_stat(s, "inspections", inspections)
    if found:
        _add_stat(s, "defects_found", found)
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
    _add_stat(s, "ads", 1)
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
        for key in ("valuation", "inspection", "defects", "day", "negotiation", "reputation", "level_rewards", "missions", "achievements", "daily_rewards", "gem_exchange", "ads", "iap", "limits"):
            if key not in cfg:
                return f"missing section {key}"
        s = new_state(cfg)
        for op in ({"type": "daily_claimed"}, {"type": "encounter", "result": "declined"}, {"type": "ad_reward", "ref": "gems"}):
            apply(cfg, s, {"ts": 1_767_225_600, **op})
    except (KeyError, TypeError, IndexError, AttributeError) as e:
        return f"malformed config: {type(e).__name__} {e}"
    return None
