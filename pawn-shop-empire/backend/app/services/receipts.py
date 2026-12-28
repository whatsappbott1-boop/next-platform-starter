"""Purchase verification against Google Play and the App Store. The client's word is never enough."""

import base64
import hashlib
import json
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import quote

import httpx
import jwt
from cryptography import x509
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric import ec

from ..settings import Settings


class Invalid(Exception):
    """The store says this purchase is not valid. Final."""


class Unavailable(Exception):
    """Could not get an answer. The client keeps the receipt and retries."""


@dataclass(frozen=True)
class Verified:
    transaction_key: str
    order_id: str
    product_id: str
    environment: str
    pending: bool = False


# Apple marks its App Store signing certificates with these extensions.
APPLE_LEAF_OID = x509.ObjectIdentifier("1.2.840.113635.100.6.11.1")
APPLE_INTERMEDIATE_OID = x509.ObjectIdentifier("1.2.840.113635.100.6.2.1")
APPLE_HOSTS = {"Production": "https://api.storekit.itunes.apple.com", "Sandbox": "https://api.storekit-sandbox.itunes.apple.com"}


class ReceiptVerifier:
    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self.settings = settings
        self.http = http
        self._google_token: tuple[str, float] = ("", 0)

    async def verify(self, store: str, product_id: str, transaction_id: str, receipt: str) -> Verified:
        try:
            if store == "google":
                return await self._google(product_id, receipt)
            return await self._apple(product_id, transaction_id)
        except httpx.HTTPError as e:
            raise Unavailable(type(e).__name__) from e

    # ------------------------------------------------------------ Google Play

    async def _google(self, product_id: str, receipt: str) -> Verified:
        if not self.settings.google_service_account_file:
            raise Unavailable("google verification is not configured")
        try:
            # Unity IAP: {"Store","TransactionID","Payload": "{\"json\": \"{...purchaseToken...}\", ...}"}
            payload = json.loads(json.loads(receipt)["Payload"])
            token = json.loads(payload["json"])["purchaseToken"]
            if not isinstance(token, str) or not 20 <= len(token) <= 2000:
                raise ValueError
        except (ValueError, KeyError, TypeError) as e:
            raise Invalid("malformed receipt") from e
        url = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{self.settings.google_package_name}/purchases/products/{quote(product_id, safe='')}/tokens/{quote(token, safe='')}"
        r = await self.http.get(url, headers={"Authorization": f"Bearer {await self._google_access_token()}"})
        if r.status_code in (400, 404, 410):
            raise Invalid(f"google answered {r.status_code}")
        if r.status_code != 200:
            raise Unavailable(f"google answered {r.status_code}")
        data = r.json()
        state = data.get("purchaseState", 0)
        if state == 1:
            raise Invalid("purchase was cancelled")
        if data.get("productId", product_id) != product_id:
            raise Invalid("product mismatch")
        key = base64.urlsafe_b64encode(hashlib.sha256(token.encode()).digest()).decode()
        return Verified(key, data.get("orderId", ""), product_id, "sandbox" if data.get("purchaseType") == 0 else "production", pending=state == 2)

    async def _google_access_token(self) -> str:
        token, expires = self._google_token
        if time.time() < expires - 60:
            return token
        account = json.loads(Path(self.settings.google_service_account_file).read_text())
        now = int(time.time())
        assertion = jwt.encode({"iss": account["client_email"], "scope": "https://www.googleapis.com/auth/androidpublisher", "aud": "https://oauth2.googleapis.com/token", "iat": now, "exp": now + 3600}, account["private_key"], "RS256")
        r = await self.http.post("https://oauth2.googleapis.com/token", data={"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion})
        if r.status_code != 200:
            raise Unavailable(f"google oauth answered {r.status_code}")
        self._google_token = (r.json()["access_token"], now + r.json().get("expires_in", 3600))
        return self._google_token[0]

    # ------------------------------------------------------------ App Store

    async def _apple(self, product_id: str, transaction_id: str) -> Verified:
        s = self.settings
        if not (s.apple_private_key_file and s.apple_root_cert_file and s.apple_key_id and s.apple_issuer_id):
            raise Unavailable("apple verification is not configured")
        if not transaction_id.isdigit():
            raise Invalid("malformed transaction id")
        now = int(time.time())
        bearer = jwt.encode({"iss": s.apple_issuer_id, "iat": now, "exp": now + 600, "aud": "appstoreconnect-v1", "bid": s.apple_bundle_id}, Path(s.apple_private_key_file).read_text(), "ES256", headers={"kid": s.apple_key_id})
        for environment, host in APPLE_HOSTS.items():
            if environment == "Sandbox" and not s.apple_allow_sandbox:
                break
            r = await self.http.get(f"{host}/inApps/v1/transactions/{transaction_id}", headers={"Authorization": f"Bearer {bearer}"})
            if r.status_code == 404:
                continue
            if r.status_code == 400:
                raise Invalid("apple rejected the transaction id")
            if r.status_code != 200:
                raise Unavailable(f"apple answered {r.status_code}")
            tx = verify_apple_jws(r.json()["signedTransactionInfo"], Path(s.apple_root_cert_file).read_bytes())
            if tx.get("bundleId") != s.apple_bundle_id:
                raise Invalid("bundle mismatch")
            if tx.get("productId") != product_id:
                raise Invalid("product mismatch")
            if tx.get("environment") != environment:
                raise Invalid("environment mismatch")
            if tx.get("revocationDate"):
                raise Invalid("purchase was refunded")
            # Restored non-consumables get a new transactionId; the original one identifies the purchase.
            key = tx.get("originalTransactionId") if tx.get("type") == "Non-Consumable" else tx["transactionId"]
            return Verified(str(key), str(tx["transactionId"]), product_id, environment.lower())
        raise Invalid("unknown transaction")


def verify_apple_jws(token: str, root_der_or_pem: bytes) -> dict:
    """Checks the certificate chain up to the pinned Apple root, then the signature."""
    try:
        root = x509.load_pem_x509_certificate(root_der_or_pem) if root_der_or_pem.lstrip().startswith(b"-----") else x509.load_der_x509_certificate(root_der_or_pem)
        header = jwt.get_unverified_header(token)
        chain = [x509.load_der_x509_certificate(base64.b64decode(c)) for c in header["x5c"]]
        if header["alg"] != "ES256" or len(chain) != 3 or chain[2] != root:
            raise Invalid("untrusted certificate chain")
        now = datetime.now(UTC)
        for cert, issuer in ((chain[0], chain[1]), (chain[1], root), (root, root)):
            cert.verify_directly_issued_by(issuer)
            if not cert.not_valid_before_utc <= now <= cert.not_valid_after_utc:
                raise Invalid("expired certificate")
        chain[0].extensions.get_extension_for_oid(APPLE_LEAF_OID)
        chain[1].extensions.get_extension_for_oid(APPLE_INTERMEDIATE_OID)
        key = chain[0].public_key()
        if not isinstance(key, ec.EllipticCurvePublicKey):
            raise Invalid("unexpected key type")
        return jwt.decode(token, key, ["ES256"], options={"verify_aud": False, "verify_iat": False})
    except (jwt.PyJWTError, KeyError, ValueError, TypeError, InvalidSignature, x509.ExtensionNotFound) as e:
        raise Invalid(f"bad signature: {type(e).__name__}") from e
