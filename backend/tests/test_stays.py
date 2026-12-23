"""Places to stay: what is free, who may answer, and what Yölçi refuses to promise.

The arithmetic worth guarding is availability -- two guests must never be told yes for the same
bed, and a guest arriving the morning another leaves must not be turned away. The rest guards the
product rule: a request is not a booking until the house says so, and nothing here charges
anybody.
"""

from __future__ import annotations

import uuid
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app.db import stay_models as t
from tests.conftest import API, NOW, csrf_headers
from tests.test_taxi import SARIOSIYO, sign_in

STAYS = "/api/v1/stays"  # conftest.API is the taxi prefix; this product has its own
SURXONDARYO = "Surxondaryo viloyati"
DAY = (NOW + timedelta(days=10)).date()
BACK = DAY + timedelta(days=2)


def post(c: TestClient, path: str, body: dict | None = None):
    return c.post(f"{STAYS}{path}", json=body if body is not None else {}, headers=csrf_headers(c))


def house(
    app,
    *,
    name: str = "Sangardak mehmon uyi",
    host_id=None,
    rooms: tuple[tuple[str, int, int, int], ...] = (("Standart", 450_000, 2, 2),),
    region: str = SURXONDARYO,
    free_cancel_days: int | None = None,
    active: bool = True,
) -> dict:
    """Enter a property the way an operator would, and give back its ids."""
    with app.state.session_factory() as db:
        prop = t.Property(
            region=region,
            location_id=SARIOSIYO,
            area="Sangardak",
            name=name,
            phone="+998901234567",
            amenities=["wifi", "parking"],
            host_id=host_id,
            free_cancel_days=free_cancel_days,
            is_active=active,
        )
        db.add(prop)
        db.flush()
        ids = {}
        for room_name, price, capacity, count in rooms:
            room = t.Room(
                property_id=prop.id, name=room_name, price=price, capacity=capacity, count=count
            )
            db.add(room)
            db.flush()
            ids[room_name] = str(room.id)
        db.commit()
        return {"property": str(prop.id), "rooms": ids}


def ask(c: TestClient, room_id: str, frm=DAY, to=BACK, guests: int = 2, **extra):
    body = {
        "room_id": room_id,
        "from_date": frm.isoformat(),
        "to_date": to.isoformat(),
        "guests": guests,
        **extra,
    }
    return post(c, "", body)


@pytest.fixture
def app(taxi):
    return taxi()


def test_a_house_shows_its_cheapest_free_room_and_no_rating(app):
    ids = house(app, rooms=(("Standart", 450_000, 2, 1), ("Deluks", 600_000, 3, 1)))
    c = TestClient(app)
    listed = c.get(f"{STAYS}/properties", params={"from_date": DAY, "to_date": BACK, "guests": 2}).json()
    assert len(listed) == 1
    only = listed[0]
    assert only["id"] == ids["property"]
    assert only["from_price"] == 450_000  # the cheapest room that takes two, not an average
    # Nothing in the payload invents a reputation: there is no rating until people have stayed.
    assert "rating" not in only and "reviews" not in only
    assert only["amenities"] == ["wifi", "parking"]


def test_asking_is_not_booking(app):
    ids = house(app)
    c = sign_in(app, 800, "+998901000800")
    r = ask(c, ids["rooms"]["Standart"])
    assert r.status_code == 201, r.text
    stay = r.json()
    assert stay["status"] == "requested"  # not "confirmed": the house has not been asked yet
    assert stay["nights"] == 2
    assert stay["total"] == 900_000 == stay["price"] * 2
    assert stay["free_cancel_until"] is None  # this house set no policy, so nothing is promised


def test_the_last_room_goes_once(app):
    ids = house(app, rooms=(("Standart", 450_000, 2, 1),))
    room = ids["rooms"]["Standart"]
    first = sign_in(app, 801, "+998901000801")
    second = sign_in(app, 802, "+998901000802")
    assert ask(first, room).status_code == 201
    clash = ask(second, room)
    assert clash.status_code == 409, clash.text
    # And the house disappears from a search for those nights rather than showing a price.
    listed = TestClient(app).get(f"{STAYS}/properties", params={"from_date": DAY, "to_date": BACK}).json()
    assert listed == []


def test_one_guest_may_arrive_the_morning_another_leaves(app):
    ids = house(app, rooms=(("Standart", 450_000, 2, 1),))
    room = ids["rooms"]["Standart"]
    leaving = sign_in(app, 803, "+998901000803")
    arriving = sign_in(app, 804, "+998901000804")
    assert ask(leaving, room, frm=DAY, to=DAY + timedelta(days=1)).status_code == 201
    # The nights do not overlap, so this is the same room free again, not a double booking.
    assert ask(arriving, room, frm=DAY + timedelta(days=1), to=BACK).status_code == 201


