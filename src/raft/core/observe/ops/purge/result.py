"""Space reclaimed by one ``raft purge`` run (and preview before purge)."""

from dataclasses import dataclass
from typing import Any, Dict

from raft.core.platform.adapters.docker.prune_df import DockerDiskUsage

from ..status.formatters import StatusFormatters


@dataclass(frozen=True)
class PurgeResult:
    """Space reclaimed by one purge run."""

    reclaimed_bytes: int
    image_bytes: int
    builder_bytes: int

    @property
    def reclaimed_human(self) -> str:
        return StatusFormatters.bytes(self.reclaimed_bytes)

    def as_api(self) -> Dict[str, Any]:
        return {
            "ok": True,
            "action": "purge",
            "reclaimed_bytes": self.reclaimed_bytes,
            "reclaimed_human": self.reclaimed_human,
            "images_bytes": self.image_bytes,
            "builder_bytes": self.builder_bytes,
        }


@dataclass(frozen=True)
class PurgePreview:
    """Reclaimable Docker disk from ``docker system df`` (UI preview)."""

    images_size_bytes: int
    images_reclaimable_bytes: int
    builder_size_bytes: int
    builder_reclaimable_bytes: int

    @classmethod
    def from_usage(cls, usage: DockerDiskUsage) -> "PurgePreview":
        return cls(
            images_size_bytes=usage.images_size_bytes,
            images_reclaimable_bytes=usage.images_reclaimable_bytes,
            builder_size_bytes=usage.builder_size_bytes,
            builder_reclaimable_bytes=usage.builder_reclaimable_bytes,
        )

    @property
    def reclaimable_bytes(self) -> int:
        return self.images_reclaimable_bytes + self.builder_reclaimable_bytes

    def as_api(self) -> Dict[str, Any]:
        reclaim = self.reclaimable_bytes
        return {
            "ok": True,
            "action": "purge_preview",
            "reclaimable_bytes": reclaim,
            "reclaimable_human": StatusFormatters.bytes(reclaim),
            "images_size_bytes": self.images_size_bytes,
            "images_reclaimable_bytes": self.images_reclaimable_bytes,
            "images_reclaimable_human": StatusFormatters.bytes(
                self.images_reclaimable_bytes
            ),
            "builder_size_bytes": self.builder_size_bytes,
            "builder_reclaimable_bytes": self.builder_reclaimable_bytes,
            "builder_reclaimable_human": StatusFormatters.bytes(
                self.builder_reclaimable_bytes
            ),
        }
