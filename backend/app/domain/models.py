"""Places Yölçi serves."""

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Location:
    id: str
    name: str
    country_code: str
    region: str
    timezone: str
    latitude: float | None
    longitude: float | None
    aliases: tuple[str, ...] = ()
