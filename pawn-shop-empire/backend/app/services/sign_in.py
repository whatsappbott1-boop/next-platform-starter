"""Sign-in with Google or Apple in the system browser (OpenID Connect, authorization code with PKCE).

The game needs one thing from it: a stable, anonymous id that leads back to the same save on a new phone.
No name or email address is requested, and only a hash of the provider's id is stored."""

import base64
import hashlib
import logging
import secrets
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlencode

import httpx
import jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import UserIdentity
from ..settings import Settings

log = logging.getLogger("pse.signin")

KEY_TTL = 12 * 3600


class Refused(Exception):
    """The provider's answer does not prove who this is."""


@dataclass(frozen=True)
class Provider:
    authorize: str
    token: str
    keys: str
    issuers: tuple[str, ...]
    scope: str


PROVIDERS = {
    "google": Provider("https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token", "https://www.googleapis.com/oauth2/v3/certs", ("https://accounts.google.com", "accounts.google.com"), "openid"),
    # Without a scope Apple answers with a plain redirect and sends no name or email.
    "apple": Provider("https://appleid.apple.com/auth/authorize", "https://appleid.apple.com/auth/token", "https://appleid.apple.com/auth/keys", ("https://appleid.apple.com",), ""),
}
APPLE_REVOKE = "https://appleid.apple.com/auth/revoke"


@dataclass(frozen=True)
class Identity:
    provider: str
    subject_hash: str
    refresh_token: str  # Apple only: it must be revoked when the account is deleted


def challenge(verifier: str) -> str:
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")


class SignIn:
    def __init__(self, settings: Settings, http: httpx.AsyncClient) -> None:
        self.settings = settings
        self.http = http
        self._keys: dict[str, dict[str, jwt.PyJWK]] = {}
        self._fetched: dict[str, float] = {}

    @property
    def available(self) -> list[str]:
        s = self.settings
        if not s.public_url:
            return []
        out = []
        if s.google_client_id and s.google_client_secret:
            out.append("google")
        if s.apple_service_id and s.apple_team_id and s.apple_sign_in_key_id and s.apple_sign_in_key_file:
            out.append("apple")
        return out

    @property
    def callback(self) -> str:
        return self.settings.public_url.rstrip("/") + "/v1/auth/sign-in/callback"

    def url(self, provider: str, state: str, nonce: str, verifier: str) -> str:
        p = PROVIDERS[provider]
        query = {"response_type": "code", "client_id": self._client(provider), "redirect_uri": self.callback, "state": state, "nonce": nonce}
        if p.scope:
            query["scope"] = p.scope
        if provider == "google":
            query |= {"code_challenge": challenge(verifier), "code_challenge_method": "S256", "prompt": "select_account"}
        else:
            query["response_mode"] = "query"
        return f"{p.authorize}?{urlencode(query)}"

    async def identify(self, provider: str, code: str, nonce: str, verifier: str) -> Identity:
        """Trades the code for an id token and checks its signature, issuer, audience, age and nonce."""
        p = PROVIDERS[provider]
        form = {"grant_type": "authorization_code", "code": code, "redirect_uri": self.callback, "client_id": self._client(provider), "client_secret": self._secret(provider)}
        if provider == "google":
            form["code_verifier"] = verifier
        r = await self.http.post(p.token, data=form)
        if r.status_code >= 500:
            raise httpx.HTTPStatusError("provider unavailable", request=r.request, response=r)
        if r.status_code != 200:
            raise Refused(f"{provider} answered {r.status_code}")
        answer = r.json()
        try:
            token = answer["id_token"]
            key = await self._key(provider, jwt.get_unverified_header(token)["kid"])
            claims = jwt.decode(token, key, ["RS256"], audience=self._client(provider), issuer=p.issuers, options={"require": ["exp", "iat", "sub", "aud", "iss"]}, leeway=30)
        except (jwt.PyJWTError, KeyError, TypeError) as e:
            raise Refused(type(e).__name__) from e
        if not secrets.compare_digest(str(claims.get("nonce", "")), nonce):
            raise Refused("nonce")
        return Identity(provider, hashlib.sha256(f"{provider}:{claims['sub']}".encode()).hexdigest(), answer.get("refresh_token", "") if provider == "apple" else "")

    async def revoke(self, refresh_token: str) -> bool:
        """Apple requires this when an account is deleted."""
        r = await self.http.post(APPLE_REVOKE, data={"client_id": self._client("apple"), "client_secret": self._secret("apple"), "token": refresh_token, "token_type_hint": "refresh_token"})
        return r.status_code == 200

    def _client(self, provider: str) -> str:
        return self.settings.google_client_id if provider == "google" else self.settings.apple_service_id

    def _secret(self, provider: str) -> str:
        s = self.settings
        if provider == "google":
            return s.google_client_secret
        now = int(time.time())
        return jwt.encode({"iss": s.apple_team_id, "iat": now, "exp": now + 300, "aud": "https://appleid.apple.com", "sub": s.apple_service_id}, Path(s.apple_sign_in_key_file).read_text(), "ES256", headers={"kid": s.apple_sign_in_key_id})

    async def _key(self, provider: str, kid: str) -> jwt.PyJWK:
        age = time.time() - self._fetched.get(provider, 0)
        known = self._keys.get(provider, {})
        # Refetch on an unknown id (rotation), but not more than once a minute.
        if age > KEY_TTL or (kid not in known and age > 60):
            r = await self.http.get(PROVIDERS[provider].keys)
            r.raise_for_status()
            known = self._keys[provider] = {k["kid"]: jwt.PyJWK.from_dict(k, "RS256") for k in r.json()["keys"] if k.get("kty") == "RSA"}
            self._fetched[provider] = time.time()
        if kid not in known:
            raise Refused("unknown key")
        return known[kid]


async def withdraw(s: AsyncSession, service: SignIn, user_id: uuid.UUID, provider: str = "apple") -> None:
    """Gives up the game's access at Apple. A provider that does not answer must not stop a deletion."""
    for token in await s.scalars(select(UserIdentity.refresh_token).where(UserIdentity.user_id == user_id, UserIdentity.provider == provider, UserIdentity.refresh_token != "")):
        try:
            if not await service.revoke(token):
                log.warning("token revocation refused")
        except (httpx.HTTPError, OSError, ValueError):
            log.warning("token revocation failed")
