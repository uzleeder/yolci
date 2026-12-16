"""/api/v1/regions: the regional guide shown in the app's Explore section.

The guide (app/data/region_guide.json, with an Uzbek version) is the owner's sourced text; its
pictures are served by this API under /media/guide/<region>/<slug>.webp.
"""

from __future__ import annotations

import json
from functools import cache
from pathlib import Path as FsPath
from typing import Annotated

from fastapi import APIRouter, Path, Query
from pydantic import BaseModel, Field

from app.core.errors import NotFound

router = APIRouter(prefix="/api/v1", tags=["explore"])

DATA = FsPath(__file__).resolve().parent.parent / "data"
_ID = Path(pattern=r"^[a-z0-9-]{2,40}$")


@cache
def regions() -> list[dict]:
    return json.loads((DATA / "regions.json").read_text(encoding="utf-8"))


@cache
def guide() -> dict:
    return json.loads((DATA / "region_guide.json").read_text(encoding="utf-8"))["regions"]


@cache
def _uzbek() -> dict:
    return json.loads((DATA / "region_guide_uz.json").read_text(encoding="utf-8"))["regions"]


def translated(region_id: str, slug: str, lang: str) -> dict[str, str] | None:
    """Name, text and location of a guide place in ``lang`` (only Uzbek besides English)."""
    if lang != "uz":
        return None
    return _uzbek().get(region_id, {}).get("places", {}).get(slug)


def intro_in(region_id: str, lang: str) -> str | None:
    return _uzbek().get(region_id, {}).get("intro") if lang == "uz" else None


class RegionOut(BaseModel):
    id: str
    name: str
    names: dict[str, str]


class GuidePlaceOut(BaseModel):
    slug: str
    name: str
    category: str
    text: str
    location: str | None = None
    about: str | None = None
    source: str | None = None
    image: str = Field(description="Path on this API: /media/guide/<region>/<slug>.webp")


class RegionGuideOut(BaseModel):
    region_id: str
    language: str = Field(description="en, or uz where an Uzbek translation exists.")
    intro: str
    route: str | None
    places: list[GuidePlaceOut]


@router.get("/regions", response_model=list[RegionOut])
def list_regions() -> list[RegionOut]:
    return [RegionOut(id=r["id"], name=r["names"]["en"], names=r["names"]) for r in regions()]


@router.get("/regions/{region_id}/guide", response_model=RegionGuideOut)
def region_guide(
    region_id: Annotated[str, _ID], lang: Annotated[str, Query(pattern="^(en|uz|ru)$")] = "en"
) -> RegionGuideOut:
    g = guide().get(region_id)
    if g is None:
        raise NotFound("Region not found.")
    places = []
    for p in g["places"]:
        uz = translated(region_id, p["slug"], lang) or {}
        places.append(
            GuidePlaceOut(
                slug=p["slug"],
                name=uz.get("name") or p["name"],
                category=p.get("category", ""),
                text=uz.get("text") or p["text"] or p.get("about") or "",
                location=uz.get("location") or p.get("location"),
                about=p.get("about") if not uz else None,
                source=p.get("source"),
                image=f"/media/guide/{region_id}/{p['slug']}.webp",
            )
        )
    return RegionGuideOut(
        region_id=region_id,
        language="uz" if lang == "uz" and intro_in(region_id, lang) else "en",
        intro=intro_in(region_id, lang) or g["intro"],
        route=g.get("route") if lang != "uz" else None,
        places=places,
    )
