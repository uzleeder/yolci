"""Staff roles, permissions and the regions each staff member may act in.

The pilot's rule (docs/taxi-pilot-spec.md, and the master specification section 18) is that an
operator for one district must not thereby see the whole country. So every admin endpoint asks for
a named permission, and every record an endpoint returns is filtered by the staff member's scope.
Both checks run on the server; the admin website's menu is a convenience, never the boundary.

Scope entries are strings:

* ``region:<Location.region>``  — a whole region, e.g. ``region:Surxondaryo viloyati``
* ``place:<Location.id>``       — one district or city, e.g. ``place:district-surxondaryo-sariosiyo``

An empty scope means "everywhere", and only the two platform-wide roles may have one.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from enum import StrEnum

from app.core.errors import ValidationFailed
from app.taxi.geography import PLACES

REGION_PREFIX = "region:"
PLACE_PREFIX = "place:"


class Role(StrEnum):
    """The staff roles. Driver and passenger are not here: they come from the person's own
    records (a driver profile, a booking), not from a grant."""

    SUPER_ADMIN = "super_admin"
    PLATFORM_ADMIN = "platform_admin"
    REGIONAL_ADMIN = "regional_admin"
    DISTRICT_OPERATOR = "district_operator"
    VERIFICATION_OFFICER = "verification_officer"
    SUPPORT_AGENT = "support_agent"


class Permission(StrEnum):
    DRIVERS_VIEW = "drivers.view"
    DRIVERS_REVIEW = "drivers.review"
    DOCUMENTS_VIEW = "documents.view"
    VEHICLES_REVIEW = "vehicles.review"
    JOURNEYS_VIEW = "journeys.view"
    JOURNEYS_SUSPEND = "journeys.suspend"
    BOOKINGS_VIEW = "bookings.view"
    USERS_VIEW = "users.view"
    USERS_BLOCK = "users.block"
    FARES_MANAGE = "fares.manage"
    PICKUPS_MANAGE = "pickups.manage"
    COMPLAINTS_VIEW = "complaints.view"
    COMPLAINTS_MANAGE = "complaints.manage"
    PAYMENTS_VIEW = "payments.view"
    PAYMENTS_REFUND = "payments.refund"
    ANALYTICS_VIEW = "analytics.view"
    HISTORY_VIEW = "history.view"
    STAFF_MANAGE = "staff.manage"


P = Permission

# Roles that act across the whole platform; these are the only roles allowed an empty scope.
PLATFORM_WIDE = frozenset({Role.SUPER_ADMIN, Role.PLATFORM_ADMIN})

# Driver documents are identity papers. Only the roles that must check them can open them, and
# every view is written to the log (TaxiService.log_document_view).
_ALL = frozenset(Permission)

ROLE_PERMISSIONS: dict[Role, frozenset[Permission]] = {
    Role.SUPER_ADMIN: _ALL,
    Role.PLATFORM_ADMIN: _ALL - {P.STAFF_MANAGE},
    Role.REGIONAL_ADMIN: frozenset(
        {
            P.DRIVERS_VIEW,
            P.DRIVERS_REVIEW,
            P.DOCUMENTS_VIEW,
            P.VEHICLES_REVIEW,
            P.JOURNEYS_VIEW,
            P.JOURNEYS_SUSPEND,
            P.BOOKINGS_VIEW,
            P.USERS_VIEW,
            P.FARES_MANAGE,
            P.PICKUPS_MANAGE,
            P.COMPLAINTS_VIEW,
            P.COMPLAINTS_MANAGE,
            P.PAYMENTS_VIEW,
            P.ANALYTICS_VIEW,
            P.HISTORY_VIEW,
        }
    ),
    Role.DISTRICT_OPERATOR: frozenset(
        {
            P.DRIVERS_VIEW,
            P.JOURNEYS_VIEW,
            P.BOOKINGS_VIEW,
            P.PICKUPS_MANAGE,
            P.COMPLAINTS_VIEW,
            P.ANALYTICS_VIEW,
            P.HISTORY_VIEW,
        }
    ),
    Role.VERIFICATION_OFFICER: frozenset(
        {
            P.DRIVERS_VIEW,
            P.DRIVERS_REVIEW,
            P.DOCUMENTS_VIEW,
            P.VEHICLES_REVIEW,
            P.HISTORY_VIEW,
        }
    ),
    Role.SUPPORT_AGENT: frozenset(
        {
            P.DRIVERS_VIEW,
            P.JOURNEYS_VIEW,
            P.BOOKINGS_VIEW,
            P.USERS_VIEW,
            P.COMPLAINTS_VIEW,
            P.COMPLAINTS_MANAGE,
            P.PAYMENTS_VIEW,
            P.HISTORY_VIEW,
        }
    ),
}


def check_scope_entries(role: Role, scope: Sequence[str]) -> list[str]:
    """Validate a grant's scope, returning it cleaned. Raises ValidationFailed on bad input."""
    cleaned: list[str] = []
    for raw in scope:
        entry = (raw or "").strip()
        if entry.startswith(REGION_PREFIX):
            name = entry[len(REGION_PREFIX) :]
            if not any(p.region == name for p in PLACES.values()):
                raise ValidationFailed(
                    "Unknown region in the scope.",
                    details=[{"field": "scope", "message": f"No region called {name!r}."}],
                )
        elif entry.startswith(PLACE_PREFIX):
            place_id = entry[len(PLACE_PREFIX) :]
            if place_id not in PLACES:
                raise ValidationFailed(
                    "Unknown place in the scope.",
                    details=[{"field": "scope", "message": f"No place with id {place_id!r}."}],
                )
        else:
            raise ValidationFailed(
                "A scope entry must start with 'region:' or 'place:'.",
                details=[{"field": "scope", "message": f"Cannot read {entry!r}."}],
            )
        if entry not in cleaned:
            cleaned.append(entry)

    if not cleaned and role not in PLATFORM_WIDE:
        raise ValidationFailed(
            "This role needs at least one region or place.",
            details=[
                {
                    "field": "scope",
                    "message": f"Only {', '.join(sorted(PLATFORM_WIDE))} may work everywhere.",
                }
            ],
        )
    if cleaned and role in PLATFORM_WIDE:
        raise ValidationFailed(
            "A platform-wide role cannot be limited to a region.",
            details=[{"field": "scope", "message": "Leave the scope empty, or choose another role."}],
        )
    return cleaned


