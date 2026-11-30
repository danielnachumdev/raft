"""Serve API: delivery matrix + push subscription endpoints."""

from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from raft.core.observe.ops.status.models import StatusSnapshot
from raft.services.serve.http.app import ServeAppFactory
from raft.services.serve.notifications.api import ServeNotificationsApi
from tests.unit.base import RaftTestCase, StackMakers
from tests.unit.core.observe.ops.status import fixtures as status_fx


class TestServePushApi(RaftTestCase):
    def _client(self) -> TestClient:
        stack = StackMakers.make_stack(self.tmp_path)
        (self.tmp_path / "host" / "settings.yaml").write_text(
            "edge: {http: 80, https: null}\n", encoding="utf-8"
        )
        status = MagicMock()
        status.collect.return_value = StatusSnapshot(
            host=status_fx.empty_host_status(), containers=()
        )
        api = ServeNotificationsApi(stack)
        return TestClient(
            ServeAppFactory(stack, status=status, notifications=api).create()
        )

    def test_delivery_get_and_patch(self) -> None:
        client = self._client()
        got = client.get("/api/notifications/delivery")
        assert got.status_code == 200
        body = got.json()
        assert "inbox" in body["channels"] and "push" in body["channels"]
        assert body["matrix"]["alert.firing"]["push"] is False
        patched = client.patch(
            "/api/notifications/delivery",
            json={"matrix": {"alert.firing": {"push": True}}},
        )
        assert patched.status_code == 200
        assert patched.json()["matrix"]["alert.firing"]["push"] is True

    def test_vapid_public_key(self) -> None:
        vapid = self._client().get("/api/notifications/push/vapid-public-key")
        assert vapid.status_code == 200
        assert vapid.json()["publicKey"]

    def test_subscription_round_trip(self) -> None:
        client = self._client()
        created = client.post(
            "/api/notifications/push/subscriptions",
            json={
                "endpoint": "https://push.example.invalid/xyz",
                "keys": {"p256dh": "pk", "auth": "ak"},
            },
        )
        assert created.status_code == 200
        sub_id = created.json()["id"]
        listed = client.get("/api/notifications/push/subscriptions")
        assert len(listed.json()["subscriptions"]) == 1
        deleted = client.delete(f"/api/notifications/push/subscriptions/{sub_id}")
        assert deleted.status_code == 200
        assert deleted.json()["ok"] is True

    def test_delivery_patch_rejects_bad_matrix(self) -> None:
        bad = self._client().patch(
            "/api/notifications/delivery", json={"matrix": []}
        )
        assert bad.status_code == 400

    def test_push_upsert_rejects_http(self) -> None:
        bad = self._client().post(
            "/api/notifications/push/subscriptions",
            json={
                "endpoint": "http://insecure.example.invalid/x",
                "keys": {"p256dh": "pk", "auth": "ak"},
            },
        )
        assert bad.status_code == 400

    def test_push_delete_missing_is_404(self) -> None:
        missing = self._client().delete(
            "/api/notifications/push/subscriptions/missing"
        )
        assert missing.status_code == 404
