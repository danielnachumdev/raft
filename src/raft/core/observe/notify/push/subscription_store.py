"""Persist Web Push subscriptions under ``host/push/subscriptions.json``."""

import json
import os
import tempfile
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from raft.core.core.config.paths.constants import HOST_PUSH_DIR

SUBSCRIPTIONS_NAME = "subscriptions.json"


class PushSubscriptionStore:
    """JSON list of browser push subscriptions for this host."""

    def __init__(self, home: Path) -> None:
        self.root = home / HOST_PUSH_DIR
        self.path = self.root / SUBSCRIPTIONS_NAME
        self._lock = threading.Lock()

    def list(self) -> List[Dict[str, Any]]:
        with self._lock:
            return list(self._load())

    def upsert(
        self,
        *,
        endpoint: str,
        p256dh: str,
        auth: str,
        user_agent: Optional[str] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            rows = self._load()
            existing = self._find(rows, endpoint)
            if existing is not None:
                return self._refresh(rows, existing, p256dh, auth, user_agent)
            return self._insert(rows, endpoint, p256dh, auth, user_agent)

    def delete(self, subscription_id: str) -> bool:
        with self._lock:
            rows = self._load()
            kept = [row for row in rows if row.get("id") != subscription_id]
            if len(kept) == len(rows):
                return False
            self._persist(kept)
            return True

    def delete_endpoint(self, endpoint: str) -> bool:
        with self._lock:
            rows = self._load()
            kept = [row for row in rows if row.get("endpoint") != endpoint]
            if len(kept) == len(rows):
                return False
            self._persist(kept)
            return True

    def _refresh(
        self,
        rows: List[Dict[str, Any]],
        existing: Dict[str, Any],
        p256dh: str,
        auth: str,
        user_agent: Optional[str],
    ) -> Dict[str, Any]:
        existing.update(
            {
                "p256dh": p256dh,
                "auth": auth,
                "user_agent": user_agent,
                "updated_at": self._now(),
            }
        )
        self._persist(rows)
        return dict(existing)

    def _insert(
        self,
        rows: List[Dict[str, Any]],
        endpoint: str,
        p256dh: str,
        auth: str,
        user_agent: Optional[str],
    ) -> Dict[str, Any]:
        now = self._now()
        row = {
            "id": str(uuid.uuid4()),
            "endpoint": endpoint,
            "p256dh": p256dh,
            "auth": auth,
            "user_agent": user_agent,
            "created_at": now,
            "updated_at": now,
        }
        rows.append(row)
        self._persist(rows)
        return dict(row)

    def _load(self) -> List[Dict[str, Any]]:
        if not self.path.is_file():
            return []
        data = self._parse(self.path)
        items = data.get("subscriptions") if isinstance(data, dict) else None
        if not isinstance(items, list):
            return []
        return [row for row in items if isinstance(row, dict) and row.get("endpoint")]

    def _persist(self, rows: List[Dict[str, Any]]) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        payload = {"subscriptions": rows}
        self._atomic_write(self.path, json.dumps(payload, indent=2) + "\n")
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
    def _find(rows: List[Dict[str, Any]], endpoint: str) -> Optional[Dict[str, Any]]:
        for row in rows:
            if row.get("endpoint") == endpoint:
                return row
        return None

    @staticmethod
    def _now() -> str:
        return datetime.now(timezone.utc).replace(microsecond=0).isoformat()

    @staticmethod
    def _parse(path: Path) -> Any:
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}
