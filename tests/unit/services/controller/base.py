"""Shared controller test helpers (locks, applied home, scaling extras)."""

from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Optional
from unittest.mock import MagicMock, patch

from raft.core.core.config.paths import RaftHomeBootstrap
from raft.core.core.config.settings.types import HealingConfig
from raft.core.platform.adapters.docker.compose_status import ComposeStatusTable
from raft.services.controller.jobs.heal import Healer

from tests.unit.base import AppliedInventory

LOCKS_HEAL = "raft.services.controller.jobs.heal.heal.AppAndStackLocks"
LOCKS_SCALE_APPS = "raft.services.controller.jobs.scale.wake.AppsAndStackLocks"
LOCKS_SCALE_DEPS = "raft.services.controller.jobs.scale.depends.AppsAndStackLocks"


class ControllerTestCase:
    """Declarative home + mocked flock for heal/scale unit tests."""

    APP = "web"

    def raft_home(self, tmp_path: Path) -> Path:
        return RaftHomeBootstrap().ensure(tmp_path / "home")

    def applied_home(self, tmp_path: Path, **write_kwargs: Any) -> Path:
        home = self.raft_home(tmp_path)
        AppliedInventory.write_applied_app(home, self.APP, **write_kwargs)
        return home

    @staticmethod
    def scaling_extra() -> dict:
        return {
            "scaling": {
                "idleSeconds": 10,
                "wakeTimeoutSeconds": 30,
                "minUpSeconds": 5,
            }
        }

    @staticmethod
    @contextmanager
    def patched_locks(target: str) -> Iterator[MagicMock]:
        with patch(target) as locks:
            locks.return_value.__enter__ = MagicMock(return_value=None)
            locks.return_value.__exit__ = MagicMock(return_value=False)
            yield locks

    def with_heal_locks(self):
        return self.patched_locks(LOCKS_HEAL)

    def with_scale_locks(self):
        return self._patched_scale_locks()

    @contextmanager
    def _patched_scale_locks(self) -> Iterator[MagicMock]:
        with self.patched_locks(LOCKS_SCALE_APPS) as wake:
            with self.patched_locks(LOCKS_SCALE_DEPS) as idle:
                yield wake or idle

    def status_table(self, status: str, health: str) -> ComposeStatusTable:
        """One-app ``compose ps`` table for heal tick mocks."""
        return ComposeStatusTable.from_runtime_map({self.APP: (status, health)})

    def mock_docker(self, status: str = "running", health: str = "unhealthy"):
        docker = MagicMock()
        docker.compose_service_status.return_value = self.status_table(
            status, health
        )
        return docker

    def unhealthy_healer(
        self,
        tmp_path: Path,
        cfg: HealingConfig,
        *,
        deploy: Optional[Any] = None,
    ):
        home = self.applied_home(tmp_path)
        docker = self.mock_docker("running", "unhealthy")
        return Healer(home, cfg, docker, deploy=deploy), docker, deploy