@dataclass(frozen=True, slots=True)
class Staff:
    """What one signed-in staff member may do. ``Staff.nobody()`` is a person with no grant."""

    role: Role | None
    scope: tuple[str, ...] = ()

    @staticmethod
    def nobody() -> Staff:
        return Staff(role=None)

    @property
    def is_staff(self) -> bool:
        return self.role is not None

    @property
    def everywhere(self) -> bool:
        """True when no region limits apply (the two platform-wide roles)."""
        return self.is_staff and not self.scope

    @property
    def permissions(self) -> frozenset[Permission]:
        return ROLE_PERMISSIONS.get(self.role, frozenset()) if self.role else frozenset()

    def can(self, permission: Permission) -> bool:
        return permission in self.permissions

    # --- regions ---------------------------------------------------------------------------
    @property
    def regions(self) -> frozenset[str]:
        """Every region the scope touches, whether granted whole or through one of its places."""
        names = {e[len(REGION_PREFIX) :] for e in self.scope if e.startswith(REGION_PREFIX)}
        for entry in self.scope:
            if entry.startswith(PLACE_PREFIX):
                place = PLACES.get(entry[len(PLACE_PREFIX) :])
                if place is not None:
                    names.add(place.region)
        return frozenset(names)

    @property
    def whole_regions(self) -> frozenset[str]:
        """Regions granted as a whole (``region:``), so every place in them is in scope."""
        return frozenset(e[len(REGION_PREFIX) :] for e in self.scope if e.startswith(REGION_PREFIX))

    @property
    def places(self) -> frozenset[str]:
        """Individually granted ``Location.id`` values."""
        return frozenset(e[len(PLACE_PREFIX) :] for e in self.scope if e.startswith(PLACE_PREFIX))

    def allows_place(self, location_id: str | None) -> bool:
        """Is this one place inside the scope?"""
        if self.everywhere:
            return True
        if not self.is_staff or location_id is None:
            return self.everywhere
        if location_id in self.places:
            return True
        place = PLACES.get(location_id)
        return place is not None and place.region in self.whole_regions

    def allows_route(self, origin_id: str | None, destination_id: str | None) -> bool:
        """A journey is in scope when either end of it is (spec: trips start or end locally)."""
        if self.everywhere:
            return True
        return self.allows_place(origin_id) or self.allows_place(destination_id)

    def allows_region(self, region: str | None) -> bool:
        """For records that name a region rather than a place, e.g. a driver's service region."""
        if self.everywhere:
            return True
        return region is not None and region in self.regions

    def place_ids(self) -> frozenset[str]:
        """Every ``Location.id`` in scope, for building database filters."""
        if self.everywhere:
            return frozenset(PLACES)
        whole = self.whole_regions
        return frozenset(self.places) | frozenset(p.id for p in PLACES.values() if p.region in whole)
