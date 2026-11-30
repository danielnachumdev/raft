"""Inbox source: recent control-plane notification events."""

from pathlib import Path
from typing import List, Optional

from raft.core.observe.inbox.item import InboxItem, inbox_item_id
from raft.core.observe.inbox.sources.base import InboxSource
from raft.core.observe.notify.push.control_inbox_store import (
    SOURCE_ID,
    ControlInboxStore,
)


class ControlPlaneInboxSource(InboxSource):
    """Surfaces notify events that the delivery matrix kept for inbox."""

    def __init__(
        self,
        home: Path,
        *,
        store: Optional[ControlInboxStore] = None,
    ) -> None:
        self._store = store or ControlInboxStore(home)

    @property
    def source_id(self) -> str:
        return SOURCE_ID

    def list_items(self) -> List[InboxItem]:
        return [self._to_item(row) for row in self._store.list_rows()]

    def dismiss(self, source_item_id: str) -> None:
        self._store.dismiss(source_item_id)

    def _to_item(self, row: dict) -> InboxItem:
        source_item_id = str(row.get("id") or "").strip()
        return InboxItem(
            id=inbox_item_id(SOURCE_ID, source_item_id),
            source=SOURCE_ID,
            source_item_id=source_item_id,
            title=str(row.get("title") or source_item_id),
            summary=str(row.get("summary") or ""),
            severity=str(row.get("severity") or "info"),
            href=str(row.get("href") or "/inbox"),
            dismissible=True,
        )
