"""/api/v1/taxi/admin: driver approval, bookings, fares, pickup points, complaints, payments, stats."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func, select

from app.api.deps import Principal, require_csrf, require_principal
from app.core.errors import NotFound, ValidationFailed
from app.db import taxi_models as t
from app.services.auth import Forbidden
from app.taxi import schemas as s
from app.taxi.geography import PLACES
from app.taxi.routes import TaxiDep
from app.taxi.service import REQUIRED_DOCUMENTS

router = APIRouter(prefix="/api/v1/taxi/admin", tags=["taxi admin"])


def require_admin(p: Annotated[Principal, Depends(require_principal)]) -> Principal:
    if not p.user.is_admin:
        raise Forbidden("Admins only.")
    return p


def require_admin_writer(p: Annotated[Principal, Depends(require_csrf)]) -> Principal:
    return require_admin(p)


Admin = Annotated[Principal, Depends(require_admin)]
AdminWriter = Annotated[Principal, Depends(require_admin_writer)]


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
    tx: TaxiDep, _: Admin, status: Annotated[str | None, Query(max_length=12)] = "submitted"
) -> list[s.AdminDriverOut]:
    q = select(t.DriverProfile).order_by(t.DriverProfile.updated_at)
    if status:
        q = q.where(t.DriverProfile.status == status)
    out = [_driver_out(tx, d) for d in tx.db.scalars(q.limit(200))]
    tx.done()
    return out


@router.get("/drivers/{driver_id}", response_model=s.AdminDriverOut)
def driver(driver_id: uuid.UUID, tx: TaxiDep, _: Admin) -> s.AdminDriverOut:
    d = tx.db.get(t.DriverProfile, driver_id)
    if d is None:
        raise NotFound("Driver not found.")
    out = _driver_out(tx, d)
    tx.done()
    return out


@router.get("/documents/{document_id}", response_class=Response)
def document(document_id: uuid.UUID, tx: TaxiDep, p: Admin) -> Response:
    """A driver's document photo. Each view is written to the status log."""
    doc = tx.db.get(t.DriverDocument, document_id)
    if doc is None:
        raise NotFound("Document not found.")
    tx.svc.log_document_view(p.user, doc)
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
def review(driver_id: uuid.UUID, body: s.ReviewIn, tx: TaxiDep, p: AdminWriter) -> s.AdminDriverOut:
    d = tx.svc.review_driver(p.user, driver_id, body.decision, body.reason)
    out = _driver_out(tx, d)
    tx.done()
    return out


@router.post("/vehicles/{vehicle_id}/review", response_model=s.AdminDriverOut)
def review_vehicle(vehicle_id: uuid.UUID, body: s.ReviewIn, tx: TaxiDep, p: AdminWriter) -> s.AdminDriverOut:
    if body.decision == "suspend":
        raise ValidationFailed(
            "A car is approved or rejected.", details=[{"field": "decision", "message": "approve or reject"}]
        )
    car = tx.svc.review_vehicle(p.user, vehicle_id, body.decision, body.reason)
    out = _driver_out(tx, car.driver)
    tx.done()
    return out


@router.get("/bookings", response_model=list[s.AdminBookingOut])
def bookings(
    tx: TaxiDep, _: Admin, status: Annotated[str | None, Query(max_length=24)] = None
) -> list[s.AdminBookingOut]:
    q = select(t.Booking).order_by(t.Booking.created_at.desc())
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
def fare_rules(tx: TaxiDep, _: Admin) -> list[s.FareRuleOut]:
    rows = tx.db.scalars(select(t.FareRule).order_by(t.FareRule.origin, t.FareRule.destination))
    out = [s.FareRuleOut.model_validate(r, from_attributes=True) for r in rows]
    tx.done()
    return out


