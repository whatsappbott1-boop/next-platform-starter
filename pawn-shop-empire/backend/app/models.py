import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import BigInteger, Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    type_annotation_map = {dict[str, Any]: JSONB, list[Any]: JSONB, datetime: DateTime(timezone=True), int: BigInteger}


def _user_fk(**kw: Any) -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), **kw)


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    last_seen_at: Mapped[datetime] = mapped_column(server_default=func.now())
    banned: Mapped[bool] = mapped_column(Boolean, server_default="false")


class UserDevice(Base):
    """A guest credential. Only a hash of the device secret is stored."""

    __tablename__ = "user_devices"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = _user_fk(index=True)
    secret_hash: Mapped[str] = mapped_column(String(64), unique=True)
    platform: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class UserIdentity(Base):
    """A Google or Apple account that leads to this save. Only a hash of the provider's id is kept, no name or email."""

    __tablename__ = "user_identities"
    provider: Mapped[str] = mapped_column(String(16), primary_key=True)
    subject_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = _user_fk(index=True)
    refresh_token: Mapped[str] = mapped_column(Text, server_default="", comment="Apple only, to withdraw access when the account is deleted")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = _user_fk(index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime]
    used_at: Mapped[datetime | None]


class PlayerProfile(Base):
    """Sync bookkeeping. This row is locked for every change to a player's economy."""

    __tablename__ = "player_profiles"
    user_id: Mapped[uuid.UUID] = _user_fk(primary_key=True)
    revision: Mapped[int] = mapped_column(server_default="0")
    anchor_ts: Mapped[int] = mapped_column(server_default="0")
    client_blob: Mapped[str] = mapped_column(Text, server_default="")
    flagged: Mapped[str | None] = mapped_column(String(200))
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class PlayerCurrencies(Base):
    __tablename__ = "player_currencies"
    __table_args__ = (CheckConstraint("cash >= 0", name="cash_not_negative"), CheckConstraint("gems >= 0", name="gems_not_negative"))
    user_id: Mapped[uuid.UUID] = _user_fk(primary_key=True)
    cash: Mapped[int]
    gems: Mapped[int]


class PlayerProgress(Base):
    __tablename__ = "player_progress"
    user_id: Mapped[uuid.UUID] = _user_fk(primary_key=True)
    level: Mapped[int] = mapped_column(Integer, index=True)
    xp: Mapped[int]
    reputation: Mapped[int] = mapped_column(Integer)
    day: Mapped[int] = mapped_column(Integer)
    # Remaining reducer fields: upgrades, tools, stats, today, event, loans, collection, branch, achievements, daily, entitlements, purchases, clocks.
    details: Mapped[dict[str, Any]]


class PlayerInventory(Base):
    __tablename__ = "player_inventory"
    user_id: Mapped[uuid.UUID] = _user_fk(primary_key=True)
    uid: Mapped[str] = mapped_column(String(40), primary_key=True)
    product_id: Mapped[str] = mapped_column(String(40))
    condition: Mapped[int] = mapped_column(Integer)
    rarity: Mapped[str] = mapped_column(String(12))
    authentic: Mapped[bool]
    defects: Mapped[list[Any]]
    value: Mapped[int]
    cost: Mapped[int]
    ready_day: Mapped[int] = mapped_column(Integer, server_default="0")
    cleaned: Mapped[bool] = mapped_column(Boolean, server_default="false")
    position: Mapped[int] = mapped_column(Integer)


class Transaction(Base):
    """Append-only ledger. op_id makes every client operation idempotent."""

    __tablename__ = "transactions"
    __table_args__ = (UniqueConstraint("user_id", "op_id"), Index("ix_transactions_user_time", "user_id", "created_at"))
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = _user_fk()
    op_id: Mapped[str] = mapped_column(String(64))
    type: Mapped[str] = mapped_column(String(32))
    client_ts: Mapped[int]
    cash_delta: Mapped[int]
    gems_delta: Mapped[int]
    payload: Mapped[dict[str, Any]]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class PurchaseReceipt(Base):
    """Kept after account deletion (user_id becomes NULL): needed for refunds, accounting and replay protection."""

    __tablename__ = "purchase_receipts"
    __table_args__ = (UniqueConstraint("store", "transaction_key"),)
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True)
    store: Mapped[str] = mapped_column(String(16))
    transaction_key: Mapped[str] = mapped_column(String(128))
    order_id: Mapped[str] = mapped_column(String(128))
    product_id: Mapped[str] = mapped_column(String(64), index=True)
    environment: Mapped[str] = mapped_column(String(16))
    usd: Mapped[int] = mapped_column(Integer, comment="List price in US cents")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)


class DailyReward(Base):
    __tablename__ = "daily_rewards"
    user_id: Mapped[uuid.UUID] = _user_fk(primary_key=True)
    reward_date: Mapped[date] = mapped_column(Date, primary_key=True)
    streak: Mapped[int] = mapped_column(Integer)
    cash: Mapped[int]
    gems: Mapped[int]


class Mission(Base):
    """Claimed missions. The primary key is the duplicate-claim guard of last resort."""

    __tablename__ = "missions"
    user_id: Mapped[uuid.UUID] = _user_fk(primary_key=True)
    mission_date: Mapped[date] = mapped_column(Date, primary_key=True)
    mission_id: Mapped[str] = mapped_column(String(40), primary_key=True)
    claimed_at: Mapped[datetime] = mapped_column(server_default=func.now())


class AdVerification(Base):
    """AdMob server-side verification callbacks."""

    __tablename__ = "ad_verifications"
    transaction_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    user_id: Mapped[uuid.UUID] = _user_fk()
    nonce: Mapped[str] = mapped_column(String(64), unique=True)
    ad_unit: Mapped[str] = mapped_column(String(64))
    consumed: Mapped[bool] = mapped_column(Boolean, server_default="false")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class GameConfiguration(Base):
    __tablename__ = "game_configurations"
    __table_args__ = (Index("one_active_config", "active", unique=True, postgresql_where=text("active")),)
    version: Mapped[int] = mapped_column(Integer, primary_key=True)
    config: Mapped[dict[str, Any]]
    note: Mapped[str] = mapped_column(String(200), server_default="")
    active: Mapped[bool] = mapped_column(Boolean, server_default="false")
    retired_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class AnalyticsEvent(Base):
    __tablename__ = "analytics_events"
    __table_args__ = (Index("ix_analytics_name_time", "name", "occurred_at"), Index("ix_analytics_user_time", "user_id", "occurred_at"))
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = _user_fk()
    session_id: Mapped[str] = mapped_column(String(64))
    name: Mapped[str] = mapped_column(String(48))
    props: Mapped[dict[str, Any]]
    occurred_at: Mapped[datetime]
    received_at: Mapped[datetime] = mapped_column(server_default=func.now())
