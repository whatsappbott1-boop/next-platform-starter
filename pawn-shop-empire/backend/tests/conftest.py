"""Integration tests run against a real PostgreSQL and Redis (see docker-compose.test.yml)."""

import json
import os
import secrets
import time
import uuid

import httpx
import pytest
from argon2 import PasswordHasher

os.environ.setdefault("PSE_DATABASE_URL", "postgresql+asyncpg://pse_owner:dev@127.0.0.1:55432/pse")
os.environ.setdefault("PSE_REDIS_URL", "redis://127.0.0.1:56379/0")
os.environ["PSE_JWT_SECRET"] = secrets.token_hex(32)
os.environ["PSE_ADMIN_PASSWORD_HASH"] = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1).hash("letmein")

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402

from app import seed  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
async def client():
    import asyncio

    await asyncio.to_thread(command.upgrade, Config("alembic.ini"), "head")
    await seed.run(os.environ["PSE_DATABASE_URL"])
    async with app.router.lifespan_context(app):
        await app.state.redis.flushdb()
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
            yield c


class Player:
    def __init__(self, client: httpx.AsyncClient) -> None:
        self.client = client
        self.secret = secrets.token_hex(32)
        self.tokens: dict = {}
        self.ts = int(time.time()) - 20 * 86400

    @property
    def headers(self) -> dict:
        return {"Authorization": f"Bearer {self.tokens['access_token']}"}

    async def login(self) -> "Player":
        # Each player gets an address of its own so per-IP limits do not interfere between tests.
        r = await self.client.post("/v1/auth/guest", json={"device_secret": self.secret, "platform": "android"}, headers={"X-Real-IP": secrets.token_hex(4)})
        assert r.status_code == 200, r.text
        self.tokens = r.json()
        return self

    def op(self, type_: str, dt: int = 60, **kw) -> dict:
        self.ts += dt
        return {"id": uuid.uuid4().hex, "type": type_, "ts": self.ts, **kw}

    def buy(self, uid: str, price: int = 80, **kw) -> dict:
        return self.op("item_bought", uid=uid, **{"product_id": "phone_basic", "condition": 80, "rarity": "common", "authentic": True, "defects": [], "price": price, **kw})

    def met(self, result: str = "deal") -> dict:
        return self.op("encounter", ref="c01", result=result, inspections=0, defects_found=0)

    async def sync(self, *ops: dict, **kw) -> dict:
        r = await self.client.post("/v1/sync", json={"config_version": 1, "ops": list(ops), **kw}, headers=self.headers)
        assert r.status_code == 200, r.text
        return r.json()


@pytest.fixture
async def player(client):
    return await Player(client).login()


@pytest.fixture
def make_player(client):
    async def make() -> Player:
        return await Player(client).login()

    return make


@pytest.fixture(scope="session")
def cfg():
    return json.loads(seed.SEED.read_text())
