"""Parse ``docker system df`` reclaimable sizes for purge preview."""

from dataclasses import dataclass
from typing import Dict, Optional

from ..host.docker_stats import DockerStatsText


@dataclass(frozen=True)
class DockerDiskUsage:
    """Sizes from one ``docker system df`` snapshot."""

    images_size_bytes: int = 0
    images_reclaimable_bytes: int = 0
    builder_size_bytes: int = 0
    builder_reclaimable_bytes: int = 0

    @property
    def purge_reclaimable_bytes(self) -> int:
        """Bytes ``raft purge`` can free (unused images + build cache)."""
        return self.images_reclaimable_bytes + self.builder_reclaimable_bytes


class DockerSystemDf:
    """Parse table output from ``docker system df``."""

    @classmethod
    def parse(cls, text: str) -> DockerDiskUsage:
        rows = cls._rows(text)
        images = rows.get("images", (0, 0))
        builder = rows.get("build cache", (0, 0))
        return DockerDiskUsage(
            images_size_bytes=images[0],
            images_reclaimable_bytes=images[1],
            builder_size_bytes=builder[0],
            builder_reclaimable_bytes=builder[1],
        )

    @classmethod
    def _rows(cls, text: str) -> Dict[str, tuple[int, int]]:
        out: Dict[str, tuple[int, int]] = {}
        for line in (text or "").splitlines():
            parsed = cls._parse_line(line)
            if parsed is not None:
                out[parsed[0]] = (parsed[1], parsed[2])
        return out

    @classmethod
    def _parse_line(cls, line: str) -> Optional[tuple[str, int, int]]:
        parts = line.split()
        if len(parts) < 5 or parts[0].lower() == "type":
            return None
        # TYPE may be two tokens ("Build Cache"); SIZE/RECLAIMABLE shift right.
        if len(parts) >= 6 and parts[0].lower() == "build" and parts[1].lower() == "cache":
            kind, size_i, reclaim_i = "build cache", 4, 5
        elif (
            len(parts) >= 6
            and parts[0].lower() == "local"
            and parts[1].lower() == "volumes"
        ):
            kind, size_i, reclaim_i = "local volumes", 4, 5
        else:
            kind, size_i, reclaim_i = parts[0].lower(), 3, 4
        size = DockerStatsText.parse_size(parts[size_i]) or 0
        reclaim = DockerStatsText.parse_size(parts[reclaim_i]) or 0
        return (kind, size, reclaim)
