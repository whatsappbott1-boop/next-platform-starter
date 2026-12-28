from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from .. import economy
from ..models import PurchaseReceipt, Transaction
from ..security import CurrentUser, Session, limit_user, sha256
from ..services import players
from ..services.receipts import Invalid, Unavailable

router = APIRouter(prefix="/v1/purchases", tags=["purchases"])


class PurchaseIn(BaseModel):
    store: Literal["google", "apple"]
    product_id: Annotated[str, Field(max_length=64)]
    transaction_id: Annotated[str, Field(min_length=1, max_length=2000)]
    receipt: Annotated[str, Field(max_length=100_000)] = ""


@router.post("/verify", dependencies=[limit_user("purchase", 30, 60)])
async def verify(body: PurchaseIn, user: CurrentUser, s: Session, request: Request) -> dict[str, Any]:
    """Asks the store about the purchase and credits it exactly once. 422 is final; 503 means try again later."""
    cfg = (await players.active_config(s)).config
    product = next((p for p in cfg["iap"] if p["id"] == body.product_id), None)
    if product is None:
        raise HTTPException(422, "unknown_product")
    try:
        verified = await request.app.state.receipts.verify(body.store, body.product_id, body.transaction_id, body.receipt)
    except Invalid as e:
        raise HTTPException(422, f"invalid_receipt: {e}") from e
    except Unavailable as e:
        raise HTTPException(503, "store_unavailable", headers={"Retry-After": "60"}) from e

    profile = await players.lock(s, user.id)
    state = await players.load(s, user.id)
    if verified.pending:
        return {"status": "pending", "revision": profile.revision, "state": state}

    inserted = await s.scalar(
        insert(PurchaseReceipt)
        .values(user_id=user.id, store=body.store, transaction_key=verified.transaction_key, order_id=verified.order_id, product_id=product["id"], environment=verified.environment, usd=round(product["usd"] * 100))
        .on_conflict_do_nothing(index_elements=["store", "transaction_key"])
        .returning(PurchaseReceipt.id)
    )
    if inserted is None:
        owner = await s.scalar(select(PurchaseReceipt.user_id).where(PurchaseReceipt.store == body.store, PurchaseReceipt.transaction_key == verified.transaction_key))
        if owner != user.id:
            if product["kind"] != "non_consumable":
                raise HTTPException(422, "already_used")
            # Restore on a fresh install: the store account owns it, so this player gets the entitlement too.
            if product["entitlement"] not in state["entitlements"]:
                economy.grant_purchase(state, {**product, "cash": 0, "gems": 0})
                await players.store(s, user.id, state)
                profile.revision += 1
                return {"status": "granted", "revision": profile.revision, "state": state}
        return {"status": "already_granted", "revision": profile.revision, "state": state}

    economy.grant_purchase(state, product)
    await players.store(s, user.id, state)
    s.add(Transaction(user_id=user.id, op_id=f"iap-{body.store}-{sha256(verified.transaction_key)[:40]}", type="iap_grant", client_ts=0, cash_delta=product["cash"], gems_delta=product["gems"], payload={"product_id": product["id"], "order_id": verified.order_id}))
    profile.revision += 1
    return {"status": "granted", "revision": profile.revision, "state": state}


@router.get("/history")
async def history(user: CurrentUser, s: Session) -> dict[str, Any]:
    rows = await s.scalars(select(PurchaseReceipt).where(PurchaseReceipt.user_id == user.id).order_by(PurchaseReceipt.id.desc()).limit(200))
    return {"purchases": [{"product_id": r.product_id, "store": r.store, "order_id": r.order_id, "at": int(r.created_at.timestamp())} for r in rows]}


@router.get("/transactions")
async def transactions(user: CurrentUser, s: Session, limit: Annotated[int, Field(ge=1, le=200)] = 50) -> dict[str, Any]:
    rows = await s.execute(select(Transaction.type, Transaction.cash_delta, Transaction.gems_delta, func.extract("epoch", Transaction.created_at)).where(Transaction.user_id == user.id).order_by(Transaction.id.desc()).limit(limit))
    return {"transactions": [{"type": t, "cash": c, "gems": g, "at": int(at)} for t, c, g, at in rows]}
