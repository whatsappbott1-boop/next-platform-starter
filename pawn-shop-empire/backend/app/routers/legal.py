"""Public pages that both stores ask for: privacy policy, terms, account deletion, and app-ads.txt for AdMob.

They are served only when the operator's details are in .env: a policy that names nobody would be worthless."""

import re
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, PlainTextResponse
from fastapi.templating import Jinja2Templates
from markupsafe import Markup, escape

from ..settings import get_settings

ROOT = Path(__file__).parent.parent
LANGUAGES = [("en", "English"), ("de", "Deutsch"), ("tr", "Türkçe")]
templates = Jinja2Templates(directory=ROOT / "templates")
router = APIRouter(tags=["legal"])


def render(text: str) -> tuple[str, Markup]:
    """Just enough Markdown for these files: headings, lists, bold, bare links."""

    def inline(s: str) -> str:
        s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", str(escape(s)))
        s = re.sub(r"https://[^\s<]+", lambda m: f'<a href="{m[0]}">{m[0]}</a>', s)
        return re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]*\w", lambda m: f'<a href="mailto:{m[0]}">{m[0]}</a>', s)

    title, out = "", []
    for block in text.strip().split("\n\n"):
        if block.startswith("# "):
            title = block[2:]
            out.append(f"<h1>{inline(title)}</h1>")
        elif block.startswith("## "):
            out.append(f"<h2>{inline(block[3:])}</h2>")
        elif block.startswith("- "):
            out.append("<ul>" + "".join(f"<li>{inline(line[2:])}</li>" for line in block.splitlines()) + "</ul>")
        else:
            out.append("<p>" + "<br>".join(inline(line) for line in block.splitlines()) + "</p>")
    return title, Markup("\n".join(out))


@lru_cache
def page(name: str, lang: str) -> tuple[str, Markup]:
    s = get_settings()
    text = (ROOT / "legal" / f"{name}.{lang}.md").read_text(encoding="utf-8")
    return render(text.format(operator=s.operator_name, address=s.operator_address, country=s.operator_country, email=s.contact_email, analytics_days=s.analytics_retention_days, backup_days=s.backup_keep_days))


def _language(request: Request, asked: str | None) -> str:
    known = [l for l, _ in LANGUAGES]
    if asked in known:
        return asked
    for part in request.headers.get("accept-language", "").split(","):
        if (l := part.strip()[:2].lower()) in known:
            return l
    return "en"


@router.get("/privacy", response_class=HTMLResponse)
@router.get("/terms", response_class=HTMLResponse)
@router.get("/delete-account", response_class=HTMLResponse)
async def legal(request: Request, lang: str | None = None) -> HTMLResponse:
    if not get_settings().operator_ready:
        raise HTTPException(503, "operator_details_missing")
    chosen = _language(request, lang)
    title, body = page(request.url.path.strip("/"), chosen)
    return templates.TemplateResponse(request, "legal.html", {"title": title, "body": body, "lang": chosen, "languages": LANGUAGES}, headers={"Vary": "Accept-Language"})


@router.get("/app-ads.txt", response_class=PlainTextResponse)
async def app_ads() -> str:
    """Tells ad buyers that this AdMob account may sell the game's ads."""
    publisher = get_settings().admob_publisher_id
    if not publisher:
        raise HTTPException(404, "not_configured")
    return f"google.com, {publisher}, DIRECT, f08c47fec0942fa0\n"