@router.post("/fare-rules", response_model=s.FareRuleOut)
def save_fare_rule(body: s.FareRuleIn, tx: TaxiDep, p: AdminWriter) -> s.FareRuleOut:
    """Create or replace the rule for this corridor."""
    _check_corridor_end(body.origin, "origin")
    _check_corridor_end(body.destination, "destination")
    if body.seat_max < body.seat_min or body.car_max < body.car_min:
        raise ValidationFailed("Maximum must not be below minimum.")
    rule = tx.db.scalar(
        select(t.FareRule).where(t.FareRule.origin == body.origin, t.FareRule.destination == body.destination)
    )
    if rule is None:
        rule = t.FareRule(**body.model_dump())
        tx.db.add(rule)
    else:
        for k, v in body.model_dump().items():
            setattr(rule, k, v)
    tx.db.flush()
    tx.svc._log("fare_rule", rule.id, None, "saved", p.user, f"{body.origin} → {body.destination}")
    out = s.FareRuleOut.model_validate(rule, from_attributes=True)
    tx.done()
    return out


@router.delete("/fare-rules/{rule_id}", status_code=204)
def delete_fare_rule(rule_id: uuid.UUID, tx: TaxiDep, p: AdminWriter) -> Response:
    rule = tx.db.get(t.FareRule, rule_id)
    if rule is None:
        raise NotFound("Rule not found.")
    tx.svc._log("fare_rule", rule.id, "saved", "deleted", p.user, f"{rule.origin} → {rule.destination}")
    tx.db.delete(rule)
    tx.done()
    return Response(status_code=204)


@router.get("/pickup-points", response_model=list[s.PickupPointOut])
def all_pickup_points(tx: TaxiDep, _: Admin) -> list[s.PickupPointOut]:
    rows = tx.db.scalars(
        select(t.PickupPoint)
        .where(t.PickupPoint.is_active.is_(True))
        .order_by(t.PickupPoint.location_id, t.PickupPoint.name)
    )
    out = [s.PickupPointOut.of(x) for x in rows]
    tx.done()
    return out


@router.post("/pickup-points", response_model=s.PickupPointOut, status_code=201)
def add_pickup_point(body: s.PickupPointIn, tx: TaxiDep, p: AdminWriter) -> s.PickupPointOut:
    if body.location_id not in PLACES:
        raise ValidationFailed(
            "Unknown place.", details=[{"field": "location_id", "message": "Unknown place."}]
        )
    point = t.PickupPoint(location_id=body.location_id, name=body.name, note=body.note)
    tx.db.add(point)
    tx.db.flush()
    tx.svc._log("pickup_point", point.id, None, "active", p.user)
    out = s.PickupPointOut.of(point)
    tx.done()
    return out


@router.delete("/pickup-points/{point_id}", status_code=204)
def remove_pickup_point(point_id: uuid.UUID, tx: TaxiDep, p: AdminWriter) -> Response:
    point = tx.db.get(t.PickupPoint, point_id)
    if point is None:
        raise NotFound("Pickup point not found.")
    point.is_active = False  # trips that used it keep their history
    tx.svc._log("pickup_point", point.id, "active", "inactive", p.user)
    tx.done()
    return Response(status_code=204)


def _phone(tx, user_id) -> str | None:
    if user_id is None:
        return None
    u = tx.db.get(t.User, user_id)
    return (u.phone or u.email) if u else None


@router.get("/complaints", response_model=list[s.ComplaintOut])
def complaints(
    tx: TaxiDep, _: Admin, status: Annotated[str | None, Query(max_length=10)] = None
) -> list[s.ComplaintOut]:
    q = select(t.Complaint).order_by(t.Complaint.created_at.desc())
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
    complaint_id: uuid.UUID, body: s.ComplaintUpdateIn, tx: TaxiDep, p: AdminWriter
) -> s.ComplaintOut:
    c = tx.db.get(t.Complaint, complaint_id)
    if c is None:
        raise NotFound("Complaint not found.")
    tx.svc._set(c, "complaint", body.status, p.user, body.resolution)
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
    tx: TaxiDep, _: Admin, status: Annotated[str | None, Query(max_length=20)] = None
) -> list[s.PaymentOut]:
    q = select(t.Payment).order_by(t.Payment.created_at.desc())
    if status:
        q = q.where(t.Payment.status == status)
    out = [s.PaymentOut.model_validate(x, from_attributes=True) for x in tx.db.scalars(q.limit(300))]
    tx.done()
    return out


