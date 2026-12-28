"""Publishes the bundled economy as version 1 on an empty database. Later changes go through PUT /admin/config."""

import asyncio
import json
import os
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from . import economy
from .models import GameConfiguration

SEED = Path(__file__).parent / "seed/economy.json"


async def run(url: str) -> bool:
    cfg = json.loads(SEED.read_text())
    if error := economy.validate_config(cfg):
        raise SystemExit(f"bundled economy.json is invalid: {error}")
    engine = create_async_engine(url)
    async with AsyncSession(engine) as s, s.begin():
        empty = await s.scalar(select(GameConfiguration.version).limit(1)) is None
        if empty:
            s.add(GameConfiguration(version=cfg["config_version"], config=cfg, note="bundled with release", active=True))
    await engine.dispose()
    return empty


if __name__ == "__main__":
    created = asyncio.run(run(os.environ.get("PSE_MIGRATION_DATABASE_URL") or os.environ["PSE_DATABASE_URL"]))
    print("seeded game configuration" if created else "game configuration already present")
