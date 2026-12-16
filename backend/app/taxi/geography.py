"""Where taxi trips may go: Uzbek districts and cities, at least one end in the home region."""

from __future__ import annotations

import re
from collections.abc import Iterable

from app.core.errors import ValidationFailed
from app.data.reference import LOCATIONS
from app.domain.models import Location

# Districts and cities of Uzbekistan. Whole regions ("Samarqand viloyati") are too vague to drive to.
PLACES: dict[str, Location] = {
    loc.id: loc for loc in LOCATIONS if loc.country_code == "UZ" and not loc.id.startswith("region-")
}

_PHONE = re.compile(r"^\+[1-9]\d{7,14}$")


def place(location_id: str, field: str) -> Location:
    loc = PLACES.get(location_id)
    if loc is None:
        raise ValidationFailed(
            "Unknown place.", details=[{"field": field, "message": "Choose a place from the list."}]
        )
    return loc


def in_home(loc: Location, home_regions: Iterable[str]) -> bool:
    return loc.region in set(home_regions)


def check_route(
    origin_id: str, destination_id: str, home_regions: Iterable[str]
) -> tuple[Location, Location]:
    """Both places must exist, differ, and at least one must be in the pilot's home region."""
    origin, destination = place(origin_id, "origin_id"), place(destination_id, "destination_id")
    if origin.id == destination.id:
        raise ValidationFailed(
            "Origin and destination are the same.",
            details=[{"field": "destination_id", "message": "Choose a different place."}],
        )
    homes = list(home_regions)
    if not (in_home(origin, homes) or in_home(destination, homes)):
        raise ValidationFailed(
            "The pilot only serves trips that start or end in Surxondaryo.",
            details=[{"field": "origin_id", "message": "Start or end the trip in Surxondaryo."}],
        )
    return origin, destination


def region_key(loc: Location) -> str:
    return f"region:{loc.region}"


def normalize_phone(raw: str) -> str | None:
    """Telegram sends contacts as '998901234567' or '+998 90 123 45 67'; store '+998901234567'."""
    digits = re.sub(r"[^\d+]", "", raw or "")
    phone = digits if digits.startswith("+") else "+" + digits
    return phone if _PHONE.match(phone) else None
