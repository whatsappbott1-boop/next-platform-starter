"""Receipt and ad verification with stand-ins for the store servers and self-made certificate chains."""

import base64
import json
import secrets
import time
from datetime import UTC, datetime, timedelta
from urllib.parse import quote

import httpx
import jwt
import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.x509.oid import NameOID

from app.main import app
from app.services.admob import KEYS_URL, SsvVerifier
from app.services.receipts import APPLE_INTERMEDIATE_OID, APPLE_LEAF_OID, ReceiptVerifier
from app.settings import get_settings


def pem(key) -> bytes:
    return key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())


def make_chain() -> tuple[ec.EllipticCurvePrivateKey, list[bytes]]:
    def cert(cn, key, issuer_cn, issuer_key, ca, oid=None):
        name = lambda n: x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, n)])  # noqa: E731
        now = datetime.now(UTC)
        b = x509.CertificateBuilder().subject_name(name(cn)).issuer_name(name(issuer_cn)).public_key(key.public_key()).serial_number(x509.random_serial_number())
        b = b.not_valid_before(now - timedelta(days=1)).not_valid_after(now + timedelta(days=30)).add_extension(x509.BasicConstraints(ca, None), True)
        if oid:
            b = b.add_extension(x509.UnrecognizedExtension(oid, b"\x05\x00"), False)
        return b.sign(issuer_key, hashes.SHA256()).public_bytes(serialization.Encoding.DER)

    root, mid, leaf = (ec.generate_private_key(ec.SECP256R1()) for _ in range(3))
    return leaf, [cert("leaf", leaf, "mid", mid, False, APPLE_LEAF_OID), cert("mid", mid, "root", root, True, APPLE_INTERMEDIATE_OID), cert("root", root, "root", root, True)]


class FakeStores:
    def __init__(self) -> None:
        self.google: dict[str, dict] = {}
        self.apple: dict[str, dict] = {}
        self.leaf, self.chain = make_chain()
        self.down = False
        self.ad_key = ec.generate_private_key(ec.SECP256R1())

    def jws(self, tx: dict, leaf=None, chain=None) -> str:
        return jwt.encode(tx, pem(leaf or self.leaf), "ES256", headers={"x5c": [base64.b64encode(c).decode() for c in (chain or self.chain)]})

    def __call__(self, r: httpx.Request) -> httpx.Response:
        if self.down:
            raise httpx.ConnectError("down")
        if r.url.host == "oauth2.googleapis.com":
            return httpx.Response(200, json={"access_token": "t", "expires_in": 3600})
        if r.url.host == "androidpublisher.googleapis.com":
            assert r.headers["authorization"] == "Bearer t"
            product, token = r.url.path.split("/products/")[1].split("/tokens/")
            data = self.google.get(token)
            return httpx.Response(200, json=data) if data and data["_product"] == product else httpx.Response(404)
        if "storekit" in r.url.host:
            data = self.apple.get(r.url.path.rsplit("/", 1)[1])
            env = "Sandbox" if "sandbox" in r.url.host else "Production"
            if not data or data["env"] != env:
                return httpx.Response(404)
            return httpx.Response(200, json={"signedTransactionInfo": data["jws"]})
        if str(r.url) == KEYS_URL:
            return httpx.Response(200, json={"keys": [{"keyId": 7, "pem": self.ad_key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()}]})
        raise AssertionError(f"unexpected call to {r.url}")


@pytest.fixture
async def stores(client, tmp_path):
    fake = FakeStores()
    (tmp_path / "google.json").write_text(json.dumps({"client_email": "x@y", "private_key": pem(rsa.generate_private_key(65537, 2048)).decode()}))
    (tmp_path / "apple.p8").write_bytes(pem(ec.generate_private_key(ec.SECP256R1())))
    (tmp_path / "root.cer").write_bytes(fake.chain[2])
    settings = get_settings().model_copy(update={"google_service_account_file": str(tmp_path / "google.json"), "apple_private_key_file": str(tmp_path / "apple.p8"), "apple_root_cert_file": str(tmp_path / "root.cer"), "apple_key_id": "K", "apple_issuer_id": "I"})
    http = httpx.AsyncClient(transport=httpx.MockTransport(fake))
    before = app.state.receipts, app.state.ssv
    app.state.receipts, app.state.ssv = ReceiptVerifier(settings, http), SsvVerifier(http)
    yield fake
    app.state.receipts, app.state.ssv = before


def google_purchase(fake: FakeStores, product: str, **over) -> dict:
    token = secrets.token_hex(24)
    fake.google[token] = {"_product": product, "purchaseState": 0, "orderId": "GPA." + token[:8], **over}
    receipt = json.dumps({"Store": "GooglePlay", "TransactionID": token, "Payload": json.dumps({"json": json.dumps({"purchaseToken": token, "productId": product}), "signature": "s"})})
    return {"store": "google", "product_id": product, "transaction_id": token, "receipt": receipt}


