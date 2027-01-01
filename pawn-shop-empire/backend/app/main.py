import json
import logging
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from redis.asyncio import Redis

from . import db
from .routers import admin, auth, legal, misc, purchases, sign_in, sync
from .services.admob import SsvVerifier
from .services.receipts import ReceiptVerifier
from .services.sign_in import SignIn
from .settings import get_settings


class JsonFormatter(logging.Formatter):
    def format(self, r: logging.LogRecord) -> str:
        out = {"ts": self.formatTime(r), "level": r.levelname, "logger": r.name, "msg": r.getMessage(), **getattr(r, "extra", {})}
        if r.exc_info:
            out["exc"] = self.formatException(r.exc_info)
        return json.dumps(out)


def _logging() -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    logging.basicConfig(level=logging.INFO, handlers=[handler], force=True)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("uvicorn.access").disabled = True  # replaced by the middleware below


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    _logging()
    settings = get_settings()
    db.init(settings.database_url)
    app.state.redis = Redis.from_url(settings.redis_url, decode_responses=True, socket_timeout=2, socket_connect_timeout=2)
    app.state.http = httpx.AsyncClient(timeout=10)
    app.state.receipts = ReceiptVerifier(settings, app.state.http)
    app.state.ssv = SsvVerifier(app.state.http)
    app.state.sign_in = SignIn(settings, app.state.http)
    yield
    await app.state.http.aclose()
    await app.state.redis.aclose()
    await db.dispose()


app = FastAPI(title="Pawn Shop Empire API", version="1.0.0", lifespan=lifespan)
for module in (misc, auth, sign_in, sync, purchases, admin, legal):
    app.include_router(module.router)

access = logging.getLogger("pse.access")


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.perf_counter()
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        response.headers["X-Request-ID"] = request_id
        return response
    finally:
        if request.url.path not in ("/healthz", "/readyz"):
            # The query string is left out: SSV callbacks carry player ids.
            access.info("request", extra={"extra": {"method": request.method, "path": request.url.path, "status": status, "ms": round((time.perf_counter() - start) * 1000, 1), "request_id": request_id}})
