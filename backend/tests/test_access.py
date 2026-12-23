"""Staff roles, the regions each role may act in, and the administrative audit log.

The rule under test (master specification section 18): an operator for one district must not
thereby see the rest of the country, and the check must happen on the server.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.taxi.access import PLATFORM_WIDE, ROLE_PERMISSIONS, Permission, Role, Staff
from tests.conftest import ADMIN_PHONE, API, csrf_headers
from tests.test_taxi import (
    DENOV,
    SAMARKAND,
    SARIOSIYO,
    TASHKENT,
    TERMIZ,
    png,
    post,
    sign_in,
    trip_body,
)

SURXONDARYO = "region:Surxondaryo viloyati"
SARIOSIYO_ONLY = f"place:{SARIOSIYO}"


def grant(admin: TestClient, phone: str, role: str, scope: list[str], note: str | None = None):
    return post(admin, "/admin/staff", {"phone": phone, "role": role, "scope": scope, "note": note})


# --- the policy table itself --------------------------------------------------------------------
def test_only_the_super_admin_may_hand_out_roles():
    holders = [r for r in Role if Permission.STAFF_MANAGE in ROLE_PERMISSIONS[r]]
    assert holders == [Role.SUPER_ADMIN]


def test_no_role_may_do_more_than_the_platform_admin_except_granting_roles():
    for role in Role:
        if role is Role.SUPER_ADMIN:
            continue
        assert ROLE_PERMISSIONS[role] <= ROLE_PERMISSIONS[Role.PLATFORM_ADMIN]


def test_only_platform_wide_roles_are_unscoped():
    assert PLATFORM_WIDE == {Role.SUPER_ADMIN, Role.PLATFORM_ADMIN}
    for role in Role:
        scoped = Staff(role=role, scope=(SARIOSIYO_ONLY,))
        assert scoped.everywhere is False
        assert Staff(role=role).everywhere is True  # only reachable for the platform-wide roles


def test_a_district_scope_covers_its_own_place_and_not_its_neighbour():
    staff = Staff(role=Role.DISTRICT_OPERATOR, scope=(SARIOSIYO_ONLY,))
    assert staff.allows_place(SARIOSIYO) is True
    assert staff.allows_place(DENOV) is False
    assert staff.allows_route(SARIOSIYO, TASHKENT) is True  # one end is enough
    assert staff.allows_route(TASHKENT, SAMARKAND) is False


def test_a_whole_region_scope_covers_every_place_in_it():
    staff = Staff(role=Role.REGIONAL_ADMIN, scope=(SURXONDARYO,))
    assert staff.allows_place(SARIOSIYO) and staff.allows_place(DENOV)
    assert staff.allows_place(TASHKENT) is False
    # Every place, including the region's own city. This used to be False: the catalogue filed
    # Termez under an English spelling of the region nobody else used, so a grant over
    # "Surxondaryo viloyati" quietly stopped at the district boundary. One region, one name.
    assert staff.allows_place(TERMIZ) is True


# --- granting and revoking ------------------------------------------------------------------------
def test_an_ordinary_passenger_has_no_role_and_no_admin_access(taxi):
    app = taxi()
    passenger = sign_in(app, 60, "+998901000060")
    access = passenger.get(f"{API}/admin/me/access").json()
    assert access == {"role": None, "scope": [], "everywhere": False, "permissions": [], "regions": []}
    for path in ("/admin/stats", "/admin/drivers", "/admin/staff", "/admin/audit", "/admin/users"):
        assert passenger.get(f"{API}{path}").status_code == 403


def test_the_configured_phone_is_a_super_admin_without_a_grant(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    access = admin.get(f"{API}/admin/me/access").json()
    assert access["role"] == "super_admin"
    assert access["everywhere"] is True
    assert "staff.manage" in access["permissions"]


def test_a_role_can_be_granted_then_revoked(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    officer_phone = "+998901000061"
    sign_in(app, 61, officer_phone)  # the person must exist before a role can be given

    r = grant(admin, officer_phone, "verification_officer", [SURXONDARYO], "Sariosiyo pilot")
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["role"] == "verification_officer"
    assert body["scope"] == [SURXONDARYO]
    assert "drivers.review" in body["permissions"] and "payments.refund" not in body["permissions"]

    officer = sign_in(app, 61, officer_phone)
    assert officer.get(f"{API}/admin/drivers").status_code == 200
    assert officer.get(f"{API}/admin/payments").status_code == 403

    assert admin.delete(f"{API}/admin/staff/{body['id']}", headers=csrf_headers(admin)).status_code == 204
    assert sign_in(app, 61, officer_phone).get(f"{API}/admin/drivers").status_code == 403


def test_a_grant_replaces_the_previous_one(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    phone = "+998901000062"
    sign_in(app, 62, phone)
    grant(admin, phone, "support_agent", [SARIOSIYO_ONLY])
    grant(admin, phone, "district_operator", [SARIOSIYO_ONLY])
    live = admin.get(f"{API}/admin/staff").json()
    mine = [x for x in live if x["phone"] == phone]
    assert len(mine) == 1 and mine[0]["role"] == "district_operator"


def test_a_scoped_role_must_name_at_least_one_place_and_a_platform_role_none(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    phone = "+998901000063"
    sign_in(app, 63, phone)
    assert grant(admin, phone, "regional_admin", []).status_code == 422
    assert grant(admin, phone, "platform_admin", [SARIOSIYO_ONLY]).status_code == 422
    assert grant(admin, phone, "platform_admin", []).status_code == 201


def test_an_unknown_place_or_role_is_refused(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    phone = "+998901000064"
    sign_in(app, 64, phone)
    assert grant(admin, phone, "district_operator", ["place:nowhere"]).status_code == 422
    assert grant(admin, phone, "district_operator", ["region:Nowhere"]).status_code == 422
    assert grant(admin, phone, "district_operator", [SARIOSIYO]).status_code == 422  # no prefix
    assert grant(admin, phone, "emperor", [SARIOSIYO_ONLY]).status_code == 422


def test_a_role_cannot_be_given_to_somebody_who_never_signed_in(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    assert grant(admin, "+998909999999", "support_agent", [SARIOSIYO_ONLY]).status_code == 404


def test_nobody_can_remove_their_own_role(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    phone = "+998901000065"
    sign_in(app, 65, phone)
    grant_id = grant(admin, phone, "super_admin", []).json()["id"]
    theirs = sign_in(app, 65, phone)
    r = theirs.delete(f"{API}/admin/staff/{grant_id}", headers=csrf_headers(theirs))
    assert r.status_code == 422


def test_a_regional_admin_cannot_hand_out_roles(taxi):
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)
    phone = "+998901000066"
    sign_in(app, 66, phone)
    grant(admin, phone, "regional_admin", [SURXONDARYO])
    regional = sign_in(app, 66, phone)
    assert regional.get(f"{API}/admin/staff").status_code == 403
    assert grant(regional, phone, "super_admin", []).status_code == 403


# --- what a scoped administrator actually sees ----------------------------------------------------
def driver_in(app, admin: TestClient, tg_id: int, phone: str, region: str, seats: int = 4):
    """An approved driver who said from the start which region they serve.

    The region goes in the first application on purpose: changing a profile later puts the car
    back in the review queue, which would stop the driver publishing anything.
    """
    d = sign_in(app, tg_id, phone)
    r = post(
        d,
        "/driver/profile",
        {
            "full_name": "Vali Aliyev",
            "service_region": region,
            "vehicle": {
                "make_model": "Chevrolet Cobalt",
                "color": "oq",
                "plate": f"75 A {tg_id} BC",
                "seats": seats,
            },
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["service_region"] == region
    for kind in ("driving_licence", "vehicle_registration", "driver_photo"):
        up = d.post(
            f"{API}/driver/documents?kind={kind}",
            content=png(),
            headers={**csrf_headers(d), "Content-Type": "image/png"},
        )
        assert up.status_code == 201, up.text
    assert post(d, "/driver/submit").json()["status"] == "submitted"
    entry = next(x for x in admin.get(f"{API}/admin/drivers").json() if x["phone"] == phone)
    assert post(admin, f"/admin/drivers/{entry['id']}/review", {"decision": "approve"}).status_code == 200
    return d


@pytest.fixture
def two_corridors(taxi):
    """One journey from Sariosiyo and one from Denov, each with a passenger booking on it."""
    app = taxi()
    admin = sign_in(app, 1, ADMIN_PHONE)

    near = driver_in(app, admin, 701, "+998901000701", "Surxondaryo viloyati")
    far = driver_in(app, admin, 702, "+998901000702", "Samarqand viloyati")

    near_trip = post(near, "/trips", trip_body(origin_id=SARIOSIYO, destination_id=TASHKENT))
    far_trip = post(far, "/trips", trip_body(origin_id=DENOV, destination_id=TASHKENT))
    assert near_trip.status_code == 201, near_trip.text
    assert far_trip.status_code == 201, far_trip.text
    near_id, far_id = near_trip.json()["id"], far_trip.json()["id"]
    assert near_trip.json()["status"] == "published"  # POST /trips publishes straight away

    rider = sign_in(app, 703, "+998901000703")
    assert post(rider, f"/trips/{near_id}/bookings", {"seats": 1}).status_code == 201
    assert post(rider, f"/trips/{far_id}/bookings", {"seats": 1}).status_code == 201

    return app, admin, {"near": near_id, "far": far_id}


def operator_for(app, admin: TestClient, tg_id: int, phone: str, role: str, scope: list[str]) -> TestClient:
    sign_in(app, tg_id, phone)
    r = grant(admin, phone, role, scope)
    assert r.status_code == 201, r.text
    return sign_in(app, tg_id, phone)


def test_a_district_operator_sees_only_journeys_touching_their_district(two_corridors):
    app, admin, trips = two_corridors
    operator = operator_for(app, admin, 710, "+998901000710", "district_operator", [SARIOSIYO_ONLY])

    seen = {j["id"] for j in operator.get(f"{API}/admin/journeys").json()}
    assert trips["near"] in seen
    assert trips["far"] not in seen
    # The platform-wide admin still sees both.
    assert {j["id"] for j in admin.get(f"{API}/admin/journeys").json()} >= set(trips.values())


def test_a_district_operator_sees_only_bookings_on_their_own_journeys(two_corridors):
    app, admin, trips = two_corridors
    operator = operator_for(app, admin, 711, "+998901000711", "district_operator", [SARIOSIYO_ONLY])
    assert len(admin.get(f"{API}/admin/bookings").json()) == 2
    assert len(operator.get(f"{API}/admin/bookings").json()) == 1


def test_a_scoped_operator_cannot_reach_an_out_of_scope_journey_by_its_id(two_corridors):
    app, admin, trips = two_corridors
    operator = operator_for(app, admin, 712, "+998901000712", "regional_admin", [SARIOSIYO_ONLY])
    assert post(operator, f"/admin/journeys/{trips['far']}/suspend", {"reason": "test"}).status_code == 404
    assert post(operator, f"/admin/journeys/{trips['near']}/suspend", {"reason": "test"}).status_code == 200


def test_a_scoped_operators_counts_cover_only_their_own_area(two_corridors):
    app, admin, trips = two_corridors
    operator = operator_for(app, admin, 713, "+998901000713", "district_operator", [SARIOSIYO_ONLY])
    everything = admin.get(f"{API}/admin/stats").json()
    mine = operator.get(f"{API}/admin/stats").json()
    assert sum(everything["bookings"].values()) == 2
    assert sum(mine["bookings"].values()) == 1
    assert everything["trips_published"] == 2 and mine["trips_published"] == 1

    # Registration totals are platform-wide facts and are withheld from scoped staff.
    assert admin.get(f"{API}/admin/analytics").json()["passengers_registered"] is not None
    scoped = operator.get(f"{API}/admin/analytics").json()
    assert scoped["passengers_registered"] is None
    assert scoped["bookings_total"] == 1
    assert scoped["scope"] == [SARIOSIYO_ONLY]


def test_a_verification_officer_cannot_open_documents_from_another_region(two_corridors):
    app, admin, _ = two_corridors
    officer = operator_for(
        app, admin, 714, "+998901000714", "verification_officer", ["region:Surxondaryo viloyati"]
    )
    queue = admin.get(f"{API}/admin/drivers?status=approved").json()
    near = next(x for x in queue if x["phone"] == "+998901000701")
    far = next(x for x in queue if x["phone"] == "+998901000702")

    assert officer.get(f"{API}/admin/documents/{near['documents'][0]['id']}").status_code == 200
    assert officer.get(f"{API}/admin/documents/{far['documents'][0]['id']}").status_code == 404
    assert officer.get(f"{API}/admin/drivers/{far['id']}").status_code == 404
    assert officer.get(f"{API}/admin/drivers/{near['id']}").status_code == 200


def test_a_support_agent_may_never_open_a_driver_document(two_corridors):
    app, admin, _ = two_corridors
    agent = operator_for(app, admin, 715, "+998901000715", "support_agent", [SARIOSIYO_ONLY])
    queue = admin.get(f"{API}/admin/drivers?status=approved").json()
    near = next(x for x in queue if x["phone"] == "+998901000701")
    assert agent.get(f"{API}/admin/documents/{near['documents'][0]['id']}").status_code == 403
    assert agent.get(f"{API}/admin/bookings").status_code == 200  # but may handle bookings


def test_a_district_operator_may_not_approve_drivers_or_touch_money(two_corridors):
    app, admin, _ = two_corridors
    operator = operator_for(app, admin, 716, "+998901000716", "district_operator", [SARIOSIYO_ONLY])
    queue = admin.get(f"{API}/admin/drivers?status=approved").json()
    near = next(x for x in queue if x["phone"] == "+998901000701")
    assert post(operator, f"/admin/drivers/{near['id']}/review", {"decision": "suspend"}).status_code == 403
    assert operator.get(f"{API}/admin/payments").status_code == 403
    assert operator.get(f"{API}/admin/fare-rules").status_code == 403


def test_pickup_points_are_limited_to_the_scope(two_corridors):
    app, admin, _ = two_corridors
    operator = operator_for(app, admin, 717, "+998901000717", "district_operator", [SARIOSIYO_ONLY])
    assert post(admin, "/admin/pickup-points", {"location_id": SARIOSIYO, "name": "Bozor"}).status_code == 201
    assert post(admin, "/admin/pickup-points", {"location_id": DENOV, "name": "Vokzal"}).status_code == 201

    names = {p["name"] for p in operator.get(f"{API}/admin/pickup-points").json()}
    assert names == {"Bozor"}
    outside = post(operator, "/admin/pickup-points", {"location_id": DENOV, "name": "Yangi"})
    assert outside.status_code == 403
    inside = post(operator, "/admin/pickup-points", {"location_id": SARIOSIYO, "name": "Yangi"})
    assert inside.status_code == 201


def test_a_regional_admin_cannot_price_a_corridor_outside_their_area(two_corridors):
    app, admin, _ = two_corridors
    regional = operator_for(app, admin, 718, "+998901000718", "regional_admin", [SARIOSIYO_ONLY])
    rule = {
        "origin": SARIOSIYO,
        "destination": TASHKENT,
        "seat_min": 40_000,
        "seat_max": 90_000,
        "car_min": 200_000,
        "car_max": 400_000,
        "commission_percent": 0,
    }
    assert post(regional, "/admin/fare-rules", rule).status_code == 200
    assert post(regional, "/admin/fare-rules", {**rule, "origin": DENOV}).status_code == 403


# --- the audit log --------------------------------------------------------------------------------
def test_approving_a_driver_is_recorded_with_the_old_and_new_status(two_corridors):
    app, admin, _ = two_corridors
    entries = admin.get(f"{API}/admin/audit?entity_type=driver").json()
    approvals = [e for e in entries if e["action"] == "driver.approve"]
    assert len(approvals) == 2
    first = approvals[0]
    assert first["old_value"] == {"status": "submitted"}
    assert first["new_value"] == {"status": "approved"}
    assert first["actor_phone"] == ADMIN_PHONE
    assert first["actor_role"] == "super_admin"


def test_every_document_view_is_recorded_against_the_viewer(two_corridors):
    app, admin, _ = two_corridors
    officer = operator_for(
        app, admin, 720, "+998901000720", "verification_officer", ["region:Surxondaryo viloyati"]
    )
    queue = admin.get(f"{API}/admin/drivers?status=approved").json()
    near = next(x for x in queue if x["phone"] == "+998901000701")
    doc_id = near["documents"][0]["id"]
    assert officer.get(f"{API}/admin/documents/{doc_id}").status_code == 200

    mine = officer.get(f"{API}/admin/audit?entity_type=document").json()
    assert [e["action"] for e in mine] == ["document.view"]
    assert mine[0]["actor_phone"] == "+998901000720"
    assert mine[0]["actor_role"] == "verification_officer"
    assert mine[0]["entity_id"] == doc_id


def test_a_scoped_member_sees_only_their_own_entries_and_the_owner_sees_all(two_corridors):
    app, admin, trips = two_corridors
    regional = operator_for(app, admin, 721, "+998901000721", "regional_admin", [SARIOSIYO_ONLY])
    assert (
        post(regional, f"/admin/journeys/{trips['near']}/suspend", {"reason": "bad plate"}).status_code == 200
    )

    theirs = regional.get(f"{API}/admin/audit").json()
    assert {e["actor_phone"] for e in theirs} == {"+998901000721"}
    assert [e["action"] for e in theirs] == ["journey.suspend"]
    assert theirs[0]["reason"] == "bad plate"

    everything = admin.get(f"{API}/admin/audit").json()
    actors = {e["actor_phone"] for e in everything}
    assert actors == {ADMIN_PHONE, "+998901000721"}


def test_blocking_a_person_and_granting_a_role_are_both_recorded(two_corridors):
    app, admin, _ = two_corridors
    phone = "+998901000722"
    sign_in(app, 722, phone)
    grant(admin, phone, "support_agent", [SARIOSIYO_ONLY])
    target = next(u for u in admin.get(f"{API}/admin/users").json() if u["phone"] == "+998901000703")
    assert post(admin, f"/admin/users/{target['id']}/block", {"reason": "spam"}).status_code == 200

    actions = {e["action"]: e for e in admin.get(f"{API}/admin/audit").json()}
    assert actions["staff.grant"]["new_value"] == {"role": "support_agent", "scope": [SARIOSIYO_ONLY]}
    assert actions["user.block"]["old_value"] == {"is_active": True}
    assert actions["user.block"]["new_value"] == {"is_active": False}
    assert actions["user.block"]["reason"] == "spam"


def test_the_audit_log_keeps_what_a_fare_rule_looked_like_before_the_change(two_corridors):
    app, admin, _ = two_corridors
    rule = {
        "origin": SARIOSIYO,
        "destination": TASHKENT,
        "seat_min": 40_000,
        "seat_max": 90_000,
        "car_min": 200_000,
        "car_max": 400_000,
        "commission_percent": 0,
    }
    assert post(admin, "/admin/fare-rules", rule).status_code == 200
    assert post(admin, "/admin/fare-rules", {**rule, "seat_max": 120_000}).status_code == 200

    saves = [e for e in admin.get(f"{API}/admin/audit?entity_type=fare_rule").json()]
    assert len(saves) == 2
    newest, first = saves[0], saves[1]
    assert first["old_value"] is None  # it did not exist before
    assert newest["old_value"]["seat_max"] == 90_000
    assert newest["new_value"]["seat_max"] == 120_000


def test_an_unauthenticated_request_reaches_nothing(two_corridors):
    app, _, trips = two_corridors
    anon = TestClient(app)
    for path in ("/admin/audit", "/admin/staff", "/admin/drivers", "/admin/stats", "/admin/me/access"):
        assert anon.get(f"{API}{path}").status_code == 401, path
