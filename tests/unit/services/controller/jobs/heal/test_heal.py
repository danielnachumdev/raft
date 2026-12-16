"""Controller heal loop (Compose restart + escalate to redeploy)."""

from pathlib import Path
from unittest.mock import MagicMock, patch

from raft.core.core.config.settings.types import HealingConfig
from raft.services.controller.jobs.heal import Healer
from raft.core.core.models.state.manual_stop_store import ManualStopStore
from raft.core.core.models.state.redeploying_store import RedeployingStore
from raft.core.core.models.state.scaling_store import ScalingStore
from raft.core.core.errors.cta import OperatorError

from tests.unit.services.controller.base import ControllerTestCase


class TestNeedsHeal:
    def test_cases(self) -> None:
        assert Healer.needs_heal("exited", "none")
        assert Healer.needs_heal("dead", "none")
        assert Healer.needs_heal("missing", "none")
        assert Healer.needs_heal("running", "unhealthy")
        assert not Healer.needs_heal("running", "healthy")
        assert not Healer.needs_heal("running", "none")
        assert not Healer.needs_heal("running", "starting")
        assert not Healer.needs_heal("restarting", "none")


class TestHealer(ControllerTestCase):
    def test_keeps_injected_notifier(self, tmp_path: Path) -> None:
        notifier = MagicMock()
        healer = Healer(
            self.raft_home(tmp_path),
            HealingConfig(enabled=False),
            MagicMock(),
            notifier=notifier,
        )
        assert healer.notifier is notifier

    def test_disabled_skips(self, tmp_path: Path) -> None:
        docker = MagicMock()
        Healer(self.raft_home(tmp_path), HealingConfig(enabled=False), docker).tick()
        docker.compose_service_status.assert_not_called()

    def test_counts_then_restarts_unhealthy(self, tmp_path: Path) -> None:
        cfg = HealingConfig(enabled=True, fail_threshold=2, cooldown_seconds=0, max_restarts=5)
        healer, docker, _ = self.unhealthy_healer(tmp_path, cfg)
        with self.with_heal_locks():
            healer.tick(now=1.0)
            docker.restart_service.assert_not_called()
            healer.tick(now=2.0)
            docker.restart_service.assert_called_once_with(self.APP)
        assert docker.compose_service_status.call_count == 2

    def test_start_when_exited(self, tmp_path: Path) -> None:
        home = self.applied_home(tmp_path)
        docker = self.mock_docker("exited", "none")
        cfg = HealingConfig(enabled=True, fail_threshold=1, cooldown_seconds=0, max_restarts=3)
        with self.with_heal_locks():
            Healer(home, cfg, docker).tick(now=1.0)
            docker.start_service.assert_called_once_with(self.APP)

    def test_cooldown_and_escalate_after_max(self, tmp_path: Path) -> None:
        cfg = HealingConfig(
            enabled=True,
            fail_threshold=1,
            cooldown_seconds=30,
            max_restarts=2,
            escalate_after_restarts=2,
        )
        healer, docker, deploy = self.unhealthy_healer(tmp_path, cfg, deploy=MagicMock())
        with self.with_heal_locks():
            self._run_cooldown_escalate(healer, docker, deploy)

    def _run_cooldown_escalate(self, healer, docker, deploy) -> None:
        healer.tick(now=10.0)
        assert docker.restart_service.call_count == 1
        healer.tick(now=15.0)  # cooldown
        assert docker.restart_service.call_count == 1
        healer.tick(now=50.0)  # second restart
        assert docker.restart_service.call_count == 2
        healer.tick(now=100.0)  # escalate to redeploy
        deploy.assert_called_once_with(self.APP)
        assert healer.escalate_counts[self.APP] == 1
        healer.tick(now=200.0)  # give up after escalate
        assert deploy.call_count == 1

    def test_escalate_after_restarts_before_max(self, tmp_path: Path) -> None:
        cfg = HealingConfig(
            enabled=True,
            fail_threshold=1,
            cooldown_seconds=0,
            max_restarts=5,
            escalate_after_restarts=2,
        )
        healer, docker, deploy = self.unhealthy_healer(tmp_path, cfg, deploy=MagicMock())
        with self.with_heal_locks():
            healer.tick(now=1.0)
            healer.tick(now=2.0)
            assert docker.restart_service.call_count == 2
            healer.tick(now=3.0)
            deploy.assert_called_once_with(self.APP)
            assert docker.restart_service.call_count == 2

    def test_escalate_uses_orchestrator_by_default(self, tmp_path: Path) -> None:
        cfg = HealingConfig(
            enabled=True,
            fail_threshold=1,
            cooldown_seconds=0,
            max_restarts=1,
            escalate_after_restarts=1,
        )
        healer, _, _ = self.unhealthy_healer(tmp_path, cfg)
        with self.with_heal_locks():
            with patch("raft.services.controller.jobs.heal.heal.Orchestrator") as orch_cls:
                orch = orch_cls.return_value
                healer.tick(now=1.0)
                healer.tick(now=2.0)
                orch.ensure_app_deployed.assert_called_once_with(self.APP)

    def test_escalate_operator_error(self, tmp_path: Path) -> None:
        deploy = MagicMock(side_effect=OperatorError("boom", has_fix=False))
        cfg = HealingConfig(
            enabled=True,
            fail_threshold=1,
            cooldown_seconds=0,
            max_restarts=1,
            escalate_after_restarts=1,
        )
        healer, _, _ = self.unhealthy_healer(tmp_path, cfg, deploy=deploy)
        with self.with_heal_locks():
            healer.tick(now=1.0)
            healer.tick(now=2.0)
        assert healer.escalate_counts.get(self.APP, 0) == 0

    def test_clear_on_healthy(self, tmp_path: Path) -> None:
        home = self.applied_home(tmp_path)
        docker = self.mock_docker("running", "healthy")
        cfg = HealingConfig(enabled=True, fail_threshold=3)
        healer = Healer(home, cfg, docker)
        healer.tick(now=0.5)
        healer.fail_counts[self.APP] = 2
        healer.tick(now=1.0)
        assert self.APP not in healer.fail_counts

    def test_skips_scaled_to_zero(self, tmp_path: Path) -> None:
        home = self.applied_home(tmp_path)
        ScalingStore(home).mark_scaled_to_zero(self.APP)
        docker = self.mock_docker("exited", "none")
        Healer(home, HealingConfig(enabled=True, fail_threshold=1), docker).tick(now=1.0)
        docker.compose_service_status.assert_called_once()
        docker.start_service.assert_not_called()

    def test_skips_manual_stop(self, tmp_path: Path) -> None:
        home = self.applied_home(tmp_path)
        ManualStopStore(home).mark(self.APP)
        docker = self.mock_docker("exited", "none")
        Healer(home, HealingConfig(enabled=True, fail_threshold=1), docker).tick(now=1.0)
        docker.start_service.assert_not_called()

    def test_skips_redeploying(self, tmp_path: Path) -> None:
        home = self.applied_home(tmp_path)
        RedeployingStore(home).mark(self.APP)
        docker = self.mock_docker("exited", "none")
        Healer(home, HealingConfig(enabled=True, fail_threshold=1), docker).tick(now=1.0)
        docker.start_service.assert_not_called()

    def test_ignores_non_heal_status(self, tmp_path: Path) -> None:
        home = self.applied_home(tmp_path)
        docker = self.mock_docker("restarting", "none")
        Healer(home, HealingConfig(enabled=True, fail_threshold=1), docker).tick(now=1.0)
        docker.restart_service.assert_not_called()
        docker.start_service.assert_not_called()

    def test_restart_operator_error(self, tmp_path: Path) -> None:
        cfg = HealingConfig(enabled=True, fail_threshold=1, cooldown_seconds=0)
        healer, docker, _ = self.unhealthy_healer(tmp_path, cfg)
        docker.restart_service.side_effect = OperatorError("boom", has_fix=False)
        with self.with_heal_locks():
            healer.tick(now=1.0)
        assert healer.restart_counts.get(self.APP, 0) == 0

    def test_nudge_on_needs_heal_once(self, tmp_path: Path) -> None:
        nudge = MagicMock()
        cfg = HealingConfig(enabled=True, fail_threshold=5, cooldown_seconds=0)
        healer, _, _ = self.unhealthy_healer(tmp_path, cfg)
        healer.on_needs_heal = nudge
        healer.tick(now=1.0)
        nudge.assert_called_once_with()

    def test_nudge_not_called_when_healthy(self, tmp_path: Path) -> None:
        nudge = MagicMock()
        home = self.applied_home(tmp_path)
        docker = self.mock_docker("running", "healthy")
        Healer(home, HealingConfig(enabled=True), docker, on_needs_heal=nudge).tick(
            now=1.0
        )
        nudge.assert_not_called()

    def test_nudge_not_called_when_disabled(self, tmp_path: Path) -> None:
        nudge = MagicMock()
        Healer(
            self.raft_home(tmp_path),
            HealingConfig(enabled=False),
            MagicMock(),
            on_needs_heal=nudge,
        ).tick()
        nudge.assert_not_called()

    def test_nudge_not_called_scaled_to_zero(self, tmp_path: Path) -> None:
        nudge = MagicMock()
        home = self.applied_home(tmp_path)
        ScalingStore(home).mark_scaled_to_zero(self.APP)
        Healer(
            home,
            HealingConfig(enabled=True, fail_threshold=1),
            self.mock_docker("exited", "none"),
            on_needs_heal=nudge,
        ).tick(now=1.0)
        nudge.assert_not_called()
