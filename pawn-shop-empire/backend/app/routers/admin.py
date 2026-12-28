import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel, Field
from sqlalchemy import func, select, text, update

from .. import economy
from ..models import GameConfiguration
from ..security import Session, admin
from ..services import players

router = APIRouter(prefix="/admin", tags=["admin"], include_in_schema=False)
templates = Jinja2Templates(Path(__file__).parent.parent / "templates")
Admin = Annotated[str, Depends(admin)]

QUERIES = {
    "totals": """
        select (select count(*) from users) players,
               (select count(*) from users where created_at > now() - interval '24 hours') new_today,
               (select count(distinct user_id) from analytics_events where occurred_at > now() - interval '24 hours') dau,
               (select count(distinct user_id) from analytics_events where occurred_at > now() - interval '30 days') mau,
               (select coalesce(sum(usd), 0) from purchase_receipts where environment = 'production' and created_at > now() - interval '30 days') revenue_cents,
               (select count(*) from player_profiles where flagged is not null) flagged""",
    "daily": """
        select d::date as day,
               (select count(*) from users u where u.created_at::date = d::date) installs,
               count(distinct e.user_id) active, count(distinct e.session_id) sessions,
               count(*) filter (where e.name = 'negotiation_success') deals, count(*) filter (where e.name = 'negotiation_failure') no_deals,
               count(*) filter (where e.name = 'rewarded_ad_completed') rewarded, count(*) filter (where e.name = 'interstitial_shown') interstitials,
               count(*) filter (where e.name = 'iap_completed') purchases, count(*) filter (where e.name = 'crash') crashes
        from generate_series(current_date - 13, current_date, interval '1 day') d left join analytics_events e on e.occurred_at::date = d::date
        group by d order by d desc""",
    "retention": """
        with cohort as (select id, created_at::date c from users where created_at::date between current_date - 14 and current_date - 1),
             seen as (select distinct user_id, occurred_at::date d from analytics_events where occurred_at > current_date - 15)
        select c as cohort, count(*) players,
               count(*) filter (where exists (select 1 from seen where user_id = id and d = c + 1)) d1,
               case when c <= current_date - 7 then count(*) filter (where exists (select 1 from seen where user_id = id and d = c + 7)) end d7
        from cohort group by c order by c desc""",
    "funnel": """
        select name, count(distinct user_id) players, count(*) events from analytics_events
        where occurred_at > now() - interval '30 days' and name in ('tutorial_started', 'tutorial_completed', 'product_purchased', 'product_sold', 'shop_upgrade', 'iap_initiated', 'iap_completed')
        group by name order by players desc""",
    "iap": "select product_id, count(*) purchases, sum(usd) cents from purchase_receipts where environment = 'production' group by 1 order by 3 desc",
    "levels": "select level, count(*) players from player_progress group by 1 order by 1",
    "economy": """
        select type, count(*) operations, sum(cash_delta) cash, sum(gems_delta) gems from transactions
        where created_at > now() - interval '7 days' group by 1 order by 2 desc""",
    "crashes": """
        select left(props->>'message', 160) message, count(*) times, count(distinct user_id) players, max(props->>'version') version from analytics_events
        where name = 'crash' and occurred_at > now() - interval '14 days' group by 1 order by 2 desc limit 15""",
    "flagged": "select user_id, flagged as reason, updated_at from player_profiles where flagged is not null order by updated_at desc limit 20",
}


@router.get("/", response_class=HTMLResponse)
async def dashboard(request: Request, s: Session, _: Admin) -> Any:
    data = {name: [dict(r) for r in (await s.execute(text(q))).mappings()] for name, q in QUERIES.items()}
    configs = (await s.scalars(select(GameConfiguration).order_by(GameConfiguration.version.desc()).limit(10))).all()
    return templates.TemplateResponse(request, "dashboard.html", {"data": data, "totals": data["totals"][0], "configs": configs, "now": datetime.now(UTC)})


class ConfigIn(BaseModel):
    config: dict[str, Any]
    note: Annotated[str, Field(max_length=200)] = ""


@router.get("/config")
async def get_config(s: Session, _: Admin) -> dict[str, Any]:
    row = await players.active_config(s)
    return {"version": row.version, "note": row.note, "config": row.config}


@router.put("/config")
async def publish_config(body: ConfigIn, s: Session, _: Admin) -> dict[str, Any]:
    """Validates and activates a new balancing version. Older versions stay valid for offline clients for a while."""
    error = economy.validate_config(body.config)
    if error:
        raise HTTPException(422, error)
    await s.execute(text("lock table game_configurations in share row exclusive mode"))
    version = (await s.scalar(select(func.max(GameConfiguration.version))) or 0) + 1
    await s.execute(update(GameConfiguration).where(GameConfiguration.active).values(active=False, retired_at=func.now()))
    s.add(GameConfiguration(version=version, config={**body.config, "config_version": version}, note=body.note, active=True))
    return {"version": version}


@router.post("/config/{version}/activate")
async def activate_config(version: int, s: Session, _: Admin) -> dict[str, Any]:
    """Rolls back by republishing an old version under a new number, so clients notice."""
    row = await s.get(GameConfiguration, version)
    if row is None:
        raise HTTPException(404)
    return await publish_config(ConfigIn(config=json.loads(json.dumps(row.config)), note=f"rollback to {version}"), s, _)
