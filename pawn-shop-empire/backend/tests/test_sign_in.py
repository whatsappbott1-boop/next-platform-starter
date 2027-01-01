"""Sign-in with stand-ins for Google's and Apple's servers: real signatures, real redirects, hostile answers."""

import json
import re
import secrets
import time
from urllib.parse import parse_qs, urlsplit

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa

from app.main import app
from app.services.sign_in import PROVIDERS, SignIn, challenge
from app.settings import get_settings


def pem(key) -> str:
    return key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()


class FakeProviders:
    """Answers the token and key requests. `people` maps one-time codes to who signed in with what nonce."""

    def __init__(self) -> None:
        self.key, self.stranger = (rsa.generate_private_key(65537, 2048) for _ in range(2))
        self.codes: dict[str, dict] = {}
        self.revoked: list[str] = []
        self.down = False

    def browser(self, url: str, subject: str, **claims) -> dict:
        """The player signs in on the provider's page; returns what the redirect carries."""
        q = {k: v[0] for k, v in parse_qs(urlsplit(url).query).items()}
        code = secrets.token_hex(8)
        provider = "google" if "google" in url else "apple"
        now = int(time.time())
        self.codes[code] = {"query": q, "provider": provider, "claims": {"iss": PROVIDERS[provider].issuers[0], "aud": q["client_id"], "sub": subject, "iat": now, "exp": now + 600, "nonce": q["nonce"], **claims}}
        return {"state": q["state"], "code": code}

    def __call__(self, r: httpx.Request) -> httpx.Response:
        if self.down:
            raise httpx.ConnectError("down")
        form = {k: v[0] for k, v in parse_qs(r.content.decode()).items()}
        if str(r.url) in (p.token for p in PROVIDERS.values()):
            data = self.codes.pop(form["code"], None)
            if data is None:
                return httpx.Response(400, json={"error": "invalid_grant"})
            if data["provider"] == "google":
                assert form["client_secret"] == "g-secret"
                assert challenge(form["code_verifier"]) == data["query"]["code_challenge"]
            else:
                assert jwt.decode(form["client_secret"], APPLE_KEY.public_key(), ["ES256"], audience="https://appleid.apple.com")["sub"] == "apple-service"
            key = self.stranger if data["claims"].pop("_forged", False) else self.key
            return httpx.Response(200, json={"id_token": jwt.encode(data["claims"], pem(key), "RS256", headers={"kid": "k1"}), "access_token": "a", "refresh_token": "r-" + data["claims"]["sub"]})
        if str(r.url) in (p.keys for p in PROVIDERS.values()):
            return httpx.Response(200, json={"keys": [{**json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(self.key.public_key())), "kid": "k1", "use": "sig"}]})
        if r.url.path == "/auth/revoke":
            self.revoked.append(form["token"])
            return httpx.Response(200)
        raise AssertionError(r.url)


APPLE_KEY = ec.generate_private_key(ec.SECP256R1())


@pytest.fixture
async def web(client, tmp_path):
    fake = FakeProviders()
    (tmp_path / "apple.p8").write_text(pem(APPLE_KEY))
    settings = get_settings().model_copy(update={
        "public_url": "https://game.example", "google_client_id": "google-client", "google_client_secret": "g-secret",
        "apple_service_id": "apple-service", "apple_team_id": "TEAM", "apple_sign_in_key_id": "KEY", "apple_sign_in_key_file": str(tmp_path / "apple.p8"),
    })
    before = app.state.sign_in
    async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as http:
        app.state.sign_in = SignIn(settings, http)
        yield fake
    app.state.sign_in = before


async def begin(client, player, provider="google") -> dict:
    r = await client.post("/v1/auth/sign-in/start", json={"provider": provider}, headers=player.headers)
    assert r.status_code == 200, r.text
    return r.json()


async def land(client, redirect: dict, **headers) -> httpx.Response:
    return await client.get("/v1/auth/sign-in/callback", params=redirect, headers={"X-Real-IP": secrets.token_hex(4), **headers})


def code_on(page: httpx.Response) -> str:
    return re.search(r"<strong>(\w{6})</strong>", page.text)[1]


async def finish(client, player, ticket: str, code: str, **kw) -> httpx.Response:
    return await client.post("/v1/auth/sign-in/finish", json={"ticket": ticket, "code": code, "device_secret": secrets.token_hex(32), "platform": "android", **kw}, headers=player.headers)


