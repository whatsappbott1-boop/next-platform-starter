from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from ..security import CurrentUser, Session, SettingsDep, limit_user
from ..settings import get_settings
from ..services import players

router = APIRouter(prefix="/v1", tags=["save"])

Id = Annotated[str, Field(min_length=1, max_length=64)]
Name = Annotated[str, Field(max_length=40)]
Money = Annotated[int, Field(ge=-(10**12), le=10**12)]


class Op(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: Id
    type: Name
    ts: Annotated[int, Field(ge=1_700_000_000, le=10**11)]
    ref: Name | None = None
    uid: Name | None = None
    product_id: Name | None = None
    condition: Annotated[int, Field(ge=-1000, le=1000)] | None = None
    rarity: Name | None = None
    authentic: bool | None = None
    defects: Annotated[list[Name], Field(max_length=8)] | None = None
    price: Money | None = None
    result: Name | None = None
    inspections: Annotated[int, Field(ge=-100, le=100)] | None = None
    defects_found: Annotated[int, Field(ge=-100, le=100)] | None = None
    nonce: Id | None = None
    rate: Annotated[int, Field(ge=0, le=100_000)] | None = None


class SyncIn(BaseModel):
    config_version: int = 0
    base_revision: int = 0
    ops: Annotated[list[Op], Field(max_length=500)] = []
    client_blob: Annotated[str, Field(max_length=262_144)] = ""


@router.post("/sync", dependencies=[limit_user("sync", 60, 60)])
async def sync(body: SyncIn, user: CurrentUser, s: Session, settings: SettingsDep) -> dict[str, Any]:
    """Replays offline operations and returns the authoritative state."""
    profile = await players.lock(s, user.id)
    config = await players.config_for(s, body.config_version, settings)
    state = await players.load(s, user.id)
    results = await players.replay(s, profile, user.created_at, state, config.config, [o.model_dump(exclude_none=True) for o in body.ops], settings)
    if any(r["status"] == "applied" for r in results):
        await players.store(s, user.id, state)
    # A stale device must not overwrite newer cosmetic state with its own.
    if body.client_blob and body.base_revision >= profile.revision:
        profile.client_blob = body.client_blob
    if any(r["status"] == "applied" for r in results):
        profile.revision += 1
    user.last_seen_at = datetime.now(UTC)
    return await _reply(s, profile, state, results)


@router.get("/save")
async def save(user: CurrentUser, s: Session) -> dict[str, Any]:
    """The cloud save, for restoring on a new device."""
    profile = await players.lock(s, user.id)
    return await _reply(s, profile, await players.load(s, user.id), [])


async def _reply(s: Session, profile: players.PlayerProfile, state: dict, results: list[dict]) -> dict[str, Any]:
    return {
        "revision": profile.revision, "results": results, "state": state, "client_blob": profile.client_blob if not results else "",
        "config_version": (await players.active_config(s)).version, "server_time": int(datetime.now(UTC).timestamp()),
        "min_app_version": get_settings().min_app_version,
    }
