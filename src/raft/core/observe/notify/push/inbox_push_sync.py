"""Diff derived inbox items and push newly appeared ones."""

import logging
from pathlib import Path
from typing import List, Optional

from raft.core.observe.inbox.item import InboxItem
from raft.core.observe.inbox.service import OperatorInboxService
from raft.core.platform.locking import PushLock

from .delivery_service import PushDeliveryService
from .seen_store import InboxPushSeenStore
from .surfaces import DeliverySurfaces

logger = logging.getLogger(__name__)


class InboxPushSync:
    """Periodic sync: new inbox rows → Web Push when matrix allows."""

    def __init__(
        self,
        home: Path,
        *,
        inbox: Optional[OperatorInboxService] = None,
        seen: Optional[InboxPushSeenStore] = None,
        delivery: Optional[PushDeliveryService] = None,
    ) -> None:
        self._home = home
        self._inbox = inbox or OperatorInboxService(home)
        self._seen = seen or InboxPushSeenStore(home)
        self._delivery = delivery or PushDeliveryService(home)

    def tick(self) -> None:
        try:
            self._tick()
        except Exception:  # noqa: BLE001 — controller must keep running
            logger.exception("inbox push sync failed")

    def _tick(self) -> None:
        items = self._live_items()
        live_ids = {item.id for item in items}
        seen = self._seen.list_ids()
        if not seen:
            with PushLock(self._home):
                self._seen.mark(live_ids)
            return
        fresh = [item for item in items if item.id not in seen]
        for item in fresh:
            self._push_item(item)
        with PushLock(self._home):
            self._seen.mark(item.id for item in fresh)
            self._seen.prune_to(live_ids)

    def _live_items(self) -> List[InboxItem]:
        payload = self._inbox.list_public()
        rows = payload.get("items") or []
        out: List[InboxItem] = []
        for raw in rows:
            if not isinstance(raw, dict):
                continue
            out.append(self._from_public(raw))
        return out

    def _push_item(self, item: InboxItem) -> None:
        surface = DeliverySurfaces.inbox_source_surface(item.source)
        self._delivery.deliver_inbox_item(
            surface_id=surface,
            title=item.title,
            body=item.summary,
            href=item.href,
            item_id=item.id,
        )

    @staticmethod
    def _from_public(raw: dict) -> InboxItem:
        return InboxItem(
            id=str(raw.get("id") or ""),
            source=str(raw.get("source") or ""),
            source_item_id=str(raw.get("sourceItemId") or ""),
            title=str(raw.get("title") or ""),
            summary=str(raw.get("summary") or ""),
            severity=str(raw.get("severity") or "info"),
            href=str(raw.get("href") or "/inbox"),
            dismissible=bool(raw.get("dismissible", True)),
            unread=bool(raw.get("unread", True)),
        )
