"""/api/v1/taxi/admin: driver approval, bookings, fares, pickup points, complaints, payments, stats."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func, select

from app.api.deps import Principal, require_csrf, require_principal
from app.core.errors import NotFound, ValidationFailed
from app.db import models as m
from app.db import taxi_models as t
from app.services.auth import Forbidden
from app.taxi import schemas as s
from app.taxi.access import ROLE_PERMISSIONS, Permission, Role, Staff
from app.taxi.geography import PLACES
from app.taxi.routes import TaxiDep
from app.taxi.service import REQUIRED_DOCUMENTS

router = APIRouter(prefix="/api/v1/taxi/admin", tags=["taxi admin"])


@dataclass(frozen=True, slots=True)
class AdminPrincipal:
    """A signed-in staff member and the role they are acting with."""

    user: m.User
    staff: Staff


def _gate(permission: Permission, principal_dep):
    """Build the dependency for one permission. ``principal_dep`` is ``require_csrf`` for the
    endpoints that change something, so a browser request must also carry the CSRF header."""

    # The principal is a default rather than Annotated[...]: this module uses postponed
    # annotations, so a closure variable inside an annotation would never resolve.
    def dependency(tx: TaxiDep, p: Principal = Depends(principal_dep)) -> AdminPrincipal:
        staff = tx.svc.staff_of(p.user)
        if not staff.is_staff:
            raise Forbidden("Admins only.")
        if not staff.can(permission):
            raise Forbidden(f"Your role ({staff.role}) may not {permission.value}.")
        return AdminPrincipal(p.user, staff)

    return dependency


def _reader(permission: Permission):
    return Annotated[AdminPrincipal, Depends(_gate(permission, require_principal))]


def _writer(permission: Permission):
    return Annotated[AdminPrincipal, Depends(_gate(permission, require_csrf))]


P = Permission

# One dependency per permission. The admin website's menu mirrors these, but the server decides.
DriversView = _reader(P.DRIVERS_VIEW)
DriversReview = _writer(P.DRIVERS_REVIEW)
DocumentsView = _reader(P.DOCUMENTS_VIEW)
VehiclesReview = _writer(P.VEHICLES_REVIEW)
JourneysView = _reader(P.JOURNEYS_VIEW)
JourneysSuspend = _writer(P.JOURNEYS_SUSPEND)
BookingsView = _reader(P.BOOKINGS_VIEW)
UsersView = _reader(P.USERS_VIEW)
UsersBlock = _writer(P.USERS_BLOCK)
FaresRead = _reader(P.FARES_MANAGE)
FaresWrite = _writer(P.FARES_MANAGE)
PickupsRead = _reader(P.PICKUPS_MANAGE)
PickupsWrite = _writer(P.PICKUPS_MANAGE)
ComplaintsView = _reader(P.COMPLAINTS_VIEW)
ComplaintsManage = _writer(P.COMPLAINTS_MANAGE)
PaymentsView = _reader(P.PAYMENTS_VIEW)
PaymentsRefund = _writer(P.PAYMENTS_REFUND)
AnalyticsView = _reader(P.ANALYTICS_VIEW)
HistoryView = _reader(P.HISTORY_VIEW)
StaffRead = _reader(P.STAFF_MANAGE)
StaffWrite = _writer(P.STAFF_MANAGE)


def _driver_out(tx, d: t.DriverProfile) -> s.AdminDriverOut:
    base = s.DriverProfileOut.of(d, REQUIRED_DOCUMENTS)
    rating, count = tx.svc.rating_of(d.user_id)
    return s.AdminDriverOut(
        **base.model_dump(),
        phone=d.user.phone,
        telegram_name=d.user.display_name,
        created_at=d.created_at,
        rating=rating,
        ratings_count=count,
    )


@router.get("/drivers", response_model=list[s.AdminDriverOut])
def drivers(
    tx: TaxiDep, p: DriversView, status: Annotated[str | None, Query(max_length=12)] = "submitted"
) -> list[s.AdminDriverOut]:
    q = select(t.DriverProfile).order_by(t.DriverProfile.updated_at)
    if status:
        q = q.where(t.DriverProfile.status == status)
    if not p.staff.everywhere:
        q = q.where(t.DriverProfile.service_region.in_(list(p.staff.regions)))
    out = [_driver_out(tx, d) for d in tx.db.scalars(q.limit(200))]
    tx.done()
    return out


@router.get("/drivers/{driver_id}", response_model=s.AdminDriverOut)
def driver(driver_id: uuid.UUID, tx: TaxiDep, p: DriversView) -> s.AdminDriverOut:
    d = tx.db.get(t.DriverProfile, driver_id)
    # Out of scope reads as "not found": a district operator is not told who works elsewhere.
    if d is None or not tx.svc.sees_driver(p.staff, d):
        raise NotFound("Driver not found.")
    out = _driver_out(tx, d)
    tx.done()
    return out


@router.get("/documents/{document_id}", response_class=Response)
def document(document_id: uuid.UUID, tx: TaxiDep, p: DocumentsView) -> Response:
    """A driver's document photo. Each view is written to the status log and the audit log."""
    doc = tx.db.get(t.DriverDocument, document_id)
    if doc is None or not tx.svc.sees_driver(p.staff, doc.driver):
        raise NotFound("Document not found.")
    tx.svc.log_document_view(p.user, doc)
    tx.svc.audit(p.user, p.staff, "document.view", "document", doc.id, new={"kind": doc.kind})
    tx.done()
    return Response(
        doc.data,
        media_type=doc.content_type,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
            "Content-Disposition": 'inline; filename="document"',
        },
    )


