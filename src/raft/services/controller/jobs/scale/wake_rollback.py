"""Restore scaled-to-zero after an incomplete wake."""

import logging

from raft.core.core.errors.cta import OperatorError

from .depends import ScaleDepends

__all__ = ["ScaleWakeRollback"]

logger = logging.getLogger(__name__)


class ScaleWakeRollback:
    """Stop the parent and co-stop deps when a wake does not finish."""

    def __init__(self, deps: ScaleDepends) -> None:
        self._deps = deps

    def rollback(self, name: str) -> None:
        costop = self._deps.costop_deps(name)
        if costop is None:
            costop = ()
        logger.info("scale wake rollback app=%s", name)
        self._restop(name, costop)

    def _restop(self, name: str, costop: tuple) -> None:
        try:
            self._deps.restop_chain(name, costop)
        except OperatorError as exc:
            logger.error("scale wake rollback failed app=%s: %s", name, exc)
