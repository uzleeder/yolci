"""/api/v1/stays -- the guesthouses of the pilot's districts, and a guest's request for a room.

Every path here is additive: with no property entered, the list is empty, the app hides the
section, and the taxi side neither knows nor cares (specification, rule 14).
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session as DbSession

from app.api.deps import Principal, get_db, require_csrf, require_principal
from app.core.errors import NotFound
from app.stays import schemas as s
from app.stays.service import StayService

router = APIRouter(prefix="/api/v1/stays", tags=["stays"])


@dataclass(slots=True)
class Stays:
    svc: StayService
    db: DbSession

    def done(self) -> None:
        self.db.commit()


def get_stays(request: Request, db: Annotated[DbSession, Depends(get_db)]) -> Stays:
    svc = StayService(db, request.app.state.settings, request.app.state.clock.now())
    svc.expire()
    return Stays(svc, db)


StayDep = Annotated[Stays, Depends(get_stays)]
User = Annotated[Principal, Depends(require_principal)]
Writer = Annotated[Principal, Depends(require_csrf)]

DateQ = Annotated[date | None, Query()]


@router.get("/properties", response_model=list[s.PropertyOut])
def properties(
    st: StayDep,
    from_date: DateQ = None,
    to_date: DateQ = None,
    guests: Annotated[int, Query(ge=1, le=20)] = 1,
) -> list[s.PropertyOut]:
    """Houses in the regions the pilot serves. Open to anyone: this is a shop window."""
    if from_date and to_date:
        st.svc.check_dates(from_date, to_date)
    found = st.svc.properties(frm=from_date, to=to_date, guests=guests)
    out = [s.PropertyOut.of(prop, price) for prop, price in found]
    st.done()
    return out


@router.get("/properties/{property_id}", response_model=s.PropertyDetailOut)
def property_detail(
    property_id: uuid.UUID,
    st: StayDep,
    from_date: DateQ = None,
    to_date: DateQ = None,
    guests: Annotated[int, Query(ge=1, le=20)] = 1,
) -> s.PropertyDetailOut:
    prop = st.svc.property(property_id)
    if from_date and to_date:
        st.svc.check_dates(from_date, to_date)
    rooms = [
        s.RoomOut.of(room, st.svc.free(room, from_date, to_date) if from_date and to_date else None)
        for room in st.svc.rooms(prop)
    ]
    base = s.PropertyOut.of(prop, st.svc.cheapest(prop, from_date, to_date, guests))
    out = s.PropertyDetailOut(**base.model_dump(), rooms=rooms)
    st.done()
    return out


@router.get("/photos/{photo_id}")
def photo(photo_id: uuid.UUID, st: StayDep) -> Response:
    """A photograph of a house, as its host uploaded it."""
    from app.db import stay_models as t

    shot = st.db.get(t.PropertyPhoto, photo_id)
    if shot is None:
        raise NotFound("Photo not found.")
    return Response(
        content=shot.data,
        media_type=shot.content_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.post("", response_model=s.StayOut, status_code=201)
def ask(body: s.StayIn, st: StayDep, p: Writer) -> s.StayOut:
    """Ask a house for a room. This books nothing: the house answers.

    No money moves here and none is promised. ``pay_method`` records how the guest means to pay
    the house on arrival, and a named card is a note, not a charge.
    """
    stay = st.svc.request(
        p.user,
        room_id=body.room_id,
        frm=body.from_date,
        to=body.to_date,
        guests=body.guests,
        pay_method=body.pay_method,
        card_id=body.card_id,
        note=body.note,
    )
    out = s.StayOut.of(stay, st.svc.free_cancel_until(stay))
    st.done()
    return out


@router.get("/mine", response_model=list[s.StayOut])
def mine(st: StayDep, p: User) -> list[s.StayOut]:
    out = [s.StayOut.of(stay, st.svc.free_cancel_until(stay)) for stay in st.svc.mine(p.user)]
    st.done()
    return out


@router.post("/{stay_id}/cancel", response_model=s.StayOut)
def cancel(stay_id: uuid.UUID, st: StayDep, p: Writer) -> s.StayOut:
    stay = st.svc.cancel(p.user, stay_id)
    out = s.StayOut.of(stay, st.svc.free_cancel_until(stay))
    st.done()
    return out


# ---- the house's own side ----------------------------------------------------------------


@router.get("/host/requests", response_model=list[s.StayOut])
def host_requests(st: StayDep, p: User) -> list[s.StayOut]:
    """What guests have asked of the houses this account runs."""
    out = [s.StayOut.of(stay, st.svc.free_cancel_until(stay)) for stay in st.svc.for_host(p.user)]
    st.done()
    return out


@router.post("/host/requests/{stay_id}/confirm", response_model=s.StayOut)
def host_confirm(stay_id: uuid.UUID, st: StayDep, p: Writer) -> s.StayOut:
    stay = st.svc.answer(p.user, stay_id, confirm=True)
    out = s.StayOut.of(stay, st.svc.free_cancel_until(stay))
    st.done()
    return out


@router.post("/host/requests/{stay_id}/decline", response_model=s.StayOut)
def host_decline(stay_id: uuid.UUID, st: StayDep, p: Writer) -> s.StayOut:
    stay = st.svc.answer(p.user, stay_id, confirm=False)
    out = s.StayOut.of(stay, st.svc.free_cancel_until(stay))
    st.done()
    return out