def apple_purchase(fake: FakeStores, product: str, leaf=None, chain=None, env="Production", **over) -> dict:
    tid = str(secrets.randbelow(10**15))
    tx = {"transactionId": tid, "originalTransactionId": tid, "bundleId": "com.pawnshopempire.game", "productId": product, "type": "Consumable", "environment": env, **over}
    fake.apple[tid] = {"env": env, "jws": fake.jws(tx, leaf, chain)}
    return {"store": "apple", "product_id": product, "transaction_id": tid, "receipt": ""}


async def verify(p, body):
    return await p.client.post("/v1/purchases/verify", json=body, headers=p.headers)


async def test_google_purchase_is_credited_exactly_once(player, stores, make_player):
    body = google_purchase(stores, "mega_pack")
    r = await verify(player, body)
    assert (r.json()["status"], r.json()["state"]["gems"]) == ("granted", 1120)
    r = await verify(player, body)
    assert (r.json()["status"], r.json()["state"]["gems"]) == ("already_granted", 1120)
    thief = await make_player()
    assert (await verify(thief, body)).status_code == 422
    history = (await player.client.get("/v1/purchases/history", headers=player.headers)).json()["purchases"]
    assert [h["product_id"] for h in history] == ["mega_pack"]


async def test_google_rejects_cancelled_pending_and_invented_purchases(player, stores):
    assert (await verify(player, google_purchase(stores, "value_pack", purchaseState=1))).status_code == 422
    assert (await verify(player, google_purchase(stores, "value_pack", purchaseState=2))).json()["status"] == "pending"
    invented = google_purchase(FakeStores(), "ultimate_pack")
    assert (await verify(player, invented)).status_code == 422
    swapped = {**google_purchase(stores, "starter_pack"), "product_id": "ultimate_pack"}
    assert (await verify(player, swapped)).status_code == 422
    assert (await player.sync())["state"]["gems"] == 20


async def test_outage_is_retryable_and_grants_nothing(player, stores):
    body = google_purchase(stores, "value_pack")
    stores.down = True
    assert (await verify(player, body)).status_code == 503
    stores.down = False
    assert (await verify(player, body)).json()["status"] == "granted"


async def test_unconfigured_server_never_grants(player, client):
    r = await verify(player, google_purchase(FakeStores(), "value_pack"))
    assert r.status_code == 503


async def test_apple_purchase_and_sandbox_fallback(player, stores):
    assert (await verify(player, apple_purchase(stores, "value_pack"))).json()["state"]["gems"] == 300
    assert (await verify(player, apple_purchase(stores, "value_pack", env="Sandbox"))).json()["state"]["gems"] == 580


async def test_apple_forgeries_are_rejected(player, stores):
    leaf, chain = make_chain()
    for body in (
        apple_purchase(stores, "ultimate_pack", leaf=leaf, chain=chain),  # attacker's own chain
        apple_purchase(stores, "ultimate_pack", leaf=leaf),  # real chain, wrong key
        apple_purchase(stores, "ultimate_pack", leaf=leaf, chain=[chain[0], stores.chain[1], stores.chain[2]]),  # spliced leaf
        apple_purchase(stores, "ultimate_pack", bundleId="com.other.app"),
        apple_purchase(stores, "ultimate_pack", revocationDate=1),
        {**apple_purchase(stores, "starter_pack"), "product_id": "ultimate_pack"},
    ):
        assert (await verify(player, body)).status_code == 422
    assert (await player.sync())["state"]["gems"] == 20


async def test_no_ads_can_be_restored_on_a_fresh_install(player, stores, make_player):
    body = apple_purchase(stores, "no_ads", type="Non-Consumable")
    assert (await verify(player, body)).json()["state"]["entitlements"] == ["no_ads"]
    fresh = await make_player()
    r = (await verify(fresh, body)).json()
    assert (r["status"], r["state"]["entitlements"]) == ("granted", ["no_ads"])


async def test_admob_callbacks_must_be_signed(player, stores):
    def signed(key, **params) -> str:
        q = "&".join(f"{k}={quote(str(v))}" for k, v in params.items())
        sig = base64.urlsafe_b64encode(key.sign(q.encode(), ec.ECDSA(hashes.SHA256()))).decode().rstrip("=")
        return f"/v1/ads/ssv?{q}&signature={sig}&key_id=7"

    nonce = secrets.token_hex(8)
    params = dict(ad_unit="1", custom_data=nonce, reward_amount=2, reward_item="gems", timestamp=int(time.time() * 1000), transaction_id=secrets.token_hex(8), user_id=player.tokens["player_id"])
    url = signed(stores.ad_key, **params)
    c = player.client
    assert (await c.get(url.replace("reward_amount=2", "reward_amount=99"))).status_code == 403
    assert (await c.get(signed(ec.generate_private_key(ec.SECP256R1()), **params))).status_code == 403
    assert (await c.get("/v1/ads/ssv?user_id=1")).status_code == 403
    for _ in range(2):
        assert (await c.get(url)).json() == {"status": "ok"}
    op = {**player.op("ad_reward", ref="gems", nonce=nonce), "ts": int(time.time())}
    assert (await player.sync(op))["state"]["gems"] == 22