@router.post("/drivers/{driver_id}/review", response_model=s.AdminDriverOut)
def review(driver_id: uuid.UUID, body: s.ReviewIn, tx: TaxiDep, p: DriversReview) -> s.AdminDriverOut:
    existing = tx.db.get(t.DriverProfile, driver_id)
    if existing is None or not tx.svc.sees_driver(p.staff, existing):
        raise NotFound("Driver not found.")
    was = existing.status
    d = tx.svc.review_driver(p.user, driver_id, body.decision, body.reason)
    tx.svc.audit(
        p.user,
        p.staff,
        f"driver.{body.decision}",
        "driver",
        d.id,
        old={"status": was},
        new={"status": d.status},
        reason=body.reason,
    )
    out = _driver_out(tx, d)
    tx.done()
    return out


@router.post("/vehicles/{vehicle_id}/review", response_model=s.AdminDriverOut)
def review_vehicle(
    vehicle_id: uuid.UUID, body: s.ReviewIn, tx: TaxiDep, p: VehiclesReview
) -> s.AdminDriverOut:
    if body.decision == "suspend":
        raise ValidationFailed(
            "A car is approved or rejected.", details=[{"field": "decision", "message": "approve or reject"}]
        )
    existing = tx.db.get(t.Vehicle, vehicle_id)
    if existing is None or not tx.svc.sees_driver(p.staff, existing.driver):
        raise NotFound("Vehicle not found.")
    was = existing.status
    car = tx.svc.review_vehicle(p.user, vehicle_id, body.decision, body.reason)
    tx.svc.audit(
        p.user,
        p.staff,
        f"vehicle.{body.decision}",
        "vehicle",
        car.id,
        old={"status": was},
        new={"status": car.status},
        reason=body.reason,
    )
    out = _driver_out(tx, car.driver)
    tx.done()
    return out


@router.get("/bookings", response_model=list[s.AdminBookingOut])
def bookings(
    tx: TaxiDep, p: BookingsView, status: Annotated[str | None, Query(max_length=24)] = None
) -> list[s.AdminBookingOut]:
    q = tx.svc.scoped_bookings(p.staff).order_by(t.Booking.created_at.desc())
    if status:
        q = q.where(t.Booking.status == status)
    out = [
        s.AdminBookingOut(
            id=b.id,
            status=b.status,
            status_reason=b.status_reason,
            source=b.source,
            route=tx.svc._route(b.trip.origin_id, b.trip.destination_id),
            departs_at=b.trip.departs_at,
            seats=b.seats,
            total=b.total,
            payment_method=b.payment_method,
            passenger_phone=b.passenger.phone,
            driver_name=b.trip.driver.full_name,
            created_at=b.created_at,
        )
        for b in tx.db.scalars(q.limit(300))
    ]
    tx.done()
    return out