@router.post("/payments/{payment_id}/refund", response_model=s.PaymentOut)
def refund(payment_id: uuid.UUID, body: s.RefundIn, tx: TaxiDep, p: AdminWriter) -> s.PaymentOut:
    payment = tx.svc.refund(p.user, payment_id, body.amount, body.reason)
    out = s.PaymentOut.model_validate(payment, from_attributes=True)
    tx.done()
    return out


@router.get("/stats")
def stats(tx: TaxiDep, _: Admin) -> dict:
    out = tx.svc.stats()
    tx.done()
    return out


# --- journeys, people, history, analytics -----------------------------------------------------------
@router.get("/journeys", response_model=list[s.AdminTripOut])
def journeys(
    tx: TaxiDep,
    _: Admin,
    status: Annotated[str | None, Query(max_length=12)] = None,
    place: Annotated[str | None, Query(max_length=64, description="Origin or destination place id.")] = None,
) -> list[s.AdminTripOut]:
    out = []
    for trip in tx.svc.admin_trips(status, place):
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
def suspend_journey(trip_id: uuid.UUID, body: s.ReasonIn, tx: TaxiDep, p: AdminWriter) -> s.AdminTripOut:
    trip = tx.svc.suspend_listing(p.user, trip_id, body.reason or "")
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
        email=u.email,
        display_name=u.display_name,
        is_active=u.is_active,
        is_admin=u.is_admin,
        driver_status=driver.status if driver else None,
        bookings=int(bookings or 0),
        created_at=u.created_at,
    )


@router.get("/users", response_model=list[s.AdminUserOut])
def users(
    tx: TaxiDep, _: Admin, q: Annotated[str | None, Query(max_length=60)] = None
) -> list[s.AdminUserOut]:
    out = [_user_row(tx, u) for u in tx.svc.admin_users(q)]
    tx.done()
    return out


@router.post("/users/{user_id}/block", response_model=s.AdminUserOut)
def block_user(user_id: uuid.UUID, body: s.ReasonIn, tx: TaxiDep, p: AdminWriter) -> s.AdminUserOut:
    out = _user_row(tx, tx.svc.set_user_active(p.user, user_id, False, body.reason))
    tx.done()
    return out


@router.post("/users/{user_id}/unblock", response_model=s.AdminUserOut)
def unblock_user(user_id: uuid.UUID, tx: TaxiDep, p: AdminWriter) -> s.AdminUserOut:
    out = _user_row(tx, tx.svc.set_user_active(p.user, user_id, True, None))
    tx.done()
    return out


@router.get("/history", response_model=list[s.HistoryOut])
def history(
    tx: TaxiDep,
    _: Admin,
    subject_type: Annotated[str | None, Query(max_length=16)] = None,
    subject_id: Annotated[str | None, Query(max_length=40)] = None,
) -> list[s.HistoryOut]:
    """The audit trail: every status change, with who made it and why (pricing changes included)."""
    phones: dict = {}
    out = []
    for row in tx.svc.history(subject_type, subject_id):
        if row.actor_id and row.actor_id not in phones:
            actor = tx.db.get(t.User, row.actor_id)
            phones[row.actor_id] = actor.phone or actor.email if actor else None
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
def analytics(tx: TaxiDep, _: Admin, days: Annotated[int, Query(ge=1, le=90)] = 14) -> dict:
    out = tx.svc.analytics(days)
    tx.done()
    return out
