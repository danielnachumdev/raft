"""Coverage edges: corrupt stores, vapid paths, gateway, matrix errors."""

from unittest.mock import MagicMock, patch

import pytest
from pywebpush import WebPushException

from raft.core.core.errors.cta import OperatorError
from raft.core.observe.notify.control_events import ControlPlaneEvents
from raft.core.observe.notify.event import NotificationEvent
from raft.core.observe.notify.notifier import Notifier
from raft.core.observe.notify.push.control_inbox_store import ControlInboxStore
from raft.core.observe.notify.push.delivery_service import PushDeliveryService
from raft.core.observe.notify.push.inbox_push_sync import InboxPushSync
from raft.core.observe.notify.push.matrix_service import DeliveryMatrixService
from raft.core.observe.notify.push.matrix_store import DeliveryMatrixStore
from raft.core.observe.notify.push.seen_store import InboxPushSeenStore
from raft.core.observe.notify.push.subscription_service import (
    PushSubscriptionService,
)
from raft.core.observe.notify.push.subscription_store import PushSubscriptionStore
from raft.core.observe.notify.push.vapid_store import (
    ENV_PRIVATE,
    ENV_PUBLIC,
    ENV_SUBJECT,
    VapidKeyStore,
)
from raft.core.observe.notify.push.web_push_gateway import WebPushGateway
from raft.core.observe.notify.severity import NotificationSeverity
from tests.unit.base import RaftTestCase


def _event() -> NotificationEvent:
    return NotificationEvent(
        kind="alert.firing",
        severity=NotificationSeverity.ERROR,
        title="t",
        body="b",
    )