def _check_corridor_end(value: str, field: str) -> None:
    if value.startswith("region:"):
        if not any(p.region == value[7:] for p in PLACES.values()):
            raise ValidationFailed(
                "Unknown region.", details=[{"field": field, "message": "Unknown region."}]
            )
    elif value not in PLACES:
        raise ValidationFailed("Unknown place.", details=[{"field": field, "message": "Unknown place."}])


@router.get("/fare-rules", response_model=list[s.FareRuleOut])
def fare_rules(tx: TaxiDep, p: FaresRead) -> list[s.FareRuleOut]:
    rows = tx.db.scalars(select(t.FareRule).order_by(t.FareRule.origin, t.FareRule.destination))
    out = [
        s.FareRuleOut.model_validate(r, from_attributes=True)
        for r in rows
        if tx.svc.sees_corridor_end(p.staff, r.origin) or tx.svc.sees_corridor_end(p.staff, r.destination)
    ]
    tx.done()
    return out


@router.post("/fare-rules", response_model=s.FareRuleOut)
def save_fare_rule(body: s.FareRuleIn, tx: TaxiDep, p: FaresWrite) -> s.FareRuleOut:
    """Create or replace the rule for this corridor."""
    _check_corridor_end(body.origin, "origin")
    _check_corridor_end(body.destination, "destination")
    if body.seat_max < body.seat_min or body.car_max < body.car_min:
        raise ValidationFailed("Maximum must not be below minimum.")
    # A corridor must touch the administrator's area, the same rule journeys use: the pilot's own
    # routes (Sariosiyo to Tashkent) always have one end elsewhere, so demanding both would leave
    # a regional administrator unable to price the routes they actually run.
    if not (
        tx.svc.sees_corridor_end(p.staff, body.origin) or tx.svc.sees_corridor_end(p.staff, body.destination)
    ):
        raise Forbidden("Neither end of this corridor is in your area.")
    rule = tx.db.scalar(
        select(t.FareRule).where(t.FareRule.origin == body.origin, t.FareRule.destination == body.destination)
    )
    before = None if rule is None else {k: getattr(rule, k) for k in body.model_dump() if hasattr(rule, k)}
    if rule is None:
        rule = t.FareRule(**body.model_dump())
        tx.db.add(rule)
    else:
        for k, v in body.model_dump().items():
            setattr(rule, k, v)
    tx.db.flush()
    tx.svc._log("fare_rule", rule.id, None, "saved", p.user, f"{body.origin} → {body.destination}")
    tx.svc.audit(p.user, p.staff, "fare_rule.save", "fare_rule", rule.id, old=before, new=body.model_dump())
    out = s.FareRuleOut.model_validate(rule, from_attributes=True)
    tx.done()
    return out


@router.delete("/fare-rules/{rule_id}", status_code=204)
def delete_fare_rule(rule_id: uuid.UUID, tx: TaxiDep, p: FaresWrite) -> Response:
    rule = tx.db.get(t.FareRule, rule_id)
    if rule is None or not (
        tx.svc.sees_corridor_end(p.staff, rule.origin) or tx.svc.sees_corridor_end(p.staff, rule.destination)
    ):
        raise NotFound("Rule not found.")
    tx.svc._log("fare_rule", rule.id, "saved", "deleted", p.user, f"{rule.origin} → {rule.destination}")
    tx.svc.audit(
        p.user,
        p.staff,
        "fare_rule.delete",
        "fare_rule",
        rule.id,
        old={"origin": rule.origin, "destination": rule.destination, "enabled": rule.enabled},
        new=None,
    )
    tx.db.delete(rule)
    tx.done()
    return Response(status_code=204)


