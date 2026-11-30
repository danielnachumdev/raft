"""WebPushStrategy catalog + deliver paths."""

from pathlib import Path
from unittest.mock import MagicMock

from raft.core.observe.notify.event import NotificationEvent
from raft.core.observe.notify.push.matrix_store import DeliveryMatrixStore
from raft.core.observe.notify.severity import NotificationSeverity
from raft.core.observe.notify.strategies.webpush import WebPushStrategy
from tests.unit.base import RaftTestCase


class TestWebPushStrategy(RaftTestCase):
    def test_catalog_entry(self) -> None:
        entry = WebPushStrategy(self.tmp_path).catalog_entry()
        assert entry["type_id"] == "webpush"
        assert entry["label"]

    def test_skips_when_matrix_disables_push(self) -> None:
        delivery = MagicMock()
        strategy = WebPushStrategy(self.tmp_path, delivery=delivery)
        result = strategy.deliver(
            NotificationEvent(
                kind="alert.firing",
                severity=NotificationSeverity.ERROR,
                title="t",
                body="b",
            ),
            {},
        )
        assert result.status.value == "skipped"
        delivery.deliver_raw.assert_not_called()

    def test_test_kind_bypasses_matrix(self) -> None:
        delivery = MagicMock()
        strategy = WebPushStrategy(self.tmp_path, delivery=delivery)
        result = strategy.deliver(
            NotificationEvent(
                kind="notifications.test",
                severity=NotificationSeverity.INFO,
                title="probe",
                body="body",
            ),
            {},
        )
        assert result.status.value == "success"
        delivery.deliver_raw.assert_called_once()

    def test_home_from_settings_when_unset(self) -> None:
        delivery = MagicMock()
        matrix = DeliveryMatrixStore(self.tmp_path)
        matrix.save({"alert.firing": {"inbox": True, "push": True}})
        strategy = WebPushStrategy(delivery=delivery, matrix=matrix)
        result = strategy.deliver(
            NotificationEvent(
                kind="alert.firing",
                severity=NotificationSeverity.ERROR,
                title="t",
                body="b",
            ),
            {"_home": str(self.tmp_path)},
        )
        assert result.status.value == "success"
        delivery.deliver_raw.assert_called_once()

    def test_missing_home_raises(self) -> None:
        strategy = WebPushStrategy()
        try:
            strategy.deliver(
                NotificationEvent(
                    kind="notifications.test",
                    severity=NotificationSeverity.INFO,
                    title="t",
                    body="b",
                ),
                {},
            )
            raise AssertionError("expected RuntimeError")
        except RuntimeError as exc:
            assert "home path" in str(exc)
