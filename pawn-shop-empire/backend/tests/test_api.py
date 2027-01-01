import asyncio
import json
import secrets
import time

from sqlalchemy import text

from app import db


def statuses(reply: dict) -> list[str]:
    return [r.get("error") or r["status"] for r in reply["results"]]


async def sql(query: str, **kw):
    async with db._sessions() as s, s.begin():
        r = await s.execute(text(query), kw)
        return r.mappings().all() if r.returns_rows else None


async def test_health(client):
    assert (await client.get("/healthz")).json() == {"status": "ok"}
    assert (await client.get("/readyz")).json() == {"postgres": "ok", "redis": "ok"}


async def test_new_player_starts_with_the_configured_balance(player):
    r = await player.sync()
    assert (r["state"]["cash"], r["state"]["gems"], r["revision"]) == (1000, 20, 0)


async def test_buy_and_sell_round_trip(player):
    r = await player.sync(player.buy("a"), player.met(), player.op("item_sold", uid="a", price=140), player.met())
    assert statuses(r) == ["applied"] * 4
    assert r["state"]["cash"] == 1060
    save = (await player.client.get("/v1/save", headers=player.headers)).json()
    assert save["state"] == r["state"]
    ledger = (await player.client.get("/v1/purchases/transactions", headers=player.headers)).json()["transactions"]
    assert sum(t["cash"] for t in ledger) == 60


async def test_resending_a_batch_changes_nothing(player):
    ops = [player.buy("a"), player.met(), player.op("daily_claimed")]
    first = await player.sync(*ops)
    again = await player.sync(*ops)
    assert statuses(again) == ["duplicate"] * 3
    assert again["state"] == first["state"]


async def test_parallel_replays_credit_once(player):
    op = player.op("daily_claimed")
    replies = await asyncio.gather(*(player.sync(op) for _ in range(8)))
    assert sorted(s for r in replies for s in statuses(r)) == ["applied"] + ["duplicate"] * 7
    assert replies[0]["state"]["cash"] == 1150


async def test_cheating_is_rejected(player):
    now = int(time.time())
    r = await player.sync(
        player.buy("a", price=1),
        {**player.met(), "type": "iap_grant", "ref": "ultimate_pack"},
        player.buy("b", product_id="violin", price=900),
        player.op("item_sold", uid="never-bought", price=10**9),
        player.op("mission_claimed", ref="earn_profit"),
        player.op("achievement_claimed", ref="profit_1m"),
        {**player.op("daily_claimed"), "ts": now + 86400},
    )
    assert "applied" not in statuses(r)
    assert statuses(r)[-1] == "future_timestamp"
    assert (r["state"]["cash"], r["state"]["gems"]) == (1000, 20)


async def test_the_reply_names_the_oldest_supported_app(player, monkeypatch):
    from app.settings import get_settings

    assert (await player.sync())["min_app_version"] == ""
    monkeypatch.setattr(get_settings(), "min_app_version", "1.2.0")
    assert (await player.sync())["min_app_version"] == "1.2.0"


async def test_unknown_fields_and_huge_batches_are_refused(player):
    bad = {**player.buy("a"), "cash": 999999}
    assert (await player.client.post("/v1/sync", json={"ops": [bad]}, headers=player.headers)).status_code == 422
    many = [player.met() for _ in range(501)]
    assert (await player.client.post("/v1/sync", json={"ops": many}, headers=player.headers)).status_code == 422


async def test_superhuman_speed_is_rejected(player):
    ops = [player.op("encounter", dt=1, result="declined") for _ in range(120)]
    s = statuses(await player.sync(*ops))
    assert 40 <= s.count("applied") <= 70
    assert "too_fast" in s


async def test_deals_need_customers(player):
    s = statuses(await player.sync(player.buy("a"), player.buy("b"), player.met(), player.buy("c")))
    assert s == ["applied", "deal_without_customer", "applied", "applied"]


async def test_client_blob_from_a_stale_device_is_ignored(player):
    await player.sync(player.buy("a"), player.met(), client_blob="first")
    await player.sync(client_blob="stale", base_revision=0)
    assert (await player.client.get("/v1/save", headers=player.headers)).json()["client_blob"] == "first"


async def test_gem_ads_wait_for_admob(player):
    nonce = secrets.token_hex(8)
    op = player.op("ad_reward", ref="gems", nonce=nonce)
    op["ts"] = int(time.time()) - 5
    assert statuses(await player.sync(op)) == ["deferred"]
    await sql("insert into ad_verifications (transaction_id, user_id, nonce, ad_unit) values (:t, cast(:u as uuid), :n, 'x')", t=secrets.token_hex(8), u=player.tokens["player_id"], n=nonce)
    r = await player.sync(op)
    assert statuses(r) == ["applied"]
    assert r["state"]["gems"] == 22
    reuse = {**player.op("ad_reward", ref="gems", nonce=nonce), "ts": int(time.time())}
    assert statuses(await player.sync(reuse)) == ["deferred"]


