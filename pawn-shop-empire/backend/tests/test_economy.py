import json
from pathlib import Path

from app import economy

ROOT = Path(__file__).resolve().parents[2]
CLIENT_CONFIG = ROOT / "unity/Assets/PawnShopEmpire/Resources/Config/economy.json"
SEED_CONFIG = ROOT / "backend/app/seed/economy.json"
CFG = json.loads(SEED_CONFIG.read_text())


def test_client_and_server_ship_the_same_config():
    assert CLIENT_CONFIG.read_bytes() == SEED_CONFIG.read_bytes(), "run scripts/sync-config.sh"


def test_reducer_matches_the_csharp_client():
    cases = json.loads((ROOT / "core-tests/vectors/parity.json").read_text())
    assert cases
    for case in cases:
        state = case.get("start") or economy.new_state(CFG)
        for i, (op, expected) in enumerate(zip(case["ops"], case["errors"], strict=True)):
            assert (economy.apply(CFG, state, op) or "") == expected, f"{case['name']} op {i}: {op}"
        assert state == case["final"], case["name"]


def test_accounts_stored_before_loans_existed_still_load():
    state = economy.new_state(CFG)
    for key in ("loans", "collection", "event", "branch"):
        del state[key]
    economy.upgrade_state(state)
    assert state == economy.new_state(CFG)
    assert economy.apply(CFG, state, {"type": "encounter", "result": "declined", "ts": 1_767_225_600}) is None


def test_config_validation_catches_mistakes():
    assert economy.validate_config(CFG) is None
    for mutate in (
        lambda c: c.update(schema_version=2),
        lambda c: c["products"][0].update(base_value=0),
        lambda c: c["products"][0].update(checks=["screen"]),
        lambda c: c["upgrades"][0]["costs"].pop(),
        lambda c: c.pop("negotiation"),
        lambda c: c["loans"].update(rates=[]),
        lambda c: c["restore"]["slots"].pop(),
        lambda c: c["events"]["pool"][0].update(category="cars"),
        lambda c: c["defects"]["rattle"].pop("repair_bp"),
        lambda c: c["xp"]["thresholds"].insert(3, 1),
    ):
        broken = json.loads(json.dumps(CFG))
        mutate(broken)
        assert economy.validate_config(broken)
