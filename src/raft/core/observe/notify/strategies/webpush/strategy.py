"""Web Push NotificationStrategy — fan-out to host PWA subscriptions."""

import logging
from pathlib import Path
from typing import Any, Dict, Mapping, Optional

from raft.core.observe.notify.push.delivery_service import PushDeliveryService
from raft.core.observe.notify.push.matrix_store import DeliveryMatrixStore
from raft.core.observe.notify.push.surfaces import CHANNEL_PUSH

from ...catalog_field import CatalogField
from ...delivery_result import DeliveryResult
from ...event import NotificationEvent
from ...strategy import NotificationStrategy
from .fields import FIELDS, LABEL
from .settings import WebPushSettings

logger = logging.getLogger(__name__)

TYPE_ID = "webpush"
_TEST_KIND = "notifications.test"


class WebPushStrategy(NotificationStrategy):
    """Deliver via stored PushSubscriptions when the matrix allows push."""

    def __init__(
        self,
        home: Optional[Path] = None,
        *,
        delivery: Optional[PushDeliveryService] = None,
        matrix: Optional[DeliveryMatrixStore] = None,
    ) -> None:
        self._home = home
        self._delivery = delivery
        self._matrix = matrix
        self._settings = WebPushSettings()

    @property
    def type_id(self) -> str:
        return TYPE_ID

    def catalog_entry(self) -> Dict[str, Any]:
        return CatalogField.entry(TYPE_ID, label=LABEL, fields=FIELDS)

    def validate_settings(self, settings: Mapping[str, Any]) -> None:
        self._settings.validate(settings)

    def deliver(
        self,
        event: NotificationEvent,
        settings: Mapping[str, Any],
    ) -> DeliveryResult:
        self.validate_settings(settings)
        home = self._require_home(settings)
        matrix = self._matrix or DeliveryMatrixStore(home)
        if event.kind != _TEST_KIND and not matrix.allows(event.kind, CHANNEL_PUSH):
            return DeliveryResult.skipped("delivery matrix push disabled")
        delivery = self._delivery or PushDeliveryService(home, matrix=matrix)
        delivery.deliver_raw(
            title=event.title,
            body=event.body,
            href=self._href(event),
            kind=event.kind,
        )
        return DeliveryResult.success()

    def _require_home(self, settings: Mapping[str, Any]) -> Path:
        if self._home is not None:
            return self._home
        raw = settings.get("_home")
        if raw:
            return Path(str(raw))
        raise RuntimeError("webpush strategy requires home path")

    @staticmethod
    def _href(event: NotificationEvent) -> str:
        return str(event.context.get("href") or "/inbox")
