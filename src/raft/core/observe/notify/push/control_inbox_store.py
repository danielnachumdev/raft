"""Durable control-plane inbox rows when matrix inbox is enabled for a kind."""

import json
import os
import tempfile
import threading
from pathlib import Path
from typing import Any, Dict, List

from raft.core.core.config.paths.constants import HOST_INBOX_DIR
from raft.core.observe.notify.event import NotificationEvent

CONTROL_NAME = "control-events.json"
MAX_ITEMS = 100
SOURCE_ID = "control-plane"


class ControlInboxStore:
    """Capped JSON list of recent notify events for the operator inbox."""

    def __init__(self, home: Path) -> None:
        self.root = home / HOST_INBOX_DIR
        self.path = self.root / CONTROL_NAME
        self._lock = threading.Lock()

    def append(self, event: NotificationEvent) -> Dict[str, Any]:
        with self._lock:
            rows = self._load()
            row = self._row(event)
            rows = [row, *[r for r in rows if r.get("id") != row["id"]]]
            self._persist(rows[:MAX_ITEMS])
            return row

    def list_rows(self) -> List[Dict[str, Any]]:
        with self._lock:
            return list(self._load())

    def dismiss(self, source_item_id: str) -> None:
        with self._lock:
            rows = [r for r in self._load() if r.get("id") != source_item_id]
            self._persist(rows)

    def _row(self, event: NotificationEvent) -> Dict[str, Any]:
        stamp = event.timestamp.replace(microsecond=0).isoformat()
        item_id = f"{event.kind}:{stamp}"
        href = str(event.context.get("href") or "/inbox")
        return {
            "id": item_id,
            "kind": event.kind,
            "title": event.title,
            "summary": event.body,
            "severity": event.severity.value,
            "href": href,
            "created_at": stamp,
        }

    def _load(self) -> List[Dict[str, Any]]:
        if not self.path.is_file():
            return []
        data = self._parse(self.path)
        items = data.get("items") if isinstance(data, dict) else None
        if not isinstance(items, list):
            return []
        return [row for row in items if isinstance(row, dict) and row.get("id")]

    def _persist(self, rows: List[Dict[str, Any]]) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        text = json.dumps({"items": rows}, indent=2) + "\n"
        self._atomic_write(self.path, text)
        os.chmod(self.path, 0o600)

    def _atomic_write(self, path: Path, text: str) -> None:
        fd, tmp = tempfile.mkstemp(dir=str(path.parent), suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(text)
            os.replace(tmp, path)
        finally:
            if os.path.exists(tmp):
                os.unlink(tmp)

    @staticmethod
    def _parse(path: Path) -> Any:
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}