@router.get("/pickup-points", response_model=list[s.PickupPointOut])
def all_pickup_points(tx: TaxiDep, p: PickupsRead) -> list[s.PickupPointOut]:
    q = (
        select(t.PickupPoint)
        .where(t.PickupPoint.is_active.is_(True))
        .order_by(t.PickupPoint.location_id, t.PickupPoint.name)
    )
    if not p.staff.everywhere:
        q = q.where(t.PickupPoint.location_id.in_(list(p.staff.place_ids())))
    out = [s.PickupPointOut.of(x) for x in tx.db.scalars(q)]
    tx.done()
    return out


@router.post("/pickup-points", response_model=s.PickupPointOut, status_code=201)
def add_pickup_point(body: s.PickupPointIn, tx: TaxiDep, p: PickupsWrite) -> s.PickupPointOut:
    if body.location_id not in PLACES:
        raise ValidationFailed(
            "Unknown place.", details=[{"field": "location_id", "message": "Unknown place."}]
        )
    if not p.staff.allows_place(body.location_id):
        raise Forbidden("That place is outside your area.")
    point = t.PickupPoint(location_id=body.location_id, name=body.name, note=body.note)
    tx.db.add(point)
    tx.db.flush()
    tx.svc._log("pickup_point", point.id, None, "active", p.user)
    tx.svc.audit(
        p.user,
        p.staff,
        "pickup_point.add",
        "pickup_point",
        point.id,
        new={"location_id": point.location_id, "name": point.name},
    )
    out = s.PickupPointOut.of(point)
    tx.done()
    return out


@router.delete("/pickup-points/{point_id}", status_code=204)
def remove_pickup_point(point_id: uuid.UUID, tx: TaxiDep, p: PickupsWrite) -> Response:
    point = tx.db.get(t.PickupPoint, point_id)
    if point is None or not p.staff.allows_place(point.location_id):
        raise NotFound("Pickup point not found.")
    point.is_active = False  # trips that used it keep their history
    tx.svc._log("pickup_point", point.id, "active", "inactive", p.user)
    tx.svc.audit(
        p.user,
        p.staff,
        "pickup_point.remove",
        "pickup_point",
        point.id,
        old={"location_id": point.location_id, "name": point.name, "is_active": True},
        new={"is_active": False},
    )
    tx.done()
    return Response(status_code=204)


def _phone(tx, user_id) -> str | None:
    if user_id is None:
        return None
    u = tx.db.get(t.User, user_id)
    return u.phone if u else None


@router.get("/complaints", response_model=list[s.ComplaintOut])
def complaints(
    tx: TaxiDep, p: ComplaintsView, status: Annotated[str | None, Query(max_length=10)] = None
) -> list[s.ComplaintOut]:
    q = tx.svc.scoped_complaints(p.staff).order_by(t.Complaint.created_at.desc())
    if status:
        q = q.where(t.Complaint.status == status)
    out = []
    for c in tx.db.scalars(q.limit(300)):
        author = tx.db.get(t.User, c.author_id)
        out.append(
            s.ComplaintOut(
                id=c.id,
                booking_id=c.booking_id,
                author_phone=author.phone if author else None,
                kind=c.kind,
                text=c.text,
                status=c.status,
                resolution=c.resolution,
                assigned_phone=_phone(tx, c.assigned_to),
                created_at=c.created_at,
            )
        )
    tx.done()
    return out


