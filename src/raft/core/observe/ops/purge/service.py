"""Purge Docker artifacts unused by the current runtime (`raft purge`)."""

from typing import Optional

from raft.core.platform.adapters.docker.prune import DockerPrune
from raft.core.platform.adapters.shell import Shell
from raft.core.platform.locking import StackLock
from raft.core.core.models.stack import Stack
from raft.core.core.models.state.ops_event_store import OpsEventStore
from raft.core.core.ui import OperatorSay
from ..status.formatters import StatusFormatters
from .result import PurgePreview, PurgeResult


class Purge:
    """Remove unused Docker images and build cache; report reclaim.

    Holds ``stack.lock`` so prune does not race cutover/render. Skips volumes.
    """

    def __init__(
        self,
        stack: Stack,
        *,
        shell: Optional[Shell] = None,
        docker_prune: Optional[DockerPrune] = None,
    ) -> None:
        self.stack = stack
        self._sh = shell or Shell(stack.root)
        self._prune = docker_prune or DockerPrune(self._sh)

    def preview(self) -> PurgePreview:
        """``docker system df`` reclaimable sizes (no lock; read-only)."""
        return PurgePreview.from_usage(self._prune.disk_usage())

    def run(self) -> PurgeResult:
        """Execute purge and print a human reclaim summary."""
        OperatorSay.say("Purging unused Docker images and build cache…", style="info")
        result = self.execute()
        self._report(result)
        return result

    def execute(self) -> PurgeResult:
        """Purge under ``stack.lock``; return reclaim totals (no terminal I/O)."""
        with StackLock(self.stack.root):
            return self._purge_unlocked()

    def _purge_unlocked(self) -> PurgeResult:
        image_bytes = self._prune.unused_images()
        builder_bytes = self._prune.build_cache()
        total = image_bytes + builder_bytes
        result = PurgeResult(
            reclaimed_bytes=total,
            image_bytes=image_bytes,
            builder_bytes=builder_bytes,
        )
        self._record_ops_event(result)
        return result

    def _record_ops_event(self, result: PurgeResult) -> None:
        OpsEventStore(self.stack.root).record_purge(
            reclaimed_bytes=result.reclaimed_bytes,
            image_bytes=result.image_bytes,
            builder_bytes=result.builder_bytes,
        )

    @staticmethod
    def _report(result: PurgeResult) -> None:
        if result.reclaimed_bytes <= 0:
            OperatorSay.say("OK: nothing to reclaim (0B)", style="ok")
            return
        images = StatusFormatters.bytes(result.image_bytes)
        builder = StatusFormatters.bytes(result.builder_bytes)
        OperatorSay.say(
            f"OK: reclaimed {result.reclaimed_human} "
            f"(images {images}, build cache {builder})",
            style="ok",
        )
