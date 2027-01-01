import secrets
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, update

from ..models import AnalyticsEvent, PlayerProfile, PurchaseReceipt, RefreshToken, Transaction, User, UserDevice, UserIdentity
from ..security import CurrentUser, Session, SettingsDep, issue_tokens, limit_ip, limit_user, sha256
from ..services import players
from ..services.sign_in import withdraw

router = APIRouter(prefix="/v1", tags=["auth"])

Secret = Field(min_length=48, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")
Platform = Literal["android", "ios", "editor"]
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_TTL = 900


class Guest(BaseModel):
    device_secret: str = Secret
    platform: Platform
    app_version: str = Field(default="", max_length=32)


class Refresh(BaseModel):
    refresh_token: str = Field(min_length=32, max_length=128)


class Redeem(BaseModel):
    code: str = Field(min_length=10, max_length=14)
    device_secret: str = Secret
    platform: Platform


@router.post("/auth/guest", dependencies=[limit_ip("guest", 60, 600)])
async def guest(body: Guest, s: Session, settings: SettingsDep) -> dict:
    """Signs in with a random device secret, creating the account on first use. No personal data is involved."""
    digest = sha256(body.device_secret)
    await s.execute(select(func.pg_advisory_xact_lock(int(digest[:15], 16))))  # two first launches at once must not make two accounts
    device = await s.scalar(select(UserDevice).where(UserDevice.secret_hash == digest))
    created = device is None
    if device is None:
        user = await players.create(s, (await players.active_config(s)).config)
        s.add(UserDevice(user_id=user.id, secret_hash=digest, platform=body.platform))
        user_id = user.id
    else:
        user_id = device.user_id
        await s.execute(update(User).where(User.id == user_id).values(last_seen_at=func.now()))
    return {**await issue_tokens(s, settings, user_id), "created": created}


@router.post("/auth/refresh", dependencies=[limit_ip("refresh", 60, 600)])
async def refresh(body: Refresh, s: Session, settings: SettingsDep) -> dict:
    """Rotates the refresh token. Reusing a spent token revokes every token of that player."""
    row = await s.scalar(select(RefreshToken).where(RefreshToken.token_hash == sha256(body.refresh_token)).with_for_update())
    if row is None or row.expires_at < datetime.now(UTC):
        raise HTTPException(401, "invalid_token")
    if row.used_at is not None:
        await s.execute(delete(RefreshToken).where(RefreshToken.user_id == row.user_id))
        await s.commit()  # keep the revocation although the request fails
        raise HTTPException(401, "token_reused")
    row.used_at = datetime.now(UTC)
    await s.execute(update(User).where(User.id == row.user_id).values(last_seen_at=func.now()))
    return await issue_tokens(s, settings, row.user_id)


@router.post("/auth/transfer-code", dependencies=[limit_user("transfer", 5, 3600)])
async def transfer_code(user: CurrentUser, request: Request) -> dict:
    """A one-time code that moves this account to another device."""
    code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(10))
    await request.app.state.redis.set(f"transfer:{sha256(code)}", str(user.id), ex=CODE_TTL)
    return {"code": f"{code[:5]}-{code[5:]}", "expires_in": CODE_TTL}


@router.post("/auth/redeem-transfer-code", dependencies=[limit_ip("redeem", 10, 3600)])
async def redeem(body: Redeem, s: Session, settings: SettingsDep, request: Request) -> dict:
    code = body.code.replace("-", "").replace(" ", "").upper()
    user_id = await request.app.state.redis.getdel(f"transfer:{sha256(code)}")
    user = await s.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(404, "invalid_code")
    s.add(UserDevice(user_id=user.id, secret_hash=sha256(body.device_secret), platform=body.platform))
    await s.flush()
    return {**await issue_tokens(s, settings, user.id), "created": False}


@router.get("/me/export", tags=["privacy"], dependencies=[limit_user("export", 3, 3600)])
async def export(user: CurrentUser, s: Session) -> dict:
    """Everything stored about the player, for data access requests."""
    profile = (await s.scalars(select(PlayerProfile).where(PlayerProfile.user_id == user.id))).one()
    tx = await s.scalars(select(Transaction).where(Transaction.user_id == user.id).order_by(Transaction.id.desc()).limit(5000))
    receipts = await s.scalars(select(PurchaseReceipt).where(PurchaseReceipt.user_id == user.id))
    events = await s.scalars(select(AnalyticsEvent).where(AnalyticsEvent.user_id == user.id).order_by(AnalyticsEvent.occurred_at.desc()).limit(5000))
    identities = await s.scalars(select(UserIdentity).where(UserIdentity.user_id == user.id))
    return {
        "player_id": str(user.id), "created_at": user.created_at, "last_seen_at": user.last_seen_at, "state": await players.load(s, user.id), "client_blob": profile.client_blob,
        "transactions": [{"type": t.type, "at": t.created_at, "cash": t.cash_delta, "gems": t.gems_delta} for t in tx],
        "purchases": [{"product_id": r.product_id, "store": r.store, "at": r.created_at} for r in receipts],
        "sign_in": [{"provider": i.provider, "since": i.created_at} for i in identities],
        "statistics": [{"name": e.name, "at": e.occurred_at, "props": e.props} for e in events],
    }


@router.delete("/me", tags=["privacy"], status_code=204)
async def delete_account(user: CurrentUser, s: Session, request: Request) -> None:
    """Deletes the account and all gameplay data. Receipts stay, detached from any player."""
    await withdraw(s, request.app.state.sign_in, user.id)
    await s.execute(delete(User).where(User.id == user.id))