async def test_unverified_gem_ads_expire(player):
    assert statuses(await player.sync(player.op("ad_reward", ref="gems", nonce="nope"))) == ["ad_not_verified"]


async def test_tokens_rotate_and_reuse_revokes_everything(player):
    c, old = player.client, player.tokens["refresh_token"]
    new = (await c.post("/v1/auth/refresh", json={"refresh_token": old})).json()
    assert new["refresh_token"] != old
    stolen = await c.post("/v1/auth/refresh", json={"refresh_token": old})
    assert (stolen.status_code, stolen.json()["detail"]) == (401, "token_reused")
    assert (await c.post("/v1/auth/refresh", json={"refresh_token": new["refresh_token"]})).status_code == 401
    pid = player.tokens["player_id"]
    assert (await player.login()).tokens["player_id"] == pid


async def test_requests_without_a_valid_token_fail(client, player):
    assert (await client.get("/v1/save")).status_code == 401
    assert (await client.get("/v1/save", headers={"Authorization": "Bearer x.y.z"})).status_code == 401
    import jwt

    forged = jwt.encode({"sub": player.tokens["player_id"], "exp": time.time() + 999}, "a" * 40, "HS256")
    assert (await client.get("/v1/save", headers={"Authorization": f"Bearer {forged}"})).status_code == 401


async def test_simultaneous_first_logins_make_one_account(client):
    secret = secrets.token_hex(32)
    rs = await asyncio.gather(*(client.post("/v1/auth/guest", json={"device_secret": secret, "platform": "ios"}, headers={"X-Real-IP": "race"}) for _ in range(6)))
    assert len({r.json()["player_id"] for r in rs}) == 1


async def test_transfer_code_moves_an_account_once(player, client):
    await player.sync(player.buy("a"), player.met())
    code = (await client.post("/v1/auth/transfer-code", headers=player.headers)).json()["code"]
    body = {"code": code.lower(), "device_secret": secrets.token_hex(32), "platform": "ios"}
    moved = await client.post("/v1/auth/redeem-transfer-code", json=body)
    assert moved.json()["player_id"] == player.tokens["player_id"]
    assert (await client.post("/v1/auth/redeem-transfer-code", json={**body, "device_secret": secrets.token_hex(32)})).status_code == 404


async def test_code_guessing_is_rate_limited(client):
    codes = [(await client.post("/v1/auth/redeem-transfer-code", json={"code": "AAAAABBBBB", "device_secret": secrets.token_hex(32), "platform": "ios"}, headers={"X-Real-IP": "attacker"})).status_code for _ in range(12)]
    assert codes == [404] * 10 + [429] * 2


async def test_account_export_and_deletion(player, client):
    await player.sync(player.buy("a"), player.met())
    event = {"id": secrets.token_hex(8), "name": "product_sold", "ts": int(time.time()), "session": "s", "props": {"price": 10}}
    await client.post("/v1/analytics/events", json={"events": [event]}, headers=player.headers)
    data = (await client.get("/v1/me/export", headers=player.headers)).json()
    assert [e["name"] for e in data["statistics"]] == ["product_sold"]
    assert data["state"]["items"]["a"]["product_id"] == "phone_basic"
    assert (await client.delete("/v1/me", headers=player.headers)).status_code == 204
    assert (await client.get("/v1/save", headers=player.headers)).status_code == 401
    assert (await sql("select count(*) n from transactions where user_id = cast(:u as uuid)", u=player.tokens["player_id"]))[0]["n"] == 0


async def test_analytics_are_idempotent_and_validated(player, client):
    e = {"id": secrets.token_hex(8), "name": "product_sold", "ts": int(time.time()), "session": "s", "props": {"price": 10}}
    for _ in range(2):
        assert (await client.post("/v1/analytics/events", json={"events": [e]}, headers=player.headers)).status_code == 202
    assert (await sql("select count(*) n from analytics_events where id = :i", i=e["id"]))[0]["n"] == 1
    assert (await client.post("/v1/analytics/events", json={"events": [{**e, "name": "DROP TABLE"}]}, headers=player.headers)).status_code == 422


async def test_database_itself_refuses_negative_money(player):
    import pytest
    from sqlalchemy.exc import IntegrityError

    with pytest.raises(IntegrityError):
        await sql("update player_currencies set gems = -1 where user_id = cast(:u as uuid)", u=player.tokens["player_id"])