@router.post("/complaints/{complaint_id}", response_model=s.ComplaintOut)
def update_complaint(
    complaint_id: uuid.UUID, body: s.ComplaintUpdateIn, tx: TaxiDep, p: ComplaintsManage
) -> s.ComplaintOut:
    c = tx.db.get(t.Complaint, complaint_id)
    booking = None if c is None else tx.db.get(t.Booking, c.booking_id)
    if c is None or booking is None or not tx.svc.sees_booking(p.staff, booking):
        raise NotFound("Complaint not found.")
    was = c.status
    tx.svc._set(c, "complaint", body.status, p.user, body.resolution)
    tx.svc.audit(
        p.user,
        p.staff,
        "complaint.update",
        "complaint",
        c.id,
        old={"status": was},
        new={"status": body.status},
        reason=body.resolution,
    )
    c.resolution, c.handled_by = body.resolution, p.user.id
    if body.status == "in_review" or c.assigned_to is None:
        c.assigned_to = p.user.id
    author = tx.db.get(t.User, c.author_id)
    if body.status in ("resolved", "dismissed") and author:
        tx.svc._notify(
            author,
            f"Shikoyatingiz koʻrib chiqildi: {body.resolution or body.status}.",
            kind="support_response",
        )
    out = s.ComplaintOut(
        id=c.id,
        booking_id=c.booking_id,
        author_phone=author.phone if author else None,
        kind=c.kind,
        text=c.text,
        status=c.status,
        resolution=c.resolution,
        assigned_phone=_phone(tx, c.assigned_to),
        created_at=c.created_at,
    )
    tx.done()
    return out


@router.get("/payments", response_model=list[s.PaymentOut])
def payments(
    tx: TaxiDep, p: PaymentsView, status: Annotated[str | None, Query(max_length=20)] = None
) -> list[s.PaymentOut]:
    q = tx.svc.scoped_payments(p.staff).order_by(t.Payment.created_at.desc())
    if status:
        q = q.where(t.Payment.status == status)
    out = [s.PaymentOut.model_validate(x, from_attributes=True) for x in tx.db.scalars(q.limit(300))]
    tx.done()
    return out


@router.post("/payments/{payment_id}/refund", response_model=s.PaymentOut)
def refund(payment_id: uuid.UUID, body: s.RefundIn, tx: TaxiDep, p: PaymentsRefund) -> s.PaymentOut:
    existing = tx.db.get(t.Payment, payment_id)
    if existing is None or not tx.svc.sees_booking(p.staff, existing.booking):
        raise NotFound("Payment not found.")
    before = {"status": existing.status, "refunded_amount": existing.refunded_amount}
    payment = tx.svc.refund(p.user, payment_id, body.amount, body.reason)
    tx.svc.audit(
        p.user,
        p.staff,
        "payment.refund",
        "payment",
        payment.id,
        old=before,
        new={"status": payment.status, "refunded_amount": payment.refunded_amount},
        reason=body.reason,
    )
    out = s.PaymentOut.model_validate(payment, from_attributes=True)
    tx.done()
    return out


@router.get("/stats")
def stats(tx: TaxiDep, p: AnalyticsView) -> dict:
    out = tx.svc.stats(p.staff)
    tx.done()
    return out


# --- journeys, people, history, analytics -----------------------------------------------------------
@router.get("/journeys", response_model=list[s.AdminTripOut])
def journeys(
    tx: TaxiDep,
    p: JourneysView,
    status: Annotated[str | None, Query(max_length=12)] = None,
    place: Annotated[str | None, Query(max_length=64, description="Origin or destination place id.")] = None,
) -> list[s.AdminTripOut]:
    out = []
    for trip in tx.svc.admin_trips(status, place, p.staff):
        out.append(
            s.AdminTripOut(
                id=trip.id,
                route=tx.svc._route(trip.origin_id, trip.destination_id),
                departs_at=trip.departs_at,
                status=trip.status,
                seats_total=trip.seats_total,
                seats_free=trip.seats_free,
                seat_price=trip.seat_price,
                driver_name=trip.driver.full_name,
                driver_phone=trip.driver.user.phone,
                bookings=len(tx.svc.trip_bookings(trip)),
            )
        )
    tx.done()
    return out


