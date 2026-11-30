"""Flock for CLI/serve writes to ``host/push/`` subscription + matrix docs."""

from pathlib import Path
from typing import Optional

from .exclusive import ExclusiveLock
from .paths import LockPaths


class PushLock(ExclusiveLock):
    """Serialize push subscription and delivery-matrix document writes."""

    def __init__(self, root: Path, *, timeout: Optional[float] = None) -> None:
        super().__init__(
            LockPaths(root).push(),
            kind="push",
            timeout=timeout,
        )
