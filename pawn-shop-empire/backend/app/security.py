import hashlib
import logging
import secrets
import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error
from fastapi import Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBasic, HTTPBasicCredentials, HTTPBearer
from redis.asyncio import Redis
from redis.exceptions import RedisError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from . import db
from .models import RefreshToken, User
from .settings import Settings, get_settings

log = logging.getLogger("pse.security")
SettingsDep = Annotated[Settings, Depends(get_settings)]
Session = Annotated[AsyncSession, Depends(db.session)]


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def client_ip(request: Request) -> str:
    # nginx overwrites X-Real-IP; the API port is never published, so the header cannot be forged from outside.
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")


async def hit(redis: Redis, key: str, limit: int, window: int) -> bool:
    """Fixed-window counter. If Redis is down the request is allowed: nginx still limits by IP, and play should not stop."""
    bucket = f"rl:{key}:{int(time.time()) // window}"
    try:
        async with redis.pipeline(transaction=True) as pipe:
            count, _ = await pipe.incr(bucket).expire(bucket, window + 5).execute()
    except RedisError:
        log.warning("rate limiter unavailable")
        return True
    return count <= limit


def limit_ip(name: str, limit: int, window: int):
    async def dep(request: Request) -> None:
        if not await hit(request.app.state.redis, f"{name}:{client_ip(request)}", limit, window):
            raise HTTPException(429, "rate_limited", headers={"Retry-After": str(window)})

    return Depends(dep)


def limit_user(name: str, limit: int, window: int):
    async def dep(request: Request, user: "CurrentUser") -> None:
        if not await hit(request.app.state.redis, f"{name}:{user.id}", limit, window):
            raise HTTPException(429, "rate_limited", headers={"Retry-After": str(window)})

    return Depends(dep)


async def issue_tokens(s: AsyncSession, settings: Settings, user_id: uuid.UUID) -> dict[str, str]:
    now = datetime.now(UTC)
    access = jwt.encode({"sub": str(user_id), "iat": now, "exp": now + timedelta(minutes=settings.access_token_minutes), "typ": "access"}, settings.jwt_secret, "HS256")
    refresh = secrets.token_urlsafe(48)
    s.add(RefreshToken(user_id=user_id, token_hash=sha256(refresh), expires_at=now + timedelta(days=settings.refresh_token_days)))
    return {"player_id": str(user_id), "access_token": access, "refresh_token": refresh}


_bearer = HTTPBearer(auto_error=False)


async def current_user(s: Session, settings: SettingsDep, cred: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]) -> User:
    try:
        claims = jwt.decode(cred.credentials if cred else "", settings.jwt_secret, ["HS256"], options={"require": ["exp", "sub"]})
        user_id = uuid.UUID(claims["sub"])
    except (jwt.PyJWTError, ValueError):
        raise HTTPException(401, "invalid_token", headers={"WWW-Authenticate": "Bearer"}) from None
    user = await s.scalar(select(User).where(User.id == user_id))
    if user is None:
        raise HTTPException(401, "invalid_token", headers={"WWW-Authenticate": "Bearer"})
    if user.banned:
        raise HTTPException(403, "banned")
    return user


CurrentUser = Annotated[User, Depends(current_user)]

_basic = HTTPBasic(realm="pse-admin")
_hasher = PasswordHasher()


async def admin(request: Request, settings: SettingsDep, cred: Annotated[HTTPBasicCredentials, Depends(_basic)]) -> str:
    if not settings.admin_password_hash:
        raise HTTPException(404)
    if not await hit(request.app.state.redis, f"admin:{client_ip(request)}", 60, 60):
        raise HTTPException(429, "rate_limited")
    ok_user = secrets.compare_digest(cred.username.encode(), settings.admin_user.encode())
    try:
        ok_password = await run_in_threadpool(_hasher.verify, settings.admin_password_hash, cred.password)
    except Argon2Error:
        ok_password = False
    if not (ok_user and ok_password):
        raise HTTPException(401, headers={"WWW-Authenticate": 'Basic realm="pse-admin"'})
    return cred.username
