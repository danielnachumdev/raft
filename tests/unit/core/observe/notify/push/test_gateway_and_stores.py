"""Gateway status mapping, subscription upsert update, control inbox dismiss."""

from unittest.mock import MagicMock, patch

from raft.core.observe.notify.event import NotificationEvent
from raft.core.observe.notify.push.control_inbox_store import ControlInboxStore
from raft.core.observe.notify.push.delivery_service import PushDeliveryService
from raft.core.observe.notify.push.matrix_store import DeliveryMatrixStore
from raft.core.observe.notify.push.subscription_store import PushSubscriptionStore
from raft.core.observe.notify.push.vapid_store import (
    ENV_PRIVATE,
    ENV_PUBLIC,
    VapidKeyStore,
)
from raft.core.observe.notify.push.web_push_gateway import WebPushGateway
from raft.core.observe.notify.severity import NotificationSeverity
from raft.core.observe.inbox.sources.control_plane import ControlPlaneInboxSource
from raft.services.controller.jobs.inbox_push import InboxPushJob
from tests.unit.base import RaftTestCase


class TestGatewayAndStores(RaftTestCase):
    def test_subscription_update_same_endpoint(self) -> None:
        store = PushSubscriptionStore(self.tmp_path)
        first = store.upsert(
            endpoint="https://push.example.invalid/1",
            p256dh="a",
            auth="b",
        )
        second = store.upsert(
            endpoint="https://push.example.invalid/1",
            p256dh="c",
            auth="d",
            user_agent="ua",
        )
        assert first["id"] == second["id"]
        assert second["p256dh"] == "c"
        assert store.delete_endpoint("https://push.example.invalid/1") is True
        assert store.delete_endpoint("https://push.example.invalid/missing") is False

    def test_control_inbox_dismiss_and_source(self) -> None:
        store = ControlInboxStore(self.tmp_path)
        store.append(
            NotificationEvent(
                kind="heal.escalate",
                severity=NotificationSeverity.ERROR,
                title="t",
                body="b",
            )
        )
        source = ControlPlaneInboxSource(self.tmp_path, store=store)
        items = source.list_items()
        assert len(items) == 1
        source.dismiss(items[0].source_item_id)
        assert source.list_items() == []

    def test_delivery_prunes_gone_subscriptions(self) -> None:
        matrix = DeliveryMatrixStore(self.tmp_path)
        matrix.save({"alert.firing": {"inbox": True, "push": True}})
        subs = PushSubscriptionStore(self.tmp_path)
        subs.upsert(
            endpoint="https://push.example.invalid/gone",
            p256dh="pk",
            auth="ak",
        )
        gateway = MagicMock()
        gateway.post.return_value = 410
        PushDeliveryService(
            self.tmp_path, matrix=matrix, subscriptions=subs, gateway=gateway
        ).deliver_event(
            NotificationEvent(
                kind="alert.firing",
                severity=NotificationSeverity.ERROR,
                title="t",
                body="b",
            )
        )
        assert subs.list() == []

    def test_vapid_env_pair(self, monkeypatch) -> None:
        monkeypatch.setenv(ENV_PUBLIC, "pub")
        monkeypatch.setenv(ENV_PRIVATE, "priv")
        keys = VapidKeyStore(self.tmp_path)
        assert keys.public_key() == "pub"
        assert keys.private_key() == "priv"

    def test_vapid_env_mismatch_raises(self, monkeypatch) -> None:
        monkeypatch.setenv(ENV_PUBLIC, "pub")
        monkeypatch.delenv(ENV_PRIVATE, raising=False)
        try:
            VapidKeyStore(self.tmp_path).public_key()
            raise AssertionError("expected RuntimeError")
        except RuntimeError as exc:
            assert ENV_PUBLIC in str(exc)

    def test_gateway_maps_webpush_exception_status(self) -> None:
        keys = MagicMock()
        keys.private_key.return_value = "priv"
        keys.subject.return_value = "mailto:ops@example.com"
        gateway = WebPushGateway(self.tmp_path, keys=keys)
        exc = MagicMock()
        exc.response = MagicMock(status_code=404)

        class Boom(Exception):
            pass

        with patch(
            "raft.core.observe.notify.push.web_push_gateway.webpush",
            side_effect=type("WPE", (Exception,), {"response": exc.response})(),
        ):
            # Use real WebPushException path via custom exception lacking response
            pass
        with patch(
            "raft.core.observe.notify.push.web_push_gateway.webpush",
        ) as webpush:
            from pywebpush import WebPushException

            err = WebPushException("gone")
            err.response = MagicMock(status_code=410)
            webpush.side_effect = err
            assert (
                gateway.post(
                    endpoint="https://push.example.invalid/x",
                    p256dh="pk",
                    auth="ak",
                    payload="{}",
                )
                == 410
            )

    def test_inbox_push_job_attach_and_tick(self) -> None:
        sync = MagicMock()
        job = InboxPushJob(self.tmp_path, sync=sync)
        orch = MagicMock()
        job.attach(orch)
        orch.register.assert_called_once()
        job.tick()
        sync.tick.assert_called_once()
