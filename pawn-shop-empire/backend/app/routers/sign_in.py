"""Ties a save to a Google or Apple account, and finds it again on another phone.

The browser shows a short code that the player types into the game. Without it, somebody could send their own sign-in link
to a stranger and walk into the stranger's save."""

import json
import logging
import secrets
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert

from ..models import PlayerProgress, UserDevice, UserIdentity
from ..security import CurrentUser, Session, SettingsDep, issue_tokens, limit_ip, limit_user, sha256
from ..services.sign_in import Refused, withdraw
from .auth import CODE_ALPHABET, Platform, Secret
from .legal import _language, templates

log = logging.getLogger("pse.signin")
router = APIRouter(prefix="/v1/auth/sign-in", tags=["auth"])
Name = Literal["google", "apple"]
TTL = 900
MAX_TRIES = 5


class Start(BaseModel):
    provider: Name


class Finish(BaseModel):
    ticket: str = Field(min_length=32, max_length=128)
    code: str = Field(min_length=6, max_length=10)
    device_secret: str = Secret
    platform: Platform
    take_over: bool = False


@router.get("", dependencies=[limit_user("signin-status", 60, 60)])
async def status(user: CurrentUser, s: Session, request: Request) -> dict:
    linked = await s.scalars(select(UserIdentity.provider).where(UserIdentity.user_id == user.id))
    return {"available": request.app.state.sign_in.available, "linked": sorted(set(linked))}


@router.post("/start", dependencies=[limit_user("signin", 20, 3600)])
async def start(body: Start, user: CurrentUser, request: Request) -> dict:
    service, redis = request.app.state.sign_in, request.app.state.redis
    if body.provider not in service.available:
        raise HTTPException(503, "not_configured")
    ticket, state, nonce, verifier = (secrets.token_urlsafe(32) for _ in range(4))
    await redis.set(f"signin:state:{sha256(state)}", json.dumps({"ticket": sha256(ticket), "user": str(user.id), "provider": body.provider, "nonce": nonce, "verifier": verifier}), ex=TTL)
    return {"url": service.url(body.provider, state, nonce, verifier), "ticket": ticket}


@router.get("/callback", response_class=HTMLResponse, dependencies=[limit_ip("signin-callback", 60, 600)])
async def callback(request: Request, state: str = "", code: str = "", error: str = "") -> HTMLResponse:
    """The provider sends the browser here. Nothing is linked yet: that needs the code shown on this page."""
    redis, shown, problem = request.app.state.redis, "", "expired"
    started = await redis.getdel(f"signin:state:{sha256(state)}") if state else None
    if started and (error or not code):
        problem = "cancelled"
    elif started:
        data = json.loads(started)
        try:
            who = await request.app.state.sign_in.identify(data["provider"], code, data["nonce"], data["verifier"])
            shown = "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
            await redis.set(f"signin:done:{data['ticket']}", json.dumps({"user": data["user"], "provider": who.provider, "subject": who.subject_hash, "token": who.refresh_token, "code": sha256(shown)}), ex=TTL)
        except Refused as e:
            log.warning("sign-in refused", extra={"extra": {"provider": data["provider"], "reason": str(e)}})
            problem = "refused"
        except httpx.HTTPError:
            problem = "unavailable"
    headers = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'"}
    return templates.TemplateResponse(request, "sign_in.html", {"code": shown, "problem": "" if shown else problem, "lang": _language(request, None)}, status_code=200 if shown else 400, headers=headers)


@router.post("/finish", dependencies=[limit_user("signin-finish", 30, 3600)])
async def finish(body: Finish, user: CurrentUser, s: Session, settings: SettingsDep, request: Request) -> dict:
    redis, ticket = request.app.state.redis, sha256(body.ticket)
    raw = await redis.get(f"signin:done:{ticket}")
    data = json.loads(raw) if raw else None
    if data is None or data["user"] != str(user.id):
        raise HTTPException(404, "invalid_code")
    tries = await redis.incr(f"signin:tries:{ticket}")
    await redis.expire(f"signin:tries:{ticket}", TTL)
    if tries > MAX_TRIES:
        await redis.delete(f"signin:done:{ticket}")
        raise HTTPException(404, "invalid_code")
    if not secrets.compare_digest(sha256(body.code.replace(" ", "").replace("-", "").upper()), data["code"]):
        raise HTTPException(404, "invalid_code")

    await s.execute(insert(UserIdentity).values(provider=data["provider"], subject_hash=data["subject"], user_id=user.id, refresh_token=data["token"]).on_conflict_do_nothing())
    row = (await s.scalars(select(UserIdentity).where(UserIdentity.provider == data["provider"], UserIdentity.subject_hash == data["subject"]))).one()
    if data["token"] and row.refresh_token != data["token"]:
        row.refresh_token = data["token"]
    if row.user_id == user.id:
        await redis.delete(f"signin:done:{ticket}")
        return {"status": "linked"}
    if not body.take_over:
        found = (await s.scalars(select(PlayerProgress).where(PlayerProgress.user_id == row.user_id))).one()
        return {"status": "found", "level": found.level, "day": found.day}
    await redis.delete(f"signin:done:{ticket}")
    s.add(UserDevice(user_id=row.user_id, secret_hash=sha256(body.device_secret), platform=body.platform))
    await s.flush()
    return {"status": "restored", "tokens": {**await issue_tokens(s, settings, row.user_id), "created": False}}


@router.delete("/{provider}", status_code=204, dependencies=[limit_user("signin", 20, 3600)])
async def unlink(provider: Name, user: CurrentUser, s: Session, request: Request) -> None:
    await withdraw(s, request.app.state.sign_in, user.id, provider)
    await s.execute(delete(UserIdentity).where(UserIdentity.user_id == user.id, UserIdentity.provider == provider))

