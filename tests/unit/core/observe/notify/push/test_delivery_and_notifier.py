"""Push delivery matrix gating + Notifier control-inbox side effects."""

from raft.core.observe.notify.control_events import ControlPlaneEvents
from raft.core.observe.notify.event import NotificationEvent
from raft.core.observe.notify.notifier import Notifier
from raft.core.observe.notify.push.control_inbox_store import ControlInboxStore
from raft.core.observe.notify.push.delivery_service import PushDeliveryService
from raft.core.observe.notify.push.matrix_store import DeliveryMatrixStore
from raft.core.observe.notify.push.subscription_store import PushSubscriptionStore
from raft.core.observe.notify.severity import NotificationSeverity
from tests.unit.base import RaftTestCase


class FakeGateway:
    def __init__(self) -> None:
        self.posts = []

    def post(self, **kwargs):
        self.posts.append(kwargs)
        return 201


class TestPushDeliveryAndNotifier(RaftTestCase):
    def test_deliver_event_skips_when_push_disabled(self) -> None:
        gateway = FakeGateway()
        delivery = PushDeliveryService(
            self.tmp_path,
            gateway=gateway,  # type: ignore[arg-type]
        )
        PushSubscriptionStore(self.tmp_path).upsert(
            endpoint="https://push.example.invalid/1",
            p256dh="pk",
            auth="ak",
        )
        event = NotificationEvent(
            kind="alert.firing",
            severity=NotificationSeverity.ERROR,
            title="t",
            body="b",
        )
        delivery.deliver_event(event)
        assert gateway.posts == []

    def test_deliver_event_sends_when_enabled(self) -> None:
        gateway = FakeGateway()
        matrix = DeliveryMatrixStore(self.tmp_path)
        matrix.save({"alert.firing": {"inbox": True, "push": True}})
        PushSubscriptionStore(self.tmp_path).upsert(
            endpoint="https://push.example.invalid/1",
            p256dh="pk",
            auth="ak",
        )
        delivery = PushDeliveryService(
            self.tmp_path,
            matrix=matrix,
            gateway=gateway,  # type: ignore[arg-type]
        )
        delivery.deliver_event(
            NotificationEvent(
                kind="alert.firing",
                severity=NotificationSeverity.ERROR,
                title="fire",
                body="body",
            )
        )
        assert len(gateway.posts) == 1
        assert "fire" in gateway.posts[0]["payload"]

    def test_notifier_writes_control_inbox_when_matrix_allows(self) -> None:
        matrix = DeliveryMatrixStore(self.tmp_path)
        matrix.save({"heal.escalate": {"inbox": True, "push": False}})
        inbox = ControlInboxStore(self.tmp_path)
        notifier = Notifier(
            self.tmp_path,
            matrix=matrix,
            control_inbox=inbox,
            push=PushDeliveryService(self.tmp_path, matrix=matrix, gateway=FakeGateway()),  # type: ignore[arg-type]
        )
        notifier.notify(ControlPlaneEvents.heal_escalate("demo", compose_id="x", restarts=3))
        rows = inbox.list_rows()
        assert len(rows) == 1
        assert rows[0]["kind"] == "heal.escalate"
