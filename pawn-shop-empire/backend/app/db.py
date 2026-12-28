from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

_engine: AsyncEngine | None = None
_sessions: async_sessionmaker[AsyncSession] | None = None


def init(url: str) -> AsyncEngine:
    global _engine, _sessions
    _engine = create_async_engine(url, pool_size=10, max_overflow=10, pool_pre_ping=True)
    _sessions = async_sessionmaker(_engine, expire_on_commit=False)
    return _engine


async def dispose() -> None:
    if _engine is not None:
        await _engine.dispose()


async def session() -> AsyncIterator[AsyncSession]:
    """One transaction per request: commits when the handler returns, rolls back when it raises."""
    assert _sessions is not None
    async with _sessions() as s, s.begin():
        yield s
