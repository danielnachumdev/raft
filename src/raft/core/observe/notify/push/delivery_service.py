"""Fan-out Web Push for one notification event when the matrix allows it."""

import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional

from raft.core.observe.notify.event import NotificationEvent

from .matrix_store import DeliveryMatrixStore
from .subscription_store import PushSubscriptionStore
from .surfaces import CHANNEL_PUSH
from .web_push_gateway import WebPushGateway

logger = logging.getLogger(__name__)

GONE = frozenset({404, 410})


class PushDeliveryService:
    """Best-effort push to all host subscriptions for an allowed surface."""

    def __init__(
        self,
        home: Path,
        *,
        matrix: Optional[DeliveryMatrixStore] = None,
        subscriptions: Optional[PushSubscriptionStore] = None,
        gateway: Optional[WebPushGateway] = None,
    ) -> None:
        self._matrix = matrix or DeliveryMatrixStore(home)
        self._subs = subscriptions or PushSubscriptionStore(home)
        self._gateway = gateway or WebPushGateway(home)

    def deliver_event(self, event: NotificationEvent, *, href: str = "/") -> None:
        if not self._matrix.allows(event.kind, CHANNEL_PUSH):
            return
        self.deliver_raw(
            title=event.title,
            body=event.body,
            href=href,
            kind=event.kind,
        )

    def deliver_inbox_item(
        self,
        *,
        surface_id: str,
        title: str,
        body: str,
        href: str,
        item_id: str,
    ) -> None:
        if not self._matrix.allows(surface_id, CHANNEL_PUSH):
            return
        self.deliver_raw(
            title=title,
            body=body,
            href=href,
            kind=surface_id,
            item_id=item_id,
        )

    def deliver_raw(
        self,
        *,
        title: str,
        body: str,
        href: str,
        kind: str,
        item_id: Optional[str] = None,
    ) -> None:
        data: Dict[str, Any] = {
            "title": title,
            "body": body,
            "url": href,
            "kind": kind,
        }
        if item_id:
            data["item_id"] = item_id
        payload = json.dumps(data, separators=(",", ":"))
        for row in self._subs.list():
            self._one(row, payload)

    def _one(self, row: Dict[str, Any], payload: str) -> None:
        endpoint = str(row.get("endpoint") or "")
        try:
            status = self._gateway.post(
                endpoint=endpoint,
                p256dh=str(row.get("p256dh") or ""),
                auth=str(row.get("auth") or ""),
                payload=payload,
            )
        except Exception:  # noqa: BLE001 — never fail the producer
            logger.exception("web push failed endpoint=%s", endpoint[:80])
            return
        if status in GONE:
            self._subs.delete_endpoint(endpoint)
