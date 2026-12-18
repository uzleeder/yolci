"""/api/v1/assistant: T-AI, the rule-based trip assistant (app/assistant.py)."""

from __future__ import annotations

from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app.assistant import answer

router = APIRouter(prefix="/api/v1", tags=["assistant"])


class AskIn(BaseModel):
    text: Annotated[str, Field(min_length=1, max_length=500)]
    ui_language: Literal["uz", "ru", "en"] = "uz"


class TaxiSearchOut(BaseModel):
    origin_id: str
    origin_name: str
    destination_id: str
    destination_name: str
    date: str
    seats: int


class GuideMentionOut(BaseModel):
    name: str
    area: str | None = None


class QuickReplyOut(BaseModel):
    label: str
    text: str


class AskOut(BaseModel):
    language: str
    answer: str
    search: TaxiSearchOut | None = Field(
        default=None, description="A taxi search for the app to run. Not a promise that a taxi is free."
    )
    places: list[GuideMentionOut] = []
    region_id: str | None = Field(default=None, description="Guide region of `places` (Explore).")
    quick_replies: list[QuickReplyOut] = []


@router.post("/assistant", response_model=AskOut)
def ask(body: AskIn, request: Request) -> AskOut:
    st = request.app.state.settings
    today = request.app.state.clock.now().astimezone(ZoneInfo(st.market_timezone)).date()
    r = answer(
        body.text,
        body.ui_language,
        today=today,
        home_regions=list(st.taxi_home_regions),
        home_routes_only=st.taxi_home_routes_only,
        default_origin_id=st.taxi_default_origin_id or None,
        max_days_ahead=st.taxi_max_days_ahead,
    )
    return AskOut(
        language=r.language,
        answer=r.answer,
        search=TaxiSearchOut(**r.search) if r.search else None,
        places=[GuideMentionOut(**p) for p in r.places],
        region_id=r.region_id,
        quick_replies=[QuickReplyOut(**q) for q in r.quick_replies],
    )
