import logging
import uuid
from datetime import UTC, datetime
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert

from ..models import AdVerification, AnalyticsEvent, User
from ..security import CurrentUser, Session, limit_ip, limit_user
from ..services import players

log = logging.getLogger("pse.api")
router = APIRouter()


@router.get("/healthz", tags=["health"])
async def healthz() -> dict:
    """The process is up."""
    return {"status": "ok"}


@router.get("/readyz", tags=["health"])
async def readyz(request: Request, response: Response, s: Session) -> dict:
    """The database, its migrations and Redis are usable."""
    checks = {}
    try:
        await s.execute(text("select 1 from game_configurations limit 1"))
        checks["postgres"] = "ok"
    except Exception as e:  # noqa: BLE001 - reported, not hidden
        checks["postgres"] = type(e).__name__
    try:
        await request.app.state.redis.ping()
        checks["redis"] = "ok"
    except Exception as e:  # noqa: BLE001
        checks["redis"] = type(e).__name__
    if set(checks.values()) != {"ok"}:
        response.status_code = 503
    return checks


@router.get("/v1/config", tags=["config"], dependencies=[limit_ip("config", 120, 60)])
async def config(s: Session, have: int = 0) -> Any:
    """Live balancing. 304 when the client already has the active version."""
    row = await players.active_config(s)
    if row.version == have:
        return Response(status_code=304)
    return {"version": row.version, "config": {**row.config, "config_version": row.version}}


class EventIn(BaseModel):
    id: Annotated[str, Field(min_length=8, max_length=64)]
    name: Annotated[str, Field(pattern=r"^[a-z][a-z0-9_]{1,47}$")]
    ts: int
    session: Annotated[str, Field(max_length=64)] = ""
    props: dict[Annotated[str, Field(max_length=40)], str | int | float | bool | None] = {}

    @model_validator(mode="after")
    def bounded(self) -> "EventIn":
        if len(self.props) > 20 or any(isinstance(v, str) and len(v) > 4000 for v in self.props.values()):
            raise ValueError("props too large")
        return self


class EventsIn(BaseModel):
    events: Annotated[list[EventIn], Field(max_length=100)]


@router.post("/v1/analytics/events", tags=["analytics"], status_code=202, dependencies=[limit_user("events", 60, 60)])
async def events(body: EventsIn, user: CurrentUser, s: Session) -> dict:
    now = datetime.now(UTC).timestamp()
    rows = [
        {"id": e.id, "user_id": user.id, "session_id": e.session, "name": e.name, "props": e.props, "occurred_at": datetime.fromtimestamp(min(max(e.ts, now - 60 * 86400), now), UTC)}
        for e in body.events
    ]
    if rows:
        await s.execute(insert(AnalyticsEvent).on_conflict_do_nothing(index_elements=["id"]), rows)
    return {"accepted": len(rows)}


@router.get("/v1/ads/ssv", tags=["ads"], dependencies=[limit_ip("ssv", 600, 60)])
async def ssv(request: Request, s: Session) -> dict:
    """AdMob calls this after a rewarded ad was really watched. custom_data carries the client's nonce."""
    try:
        params = await request.app.state.ssv.verify(request.url.query)
    except httpx.HTTPError as e:
        raise HTTPException(503, "keys_unavailable") from e
    if params is None:
        raise HTTPException(403, "bad_signature")
    try:
        user = await s.get(User, uuid.UUID(params.get("user_id", "")))
    except ValueError:
        user = None
    if user is None or not params.get("custom_data"):
        return {"status": "ignored"}  # AdMob's console test sends no user; it expects 200
    await s.execute(insert(AdVerification).values(transaction_id=params["transaction_id"], user_id=user.id, nonce=params["custom_data"][:64], ad_unit=params.get("ad_unit", "")[:64]).on_conflict_do_nothing())
    return {"status": "ok"}
