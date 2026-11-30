"""VAPID key store + push subscription upsert/delete."""

import pytest

from raft.core.core.errors.cta import OperatorError
from raft.core.observe.notify.push.subscription_service import (
    PushSubscriptionService,
)
from raft.core.observe.notify.push.vapid_store import VapidKeyStore
from tests.unit.base import RaftTestCase


class TestVapidAndSubscriptions(RaftTestCase):
    def test_vapid_generates_local_file(self) -> None:
        keys = VapidKeyStore(self.tmp_path)
        public = keys.public_key()
        private = keys.private_key()
        assert public and private
        assert keys.public_key() == public

    def test_subscription_upsert_and_list(self) -> None:
        service = PushSubscriptionService(self.tmp_path)
        row = service.upsert(
            {
                "endpoint": "https://push.example.invalid/abc",
                "keys": {"p256dh": "pk", "auth": "ak"},
                "userAgent": "test-agent",
            }
        )
        listed = service.list_public()["subscriptions"]
        assert len(listed) == 1
        assert listed[0]["id"] == row["id"]
        assert listed[0]["endpoint"].startswith("https://")

    def test_subscription_rejects_http_endpoint(self) -> None:
        service = PushSubscriptionService(self.tmp_path)
        with pytest.raises(OperatorError, match="https://"):
            service.upsert(
                {
                    "endpoint": "http://insecure.example.invalid/x",
                    "keys": {"p256dh": "pk", "auth": "ak"},
                }
            )

    def test_delete_missing_raises(self) -> None:
        service = PushSubscriptionService(self.tmp_path)
        with pytest.raises(KeyError):
            service.delete("missing")
