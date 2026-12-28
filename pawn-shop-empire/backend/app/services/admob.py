"""AdMob server-side verification. https://developers.google.com/admob/android/ssv"""

import base64
import time
from urllib.parse import parse_qs

import httpx
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import load_pem_public_key

KEYS_URL = "https://www.gstatic.com/admob/reward/verifier-keys.json"
KEY_TTL = 12 * 3600


class SsvVerifier:
    def __init__(self, http: httpx.AsyncClient) -> None:
        self.http = http
        self._keys: dict[str, str] = {}
        self._fetched = 0.0

    async def _key(self, key_id: str) -> str | None:
        age = time.time() - self._fetched
        # Refetch on an unknown id (rotation), but not more than once a minute.
        if age > KEY_TTL or (key_id not in self._keys and age > 60):
            r = await self.http.get(KEYS_URL)
            r.raise_for_status()
            self._keys = {str(k["keyId"]): k["pem"] for k in r.json()["keys"]}
            self._fetched = time.time()
        return self._keys.get(key_id)

    async def verify(self, raw_query: str) -> dict[str, str] | None:
        """Returns the signed parameters, or None if the signature does not check out."""
        signed, sep, _ = raw_query.partition("&signature=")
        params = {k: v[0] for k, v in parse_qs(raw_query).items()}
        if not sep or "key_id" not in params:
            return None
        pem = await self._key(params["key_id"])
        if pem is None:
            return None
        key = load_pem_public_key(pem.encode())
        try:
            signature = base64.urlsafe_b64decode(params["signature"] + "=" * (-len(params["signature"]) % 4))
            assert isinstance(key, ec.EllipticCurvePublicKey)
            key.verify(signature, signed.encode(), ec.ECDSA(hashes.SHA256()))
        except (InvalidSignature, ValueError):
            return None
        return {k: v[0] for k, v in parse_qs(signed).items()}
