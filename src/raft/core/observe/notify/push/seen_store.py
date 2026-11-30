"""Track which inbox item ids have already triggered a push."""

import json
import os
import tempfile
import threading
from pathlib import Path
from typing import Any, Iterable, Set

from raft.core.core.config.paths.constants import HOST_PUSH_DIR

SEEN_NAME = "inbox-seen.json"


class InboxPushSeenStore:
    """JSON set of inbox item ids already pushed (dedupe for sync job)."""

    def __init__(self, home: Path) -> None:
        self.root = home / HOST_PUSH_DIR
        self.path = self.root / SEEN_NAME
        self._lock = threading.Lock()

    def list_ids(self) -> frozenset[str]:
        with self._lock:
            return self._load()

    def mark(self, item_ids: Iterable[str]) -> frozenset[str]:
        with self._lock:
            current = set(self._load())
            for raw in item_ids:
                text = str(raw).strip()
                if text:
                    current.add(text)
            return self._persist(current)

    def prune_to(self, live_ids: Iterable[str]) -> frozenset[str]:
        with self._lock:
            live = {str(i).strip() for i in live_ids if str(i).strip()}
            return self._persist({i for i in self._load() if i in live})

    def _persist(self, current: Set[str]) -> frozenset[str]:
        self.root.mkdir(parents=True, exist_ok=True)
        text = json.dumps({"seen": sorted(current)}, indent=2) + "\n"
        self._atomic_write(self.path, text)
        os.chmod(self.path, 0o600)
        return frozenset(current)

    def _load(self) -> frozenset[str]:
        if not self.path.is_file():
            return frozenset()
        data = self._parse(self.path)
        items = data.get("seen") if isinstance(data, dict) else None
        if not isinstance(items, list):
            return frozenset()
        return frozenset(str(i).strip() for i in items if str(i).strip())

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
