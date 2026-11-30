"""Read/update the surface×channel delivery matrix."""

from pathlib import Path
from typing import Any, Dict, Mapping, Optional

from raft.core.core.errors.cta import OperatorError
from raft.core.platform.locking import PushLock

from .matrix_store import DeliveryMatrixStore
from .surfaces import CHANNELS, DeliverySurfaces


class DeliveryMatrixService:
    """Public matrix document for serve/CLI settings."""

    def __init__(
        self,
        home: Path,
        *,
        store: Optional[DeliveryMatrixStore] = None,
    ) -> None:
        self._home = home
        self._store = store or DeliveryMatrixStore(home)

    def get_public(self) -> Dict[str, Any]:
        return {
            "channels": list(CHANNELS),
            "surfaces": DeliverySurfaces.public(),
            "matrix": self._store.load(),
        }

    def patch(self, body: Mapping[str, Any]) -> Dict[str, Any]:
        surfaces = body.get("matrix")
        if not isinstance(surfaces, Mapping):
            raise OperatorError(
                "matrix must be an object of surface_id → {inbox, push}.\n"
                "Fix: PATCH with {\"matrix\": {\"alert.firing\": {\"push\": true}}}",
                has_fix=False,
            )
        known = DeliverySurfaces.ids()
        merged = self._store.load()
        for surface_id, row in surfaces.items():
            self._apply_row(merged, known, str(surface_id), row)
        with PushLock(self._home):
            self._store.save(merged)
        return self.get_public()

    def _apply_row(
        self,
        merged: Dict[str, Dict[str, bool]],
        known: frozenset[str],
        surface_id: str,
        row: Any,
    ) -> None:
        if surface_id not in known:
            raise OperatorError(
                f"Unknown delivery surface {surface_id!r}.\n"
                "Fix: GET /api/notifications/delivery for the catalog",
                has_fix=False,
            )
        if not isinstance(row, Mapping):
            raise OperatorError(
                f"matrix[{surface_id!r}] must be an object.\n"
                "Fix: use {\"inbox\": true, \"push\": false}",
                has_fix=False,
            )
        current = dict(merged.get(surface_id) or {})
        for channel in CHANNELS:
            if channel in row:
                current[channel] = bool(row[channel])
        merged[surface_id] = current