@router.post("/journeys/{trip_id}/suspend", response_model=s.AdminTripOut)
def suspend_journey(trip_id: uuid.UUID, body: s.ReasonIn, tx: TaxiDep, p: JourneysSuspend) -> s.AdminTripOut:
    existing = tx.db.get(t.Trip, trip_id)
    if existing is None or not tx.svc.sees_trip(p.staff, existing):
        raise NotFound("Journey not found.")
    was = existing.status
    trip = tx.svc.suspend_listing(p.user, trip_id, body.reason or "")
    tx.svc.audit(
        p.user,
        p.staff,
        "journey.suspend",
        "trip",
        trip.id,
        old={"status": was},
        new={"status": trip.status},
        reason=body.reason,
    )
    out = s.AdminTripOut(
        id=trip.id,
        route=tx.svc._route(trip.origin_id, trip.destination_id),
        departs_at=trip.departs_at,
        status=trip.status,
        seats_total=trip.seats_total,
        seats_free=trip.seats_free,
        seat_price=trip.seat_price,
        driver_name=trip.driver.full_name,
        driver_phone=trip.driver.user.phone,
        bookings=len(tx.svc.trip_bookings(trip)),
    )
    tx.done()
    return out


def _user_row(tx, u: t.User) -> s.AdminUserOut:
    driver = tx.svc.driver_of(u)
    bookings = tx.db.scalar(select(func.count()).select_from(t.Booking).where(t.Booking.passenger_id == u.id))
    return s.AdminUserOut(
        id=u.id,
        phone=u.phone,
        display_name=u.display_name,
        is_active=u.is_active,
        is_admin=u.is_admin,
        driver_status=driver.status if driver else None,
        bookings=int(bookings or 0),
        created_at=u.created_at,
    )


@router.get("/users", response_model=list[s.AdminUserOut])
def users(
    tx: TaxiDep, p: UsersView, q: Annotated[str | None, Query(max_length=60)] = None
) -> list[s.AdminUserOut]:
    out = [_user_row(tx, u) for u in tx.svc.admin_users(q, p.staff)]
    tx.done()
    return out


@router.post("/users/{user_id}/block", response_model=s.AdminUserOut)
def block_user(user_id: uuid.UUID, body: s.ReasonIn, tx: TaxiDep, p: UsersBlock) -> s.AdminUserOut:
    out = _user_row(tx, tx.svc.set_user_active(p.user, user_id, False, body.reason))
    tx.svc.audit(
        p.user,
        p.staff,
        "user.block",
        "user",
        user_id,
        old={"is_active": True},
        new={"is_active": False},
        reason=body.reason,
    )
    tx.done()
    return out


@router.post("/users/{user_id}/unblock", response_model=s.AdminUserOut)
def unblock_user(user_id: uuid.UUID, tx: TaxiDep, p: UsersBlock) -> s.AdminUserOut:
    out = _user_row(tx, tx.svc.set_user_active(p.user, user_id, True, None))
    tx.svc.audit(
        p.user,
        p.staff,
        "user.unblock",
        "user",
        user_id,
        old={"is_active": False},
        new={"is_active": True},
    )
    tx.done()
    return out


@router.get("/history", response_model=list[s.HistoryOut])
def history(
    tx: TaxiDep,
    _: HistoryView,
    subject_type: Annotated[str | None, Query(max_length=16)] = None,
    subject_id: Annotated[str | None, Query(max_length=40)] = None,
) -> list[s.HistoryOut]:
    """The audit trail: every status change, with who made it and why (pricing changes included)."""
    phones: dict = {}
    out = []
    for row in tx.svc.history(subject_type, subject_id):
        if row.actor_id and row.actor_id not in phones:
            actor = tx.db.get(t.User, row.actor_id)
            phones[row.actor_id] = actor.phone if actor else None
        out.append(
            s.HistoryOut(
                subject_type=row.subject_type,
                subject_id=row.subject_id,
                old_status=row.old_status,
                new_status=row.new_status,
                actor_phone=phones.get(row.actor_id) if row.actor_id else None,
                reason=row.reason,
                at=row.at,
            )
        )
    tx.done()
    return out


