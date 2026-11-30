"""Persist surface×channel delivery toggles under ``host/push/``.``"""

import json
import os
import tempfile
import threading
from pathlib import Path
from typing import Any, Dict, Mapping

from raft.core.core.config.paths.constants import HOST_PUSH_DIR

from .surfaces import CHANNEL_INBOX, CHANNEL_PUSH, CHANNELS, DeliverySurfaces

MATRIX_NAME = "delivery-matrix.json"


class DeliveryMatrixStore:
    """JSON map ``surface_id → {inbox, push}`` with safe defaults."""

    def __init__(self, home: Path) -> None:
        self.root = home / HOST_PUSH_DIR
        self.path = self.root / MATRIX_NAME
        self._lock = threading.Lock()

    def load(self) -> Dict[str, Dict[str, bool]]:
        with self._lock:
            return self._normalized(self._read())

    def save(self, matrix: Mapping[str, Mapping[str, Any]]) -> Dict[str, Dict[str, bool]]:
        with self._lock:
            normalized = self._normalized(matrix)
            self._persist(normalized)
            return normalized

    def allows(self, surface_id: str, channel: str) -> bool:
        return bool(self.load().get(surface_id, {}).get(channel, False))

    def _normalized(
        self, raw: Mapping[str, Any] | None
    ) -> Dict[str, Dict[str, bool]]:
        source = raw if isinstance(raw, Mapping) else {}
        out: Dict[str, Dict[str, bool]] = {}
        for surface in DeliverySurfaces.all():
            row = source.get(surface.id)
            out[surface.id] = self._row(surface.id, row if isinstance(row, Mapping) else {})
        return out

    def _row(self, surface_id: str, row: Mapping[str, Any]) -> Dict[str, bool]:
        _ = surface_id
        defaults = self._defaults()
        return {
            channel: self._bool(row.get(channel), defaults[channel])
            for channel in CHANNELS
        }

    @staticmethod
    def _defaults() -> Dict[str, bool]:
        # Inbox on by default; push is opt-in per surface.
        return {CHANNEL_INBOX: True, CHANNEL_PUSH: False}

    @staticmethod
    def _bool(raw: Any, default: bool) -> bool:
        if raw is None:
            return default
        return bool(raw)

    def _persist(self, matrix: Dict[str, Dict[str, bool]]) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        payload = {"surfaces": matrix}
        self._atomic_write(self.path, json.dumps(payload, indent=2, sort_keys=True) + "\n")
        os.chmod(self.path, 0o600)

    def _read(self) -> Mapping[str, Any]:
        if not self.path.is_file():
            return {}
        data = self._parse(self.path)
        surfaces = data.get("surfaces") if isinstance(data, dict) else None
        return surfaces if isinstance(surfaces, Mapping) else {}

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