class TestPushCoverageEdges(RaftTestCase):
    def test_control_inbox_corrupt_and_bad_shape(self) -> None:
        store = ControlInboxStore(self.tmp_path)
        store.path.parent.mkdir(parents=True, exist_ok=True)
        store.path.write_text("{", encoding="utf-8")
        assert store.list_rows() == []
        store.path.write_text('{"items": {}}\n', encoding="utf-8")
        assert store.list_rows() == []

    def test_control_inbox_atomic_cleans_tmp(self) -> None:
        store = ControlInboxStore(self.tmp_path)
        store.path.parent.mkdir(parents=True, exist_ok=True)
        target = "raft.core.observe.notify.push.control_inbox_store.os.replace"
        with patch(target, side_effect=OSError("boom")):
            with pytest.raises(OSError, match="boom"):
                store.append(_event())
        assert list(store.path.parent.glob("*.tmp")) == []

    def test_matrix_corrupt_and_atomic_cleans_tmp(self) -> None:
        store = DeliveryMatrixStore(self.tmp_path)
        store.path.parent.mkdir(parents=True, exist_ok=True)
        store.path.write_text("{", encoding="utf-8")
        assert store.load()["alert.firing"]["inbox"] is True
        target = "raft.core.observe.notify.push.matrix_store.os.replace"
        with patch(target, side_effect=OSError("boom")):
            with pytest.raises(OSError, match="boom"):
                store.save({"alert.firing": {"push": True}})
        assert list(store.path.parent.glob("*.tmp")) == []

    def test_seen_corrupt_and_atomic_cleans_tmp(self) -> None:
        store = InboxPushSeenStore(self.tmp_path)
        store.path.parent.mkdir(parents=True, exist_ok=True)
        store.path.write_text('{"seen": {}}\n', encoding="utf-8")
        assert store.list_ids() == frozenset()
        store.path.write_text("{", encoding="utf-8")
        assert store.list_ids() == frozenset()
        target = "raft.core.observe.notify.push.seen_store.os.replace"
        with patch(target, side_effect=OSError("boom")):
            with pytest.raises(OSError, match="boom"):
                store.mark(["a"])
        assert list(store.path.parent.glob("*.tmp")) == []

    def test_subscription_corrupt_and_atomic_cleans_tmp(self) -> None:
        store = PushSubscriptionStore(self.tmp_path)
        store.path.parent.mkdir(parents=True, exist_ok=True)
        store.path.write_text('{"subscriptions": {}}\n', encoding="utf-8")
        assert store.list() == []
        store.path.write_text("{", encoding="utf-8")
        assert store.list() == []
        target = "raft.core.observe.notify.push.subscription_store.os.replace"
        with patch(target, side_effect=OSError("boom")):
            with pytest.raises(OSError, match="boom"):
                store.upsert(endpoint="https://x.invalid/1", p256dh="a", auth="b")
        assert list(store.path.parent.glob("*.tmp")) == []

    def test_vapid_subject_env_and_file_load(self, monkeypatch) -> None:
        monkeypatch.setenv(ENV_SUBJECT, "mailto:ci@example.com")
        keys = VapidKeyStore(self.tmp_path)
        assert keys.subject() == "mailto:ci@example.com"
        path = self.tmp_path / "custom-vapid.json"
        VapidKeyStore._write(path, "pub", "priv")
        loaded = VapidKeyStore(self.tmp_path, path=path)
        assert loaded.public_key() == "pub"
        assert loaded.private_key() == "priv"

    def test_vapid_bad_file_regenerates(self, monkeypatch) -> None:
        monkeypatch.delenv(ENV_PUBLIC, raising=False)
        monkeypatch.delenv(ENV_PRIVATE, raising=False)
        path = self.tmp_path / "bad-vapid.json"
        path.write_text("{", encoding="utf-8")
        keys = VapidKeyStore(self.tmp_path, path=path)
        assert keys.public_key()
        path.write_text('{"public_key": "only"}\n', encoding="utf-8")
        again = VapidKeyStore(self.tmp_path, path=path)
        assert again.public_key()

    def _gateway(self) -> WebPushGateway:
        keys = MagicMock()
        keys.private_key.return_value = "priv"
        keys.subject.return_value = "mailto:ops@example.com"
        return WebPushGateway(self.tmp_path, keys=keys)

    def _assert_gateway_ok(self, gateway, response, expected: int = 201) -> None:
        with patch(
            "raft.core.observe.notify.push.web_push_gateway.webpush",
            return_value=response,
        ):
            status = gateway.post(
                endpoint="https://push.example.invalid/x",
                p256dh="pk",
                auth="ak",
                payload="{}",
            )
        assert status == expected

    def test_gateway_response_shapes(self) -> None:
        gateway = self._gateway()
        self._assert_gateway_ok(gateway, None)
        self._assert_gateway_ok(gateway, "ok")
        self._assert_gateway_ok(gateway, MagicMock(status_code=202), 202)

    def test_gateway_reraises_without_status(self) -> None:
        gateway = self._gateway()
        err = WebPushException("no-status")
        err.response = None
        with patch(
            "raft.core.observe.notify.push.web_push_gateway.webpush",
            side_effect=err,
        ):
            with pytest.raises(WebPushException):
                gateway.post(
                    endpoint="https://push.example.invalid/x",
                    p256dh="pk",
                    auth="ak",
                    payload="{}",
                )

    def test_delivery_inbox_item_gateway_errors(self) -> None:
        matrix = DeliveryMatrixStore(self.tmp_path)
        matrix.save({"inbox.firewall-recommendation": {"inbox": True, "push": True}})
        subs = PushSubscriptionStore(self.tmp_path)
        subs.upsert(endpoint="https://push.example.invalid/1", p256dh="pk", auth="ak")
        gateway = MagicMock()
        gateway.post.side_effect = RuntimeError("boom")
        PushDeliveryService(
            self.tmp_path, matrix=matrix, subscriptions=subs, gateway=gateway
        ).deliver_inbox_item(
            surface_id="inbox.firewall-recommendation",
            title="t",
            body="b",
            href="/inbox",
            item_id="firewall-recommendation:a",
        )
        assert gateway.post.called

    def test_delivery_inbox_item_skips_when_push_off(self) -> None:
        gateway = MagicMock()
        PushDeliveryService(
            self.tmp_path, gateway=gateway  # type: ignore[arg-type]
        ).deliver_inbox_item(
            surface_id="alert.firing",
            title="t",
            body="b",
            href="/",
            item_id="x",
        )
        gateway.post.assert_not_called()

    def test_notifier_swallows_side_effect_errors(self) -> None:
        matrix = DeliveryMatrixStore(self.tmp_path)
        matrix.save({"heal.escalate": {"inbox": True, "push": True}})
        inbox = MagicMock()
        inbox.append.side_effect = RuntimeError("inbox")
        push = MagicMock()
        push.deliver_event.side_effect = RuntimeError("push")
        Notifier(
            self.tmp_path, matrix=matrix, control_inbox=inbox, push=push
        ).notify(ControlPlaneEvents.heal_escalate("demo", compose_id="x", restarts=1))
        assert inbox.append.called
        assert push.deliver_event.called

    def test_matrix_service_bad_payloads(self) -> None:
        service = DeliveryMatrixService(self.tmp_path)
        with pytest.raises(OperatorError, match="matrix must be an object"):
            service.patch({"matrix": []})
        with pytest.raises(OperatorError, match="must be an object"):
            service.patch({"matrix": {"alert.firing": True}})

    def test_subscription_requires_keys(self) -> None:
        service = PushSubscriptionService(self.tmp_path)
        with pytest.raises(OperatorError, match="keys.p256dh"):
            service.upsert({"endpoint": "https://push.example.invalid/1", "keys": {}})

    def test_subscription_vapid_and_delete_paths(self) -> None:
        service = PushSubscriptionService(self.tmp_path)
        assert service.vapid_public()["publicKey"]
        row = service.upsert(
            {
                "endpoint": "https://push.example.invalid/a",
                "keys": {"p256dh": "pk", "auth": "ak"},
            }
        )
        service.upsert(
            {
                "endpoint": "https://push.example.invalid/b",
                "keys": {"p256dh": "pk", "auth": "ak"},
            }
        )
        service.delete(row["id"])
        assert PushSubscriptionStore(self.tmp_path).delete("missing") is False

    def test_seen_skips_blank_ids(self) -> None:
        store = InboxPushSeenStore(self.tmp_path)
        store.mark(["", "  ", "keep"])
        assert store.list_ids() == frozenset({"keep"})

    def test_inbox_push_sync_skips_non_dict_items(self) -> None:
        inbox = MagicMock()
        inbox.list_public.return_value = {"items": ["bad", {"id": "x"}]}
        seen = InboxPushSeenStore(self.tmp_path)
        delivery = MagicMock()
        InboxPushSync(
            self.tmp_path, inbox=inbox, seen=seen, delivery=delivery
        ).tick()
        assert "x" in seen.list_ids()
        delivery.deliver_inbox_item.assert_not_called()
