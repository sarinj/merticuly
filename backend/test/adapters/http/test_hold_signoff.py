from base64 import b64encode

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.models import Event, Status, User
from test.support import order


pytestmark = pytest.mark.usefixtures("seeded")
DECISIONS = [
    ({"action": "RESUME"}, Status.IN_PROGRESS, Event.HOLD_RESUMED),
    ({"action": "REWORK", "target_step_sequence": 2, "rework_note": "Repeat fabrication", "consumptions": []},
     Status.QUEUED, Event.SENT_TO_REWORK),
]


def authenticated(username, password):
    client = APIClient()
    credentials = b64encode(f"{username}:{password}".encode()).decode()
    client.credentials(HTTP_AUTHORIZATION=f"Basic {credentials}")
    return client


@pytest.mark.parametrize(("decision", "target_status", "event"), DECISIONS)
def test_quality_reviewer_signs_hold_decision(decision, target_status, event):
    held = order(81)
    reviewer = User.objects.get(operator_code="OP-QA-01")
    production = User.objects.get(operator_code="OP-AM-12")
    client = authenticated(reviewer.account.username, settings.DEMO_QA_PASSWORD)
    hold_id = client.get(f"/api/v1/orders/{held.order_code}/").data["current_execution"]["hold_id"]
    response = client.post(
        f"/api/v1/orders/{held.order_code}/resolve-hold/", {**decision, "hold_id": hold_id},
        format="json", HTTP_X_OPERATOR_ID=str(production.pk),
    )
    assert response.status_code == 200, response.data
    held.refresh_from_db()
    assert held.status == target_status
    assert held.audit_events.get(event_type=event).operator_id == reviewer.pk


@pytest.mark.parametrize("decision", [row[0] for row in DECISIONS])
def test_reviewer_must_sign_the_specific_hold_they_inspected(decision):
    held = order(81)
    url = f"/api/v1/orders/{held.order_code}/"
    reviewer = authenticated("OP-QA-01", settings.DEMO_QA_PASSWORD)
    first = reviewer.get(url).data["current_execution"]
    assert first["hold_id"] == held.audit_events.get(event_type=Event.ORDER_HELD).pk

    missing = reviewer.post(url + "resolve-hold/", decision, format="json")
    assert missing.status_code == 400
    assert "hold_id" in missing.data["field_errors"]

    resumed = reviewer.post(url + "resolve-hold/", {"action": "RESUME", "hold_id": first["hold_id"]}, format="json")
    assert resumed.status_code == 200
    assert resumed.data["current_execution"]["hold_id"] is None
    repeated = APIClient().post(url + "hold/", {"hold_reason": "Review the new inspection result"}, format="json")
    assert repeated.status_code == 200
    second = repeated.data["current_execution"]
    assert first["id"] == second["id"] and first["hold_id"] != second["hold_id"]

    event_count = held.audit_events.count()
    stale = reviewer.post(url + "resolve-hold/", {
        **decision, "execution_id": first["id"], "hold_id": first["hold_id"],
    }, format="json")
    assert stale.status_code == 409 and stale.data["code"] == "invalid_state"
    assert reviewer.get(url).data["status"] == Status.ON_HOLD
    assert held.audit_events.count() == event_count
    accepted = reviewer.post(url + "resolve-hold/", {**decision, "hold_id": second["hold_id"]}, format="json")
    assert accepted.status_code == 200, accepted.data


@pytest.mark.parametrize("decision", [row[0] for row in DECISIONS])
def test_hold_requires_authenticated_reviewer(decision):
    held = order(81)
    decision = {**decision, "hold_id": held.audit_events.get(event_type=Event.ORDER_HELD).pk}
    reviewer = User.objects.get(operator_code="OP-QA-01")
    account = get_user_model().objects.create_user(username="line-operator", password="demo-floor")
    User.objects.filter(operator_code="OP-AM-08").update(account=account)
    url = f"/api/v1/orders/{held.order_code}/resolve-hold/"
    events = held.audit_events.count()
    for client, expected in [
        (APIClient(), 401),
        (authenticated(reviewer.account.username, "incorrect"), 401),
        (authenticated(account.username, "demo-floor"), 403),
    ]:
        response = client.post(url, decision, format="json", HTTP_X_OPERATOR_ID=str(reviewer.pk))
        assert response.status_code == expected, response.data
    reviewer.is_active = False
    reviewer.save(update_fields=["is_active"])
    response = authenticated(reviewer.account.username, settings.DEMO_QA_PASSWORD).post(url, decision, format="json")
    assert response.status_code == 403
    held.refresh_from_db()
    assert held.status == Status.ON_HOLD
    assert held.audit_events.count() == events


def test_protected_signatory_is_excluded_from_demo_operator_selection():
    reviewer = User.objects.get(operator_code="OP-QA-01")
    client = APIClient()
    directory = client.get("/api/v1/operators/").data
    assert reviewer.pk not in [operator["id"] for operator in directory["operators"]]
    response = client.post(
        "/api/v1/orders/ORD-2026-085/hold/", {"hold_reason": "Inspect geometry"},
        format="json", HTTP_X_OPERATOR_ID=str(reviewer.pk),
    )
    assert response.status_code == 400