@pytest.mark.parametrize("provider", ["google", "apple"])
async def test_a_new_phone_finds_the_old_save(client, make_player, web, provider):
    me = secrets.token_hex(8)
    old = await make_player()
    await old.sync(old.buy("a"), old.met())
    started = await begin(client, old, provider)
    q = parse_qs(urlsplit(started["url"]).query)
    assert q["redirect_uri"] == ["https://game.example/v1/auth/sign-in/callback"]
    assert "email" not in started["url"] and "profile" not in started["url"]
    page = await land(client, web.browser(started["url"], me), **{"Accept-Language": "tr-TR,tr;q=0.9"})
    assert page.status_code == 200 and "Oyuna dön" in page.text and page.headers["cache-control"] == "no-store"
    assert (await finish(client, old, started["ticket"], code_on(page))).json() == {"status": "linked"}
    assert (await client.get("/v1/auth/sign-in", headers=old.headers)).json() == {"available": ["google", "apple"], "linked": [provider]}

    new = await make_player()
    started = await begin(client, new, provider)
    code = code_on(await land(client, web.browser(started["url"], me)))
    found = (await finish(client, new, started["ticket"], code)).json()
    assert found == {"status": "found", "level": 1, "day": 1}
    restored = (await finish(client, new, started["ticket"], code, take_over=True)).json()
    assert restored["status"] == "restored" and restored["tokens"]["player_id"] == old.tokens["player_id"]
    save = await client.get("/v1/save", headers={"Authorization": f"Bearer {restored['tokens']['access_token']}"})
    assert list(save.json()["state"]["items"]) == ["a"]
    assert (await finish(client, new, started["ticket"], code, take_over=True)).status_code == 404, "the ticket works once"


async def test_a_link_sent_to_a_stranger_opens_nothing(client, make_player, web):
    """The attacker starts the sign-in and lets the victim finish it in the browser. Without the code on the victim's screen it is worthless."""
    victim_id, victim, attacker = secrets.token_hex(8), await make_player(), await make_player()
    started = await begin(client, victim)
    assert (await finish(client, victim, started["ticket"], code_on(await land(client, web.browser(started["url"], victim_id))))).status_code == 200

    trap = await begin(client, attacker)
    code = code_on(await land(client, web.browser(trap["url"], victim_id)))
    other = await make_player()
    assert (await finish(client, other, trap["ticket"], code)).status_code == 404, "the ticket belongs to one player"
    for guess in ("AAAAAA", "BBBBBB", "CCCCCC", "DDDDDD", "EEEEEE"):
        assert (await finish(client, attacker, trap["ticket"], guess, take_over=True)).status_code == 404
    assert (await finish(client, attacker, trap["ticket"], code, take_over=True)).status_code == 404, "five guesses, then the door is shut"


@pytest.mark.parametrize("lie", [{"_forged": True}, {"aud": "another-app"}, {"iss": "https://evil.example"}, {"nonce": "replayed"}, {"exp": int(time.time()) - 3600}])
async def test_forged_answers_are_refused(client, make_player, web, lie):
    player = await make_player()
    started = await begin(client, player)
    page = await land(client, web.browser(started["url"], "someone", **lie))
    assert page.status_code == 400 and "<strong>" not in page.text


async def test_links_expire_work_once_and_survive_trouble(client, make_player, web):
    player = await make_player()
    started = await begin(client, player)
    redirect = web.browser(started["url"], "x1")
    assert (await land(client, redirect)).status_code == 200
    assert (await land(client, redirect)).status_code == 400, "state is single use"
    assert (await land(client, {"state": "made-up", "code": "x"})).status_code == 400
    assert (await land(client, {})).status_code == 400
    started = await begin(client, player)
    state = web.browser(started["url"], "x1")["state"]
    page = await land(client, {"state": state, "error": "<script>alert(1)</script>"})
    assert page.status_code == 400 and "<script>" not in page.text
    started = await begin(client, player)
    redirect = web.browser(started["url"], "x1")
    web.down = True
    assert (await land(client, redirect)).status_code == 400


async def test_deleting_the_account_gives_apples_token_back(client, make_player, web):
    player, me = await make_player(), secrets.token_hex(8)
    started = await begin(client, player, "apple")
    await finish(client, player, started["ticket"], code_on(await land(client, web.browser(started["url"], me))))
    export = (await client.get("/v1/me/export", headers=player.headers)).json()
    assert [i["provider"] for i in export["sign_in"]] == ["apple"] and me not in json.dumps(export)
    assert (await client.delete("/v1/me", headers=player.headers)).status_code == 204
    assert web.revoked == ["r-" + me]
    fresh = await make_player()
    started = await begin(client, fresh, "apple")
    assert (await finish(client, fresh, started["ticket"], code_on(await land(client, web.browser(started["url"], me))))).json() == {"status": "linked"}


async def test_unlinking_and_missing_configuration(client, make_player, web):
    player, me = await make_player(), secrets.token_hex(8)
    started = await begin(client, player)
    await finish(client, player, started["ticket"], code_on(await land(client, web.browser(started["url"], me))))
    assert (await client.delete("/v1/auth/sign-in/google", headers=player.headers)).status_code == 204
    assert (await client.get("/v1/auth/sign-in", headers=player.headers)).json()["linked"] == []
    app.state.sign_in = SignIn(get_settings(), app.state.http)
    assert (await client.get("/v1/auth/sign-in", headers=player.headers)).json()["available"] == []
    assert (await client.post("/v1/auth/sign-in/start", json={"provider": "google"}, headers=player.headers)).status_code == 503