def test_a_room_is_not_asked_for_more_people_than_it_holds(app):
    ids = house(app, rooms=(("Standart", 450_000, 2, 3),))
    c = sign_in(app, 805, "+998901000805")
    assert ask(c, ids["rooms"]["Standart"], guests=4).status_code == 422


def test_dates_in_the_past_and_back_to_front_are_refused(app):
    ids = house(app)
    room = ids["rooms"]["Standart"]
    c = sign_in(app, 806, "+998901000806")
    yesterday = (NOW - timedelta(days=1)).date()
    assert ask(c, room, frm=yesterday, to=DAY).status_code == 422
    assert ask(c, room, frm=BACK, to=DAY).status_code == 422
    assert ask(c, room, frm=DAY, to=DAY).status_code == 422  # nought nights is not a stay


def test_only_the_house_answers_and_only_once(app):
    owner = sign_in(app, 807, "+998901000807")
    owner_id = uuid.UUID(owner.get("/api/v1/me").json()["user"]["id"])
    ids = house(app, host_id=owner_id)
    guest = sign_in(app, 808, "+998901000808")
    stay = ask(guest, ids["rooms"]["Standart"]).json()

    # A guest cannot confirm their own request, however much they would like to.
    assert post(guest, f"/host/requests/{stay['id']}/confirm").status_code == 403
    assert post(owner, f"/host/requests/{stay['id']}/confirm").status_code == 200
    assert post(owner, f"/host/requests/{stay['id']}/decline").status_code == 409  # already answered
    assert guest.get(f"{STAYS}/mine").json()[0]["status"] == "confirmed"


def test_an_unanswered_request_gives_the_room_back(app, clock):
    ids = house(app, rooms=(("Standart", 450_000, 2, 1),))
    room = ids["rooms"]["Standart"]
    forgotten = sign_in(app, 809, "+998901000809")
    assert ask(forgotten, room).status_code == 201

    clock.at = NOW + timedelta(hours=t.HOLD_HOURS + 1)
    later = sign_in(app, 810, "+998901000810")
    assert ask(later, room).status_code == 201  # the hold lapsed, so the room is free again
    assert forgotten.get(f"{STAYS}/mine").json()[0]["status"] == "expired"


def test_a_house_outside_the_served_region_is_not_offered(app):
    ids = house(app, region="Toshkent viloyati", name="Chimyon")
    c = sign_in(app, 811, "+998901000811")
    assert TestClient(app).get(f"{STAYS}/properties").json() == []
    assert c.get(f"{STAYS}/properties/{ids['property']}").status_code == 404
    # Nor can it be booked by knowing its room id.
    assert ask(c, ids["rooms"]["Standart"]).status_code == 404


def test_a_guest_may_call_their_own_request_off_and_nobody_elses(app):
    ids = house(app, free_cancel_days=3)
    mine = sign_in(app, 812, "+998901000812")
    theirs = sign_in(app, 813, "+998901000813")
    stay = ask(mine, ids["rooms"]["Standart"]).json()
    assert stay["free_cancel_until"] == (DAY - timedelta(days=3)).isoformat()
    assert post(theirs, f"/{stay['id']}/cancel").status_code == 404
    assert post(mine, f"/{stay['id']}/cancel").status_code == 200
    assert mine.get(f"{STAYS}/mine").json()[0]["status"] == "cancelled"


def test_a_named_card_is_recorded_and_charged_nothing(app):
    ids = house(app)
    c = sign_in(app, 814, "+998901000814")
    card = c.post(
        f"{API}/cards",
        json={"brand": "uzcard", "last4": "4821", "expires_month": 12, "expires_year": 2030},
        headers=csrf_headers(c),
    ).json()
    stay = ask(c, ids["rooms"]["Standart"], pay_method="card", card_id=card["id"]).json()
    assert stay["pay_method"] == "card"
    assert stay["card_last4"] == "4821"
    # Naming a card changes nothing about the money: the request is still only a request.
    assert stay["status"] == "requested"
    with app.state.session_factory() as db:
        from app.db import taxi_models as tx

        assert db.query(tx.Payment).count() == 0  # and no payment row was created anywhere