@router.get("/analytics")
def analytics(tx: TaxiDep, p: AnalyticsView, days: Annotated[int, Query(ge=1, le=90)] = 14) -> dict:
    out = tx.svc.analytics(days, p.staff)
    tx.done()
    return out


# --- staff roles and the audit trail (app/taxi/access.py) -----------------------------------------
@router.get("/me/access", response_model=s.MyAccessOut)
def my_access(tx: TaxiDep, p: Annotated[Principal, Depends(require_principal)]) -> s.MyAccessOut:
    """What the signed-in person may do. Any signed-in person may ask; somebody with no role gets
    an empty answer, which is how the admin website knows to show the sign-in notice."""
    staff = tx.svc.staff_of(p.user)
    out = s.MyAccessOut(
        role=staff.role.value if staff.role else None,
        scope=list(staff.scope),
        everywhere=staff.everywhere,
        permissions=sorted(x.value for x in staff.permissions),
        regions=sorted(staff.regions),
    )
    tx.done()
    return out


def _staff_out(tx, grant: t.StaffRole) -> s.StaffMemberOut:
    role = Staff(role=Role(grant.role), scope=tuple(grant.scope or ()))
    return s.StaffMemberOut(
        id=grant.id,
        user_id=grant.user_id,
        phone=grant.user.phone,
        display_name=grant.user.display_name,
        role=grant.role,
        scope=list(grant.scope or ()),
        permissions=sorted(x.value for x in role.permissions),
        granted_by_phone=_phone(tx, grant.granted_by),
        granted_at=grant.granted_at,
        note=grant.note,
    )


@router.get("/staff", response_model=list[s.StaffMemberOut])
def staff_members(tx: TaxiDep, _: StaffRead) -> list[s.StaffMemberOut]:
    out = [_staff_out(tx, g) for g in tx.svc.staff_members()]
    tx.done()
    return out


@router.post("/staff", response_model=s.StaffMemberOut, status_code=201)
def grant_staff_role(body: s.StaffGrantIn, tx: TaxiDep, p: StaffWrite) -> s.StaffMemberOut:
    """Give somebody a role. Replaces any role they already have; the old grant is kept, revoked."""
    grant = tx.svc.grant_role(p.user, p.staff, body.phone, body.role, body.scope, body.note)
    out = _staff_out(tx, grant)
    tx.done()
    return out


@router.delete("/staff/{grant_id}", status_code=204)
def revoke_staff_role(
    grant_id: uuid.UUID,
    tx: TaxiDep,
    p: StaffWrite,
    reason: Annotated[str | None, Query(max_length=280)] = None,
) -> Response:
    tx.svc.revoke_role(p.user, p.staff, grant_id, reason)
    tx.done()
    return Response(status_code=204)


@router.get("/roles")
def roles(_: StaffRead) -> dict[str, list[str]]:
    """The roles and what each one may do, so the admin website never has to hardcode them."""
    return {r.value: sorted(x.value for x in ROLE_PERMISSIONS[r]) for r in Role}


@router.get("/audit", response_model=list[s.AuditEntryOut])
def audit(
    tx: TaxiDep,
    p: HistoryView,
    entity_type: Annotated[str | None, Query(max_length=24)] = None,
    entity_id: Annotated[str | None, Query(max_length=40)] = None,
) -> list[s.AuditEntryOut]:
    """Administrative actions: who changed which record, from what, to what and why."""
    phones: dict = {}
    out = []
    for row in tx.svc.audit_entries(p.user, p.staff, entity_type, entity_id):
        if row.actor_id and row.actor_id not in phones:
            phones[row.actor_id] = _phone(tx, row.actor_id)
        out.append(
            s.AuditEntryOut(
                id=row.id,
                actor_phone=phones.get(row.actor_id) if row.actor_id else None,
                actor_role=row.actor_role,
                action=row.action,
                entity_type=row.entity_type,
                entity_id=row.entity_id,
                old_value=row.old_value,
                new_value=row.new_value,
                reason=row.reason,
                at=row.at,
            )
        )
    tx.done()
    return out