async def test_admin_area(client, cfg, player):
    auth = ("admin", "letmein")
    assert (await client.get("/admin/")).status_code == 401
    assert (await client.get("/admin/", auth=("admin", "wrong"))).status_code == 401
    crash = {"id": secrets.token_hex(8), "name": "crash", "ts": int(time.time()), "props": {"message": "<script>alert(1)</script>", "version": "1.0"}}
    await client.post("/v1/analytics/events", json={"events": [crash]}, headers=player.headers)
    page = await client.get("/admin/", auth=auth)
    assert page.status_code == 200
    assert "<script>alert" not in page.text and "&lt;script&gt;" in page.text

    broken = json.loads(json.dumps(cfg))
    broken["products"][0]["base_value"] = 0
    assert (await client.put("/admin/config", json={"config": broken}, auth=auth)).status_code == 422

    tuned = json.loads(json.dumps(cfg))
    tuned["start"]["cash"] = 1500
    version = (await client.put("/admin/config", json={"config": tuned, "note": "richer start"}, auth=auth)).json()["version"]
    try:
        live = (await client.get("/v1/config?have=1")).json()
        assert (live["version"], live["config"]["start"]["cash"], live["config"]["config_version"]) == (version, 1500, version)
        assert (await client.get(f"/v1/config?have={version}")).status_code == 304
        # A client that is still on version 1 keeps being judged by version 1.
        assert statuses(await player.sync(player.buy("cfg"), player.met())) == ["applied"] * 2
    finally:
        assert (await client.post("/admin/config/1/activate", auth=auth)).status_code == 200


async def test_legal_pages_need_the_operator_and_then_speak_three_languages(client, monkeypatch):
    from app.routers import legal
    from app.settings import get_settings

    s = get_settings()
    legal.page.cache_clear()
    assert (await client.get("/privacy")).status_code == 503
    assert (await client.get("/app-ads.txt")).status_code == 404
    for name, value in dict(operator_name="Test & Co", operator_address="1 Test Street", operator_country="Testland", contact_email="help@example.org", admob_publisher_id="pub-123").items():
        monkeypatch.setattr(s, name, value)
    try:
        for page in ("privacy", "terms", "delete-account"):
            for lang, word in (("en", "server"), ("de", "Server"), ("tr", "sunucu")):
                r = await client.get(f"/{page}?lang={lang}")
                assert r.status_code == 200 and word in r.text and f'<html lang="{lang}">' in r.text
                assert "Test &amp; Co" in r.text and "help@example.org" in r.text and "**" not in r.text and "{" not in r.text.split("<main>")[1]
        assert '<html lang="de">' in (await client.get("/privacy", headers={"Accept-Language": "de-DE,de;q=0.9"})).text
        assert '<html lang="en">' in (await client.get("/privacy", headers={"Accept-Language": "fr"})).text
        assert (await client.get("/app-ads.txt")).text == "google.com, pub-123, DIRECT, f08c47fec0942fa0\n"
    finally:
        legal.page.cache_clear()


async def test_loans_and_repairs_survive_the_database(client, make_player, cfg):
    p = await make_player()
    pledge = {"product_id": "phone_basic", "condition": 50, "rarity": "common", "authentic": True, "defects": ["dead_pixels"], "price": 40}
    r = await p.sync(p.op("loan_given", uid="p", ref="c03", rate=2000, **pledge), p.met(), p.buy("a", condition=50, price=70), p.met(), p.op("item_restored", uid="a", ref="clean"), p.met("declined"), p.op("day_ended"))
    assert [x["status"] for x in r["results"]] == ["applied"] * 7, r["results"]
    state = (await client.get("/v1/save", headers=p.headers)).json()["state"]
    assert state == r["state"]
    assert state["loans"]["p"] == {"item": {**{k: pledge[k] for k in ("product_id", "condition", "rarity", "authentic", "defects")}, "value": state["loans"]["p"]["item"]["value"], "cost": 40, "ready_day": 0, "cleaned": False},
                                   "principal": 40, "rate_bp": 2000, "due_day": 1 + cfg["loans"]["term_days"], "extensions": 0, "customer": "c03"}
    assert (state["items"]["a"]["condition"], state["items"]["a"]["cleaned"], state["items"]["a"]["ready_day"]) == (65, True, 2)
    for _ in range(3):
        r = await p.sync(p.met("declined"), p.met("declined"), p.met("declined"), p.op("day_ended"))
    cash = r["state"]["cash"]
    r = await p.sync(p.op("loan_repaid", uid="p", ref="c03"), p.met(), p.op("loan_repaid", uid="p", ref="c03"))
    assert [x["status"] for x in r["results"]] == ["applied", "applied", "rejected"]
    assert r["state"]["cash"] == cash + 48 and r["state"]["loans"] == {}


async def test_lending_needs_a_customer_too(client, make_player):
    p = await make_player()
    loan = lambda uid: p.op("loan_given", uid=uid, ref="c01", rate=2000, product_id="phone_basic", condition=80, rarity="common", authentic=True, defects=[], price=60)  # noqa: E731
    r = await p.sync(loan("a"), loan("b"))
    assert [x.get("error") for x in r["results"]] == [None, "deal_without_customer"]