# --- the host's own desk -------------------------------------------------------------------------
def test_the_host_sees_their_houses_their_rooms_and_what_is_free_tonight(app):
    owner = sign_in(app, 830, "+998901000830")
    owner_id = uuid.UUID(owner.get("/api/v1/me").json()["user"]["id"])
    house(app, host_id=owner_id, rooms=(("Standart", 450_000, 2, 2), ("Oilaviy", 700_000, 4, 1)))
    # A second house, switched off: still the host's, so still theirs to see.
    house(app, name="Chinor", host_id=owner_id, active=False)

    rows = owner.get(f"{STAYS}/host/properties").json()
    assert [r["name"] for r in rows] == ["Chinor", "Sangardak mehmon uyi"]
    off = next(r for r in rows if r["name"] == "Chinor")
    assert off["is_active"] is False

    on = next(r for r in rows if r["name"] == "Sangardak mehmon uyi")
    assert {r["name"]: (r["count"], r["free_tonight"]) for r in on["rooms"]} == {
        "Standart": (2, 2),
        "Oilaviy": (1, 1),
    }


def test_another_host_sees_none_of_it(app):
    owner = sign_in(app, 831, "+998901000831")
    owner_id = uuid.UUID(owner.get("/api/v1/me").json()["user"]["id"])
    house(app, host_id=owner_id)
    stranger = sign_in(app, 832, "+998901000832")
    assert stranger.get(f"{STAYS}/host/properties").json() == []
    assert stranger.get(f"{STAYS}/host/requests").json() == []
    assert stranger.get(f"{STAYS}/host/summary").json()["properties"] == 0


def test_the_host_is_given_the_guests_name_and_number_and_the_guest_is_not(app):
    """The house cannot receive somebody it cannot call; nobody else is told who asked."""
    owner = sign_in(app, 833, "+998901000833")
    owner_id = uuid.UUID(owner.get("/api/v1/me").json()["user"]["id"])
    ids = house(app, host_id=owner_id)
    guest = sign_in(app, 834, "+998901000834")
    guest.patch("/api/v1/me", json={"display_name": "Dilnoza A."}, headers=csrf_headers(guest))
    ask(guest, ids["rooms"]["Standart"])

    row = owner.get(f"{STAYS}/host/requests").json()[0]
    assert row["guest_phone"] == "+998901000834" and row["guest_name"] == "Dilnoza A."
    # The guest's own copy of the same stay carries no such field.
    assert "guest_phone" not in guest.get(f"{STAYS}/mine").json()[0]


def test_the_summary_counts_and_never_estimates(app):
    owner = sign_in(app, 835, "+998901000835")
    owner_id = uuid.UUID(owner.get("/api/v1/me").json()["user"]["id"])
    ids = house(app, host_id=owner_id, rooms=(("Standart", 450_000, 2, 3),))
    room = ids["rooms"]["Standart"]

    first = sign_in(app, 836, "+998901000836")
    second = sign_in(app, 837, "+998901000837")
    a = ask(first, room).json()
    ask(second, room)

    n = owner.get(f"{STAYS}/host/summary").json()
    assert n["properties"] == 1 and n["rooms"] == 3
    assert n["awaiting"] == 2 and n["requests"] == 2
    # Nothing is confirmed, so nothing is owed. An unanswered request is not money.
    assert n["confirmed_value"] == 0

    post(owner, f"/host/requests/{a['id']}/confirm")
    n = owner.get(f"{STAYS}/host/summary").json()
    assert n["awaiting"] == 1
    assert n["confirmed_value"] == 450_000 * 2  # two nights at the room's price

    # One line per day in the window, quiet days included.
    assert len(n["daily"]) == 14 and sum(d["count"] for d in n["daily"]) == 2


def test_tonight_is_counted_from_the_rooms_actually_let(app):
    owner = sign_in(app, 838, "+998901000838")
    owner_id = uuid.UUID(owner.get("/api/v1/me").json()["user"]["id"])
    ids = house(app, host_id=owner_id, rooms=(("Standart", 450_000, 2, 4),))
    today = NOW.date()

    n = owner.get(f"{STAYS}/host/summary").json()
    assert (n["rooms_let_tonight"], n["rooms_tonight"]) == (0, 4)

    guest = sign_in(app, 839, "+998901000839")
    stay = ask(guest, ids["rooms"]["Standart"], frm=today, to=today + timedelta(days=1)).json()
    post(owner, f"/host/requests/{stay['id']}/confirm")

    n = owner.get(f"{STAYS}/host/summary").json()
    assert (n["rooms_let_tonight"], n["rooms_tonight"]) == (1, 4)
    assert n["arrivals_today"] == 1
