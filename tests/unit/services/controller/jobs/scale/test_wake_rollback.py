"""Failed scale wake rolls the started chain back to zero."""

from pathlib import Path
from unittest.mock import MagicMock, patch

from raft.core.core.errors.cta import OperatorError
from raft.core.core.models.app import App
from raft.core.core.models.scaling_spec import ScalingSpec
from raft.services.controller.jobs.scale import Scaler

from tests.unit.base import AppliedInventory
from tests.unit.services.controller.jobs.scale.base import ScalerTestCase

_IMAGE = "ghcr.io/example/demo-api"


class TestScalerWakeRollback(ScalerTestCase):
    def test_parent_start_failure_restops_costop_dep(self, tmp_path: Path) -> None:
        _home, docker, scaler = self.dep_scaler(tmp_path)
        self._wire_dep_then_parent_fail(docker)
        scaler.store.mark_scaled_to_zero("api")
        scaler.store.mark_scaled_to_zero(self.APP)
        with self.with_scale_locks():
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is False
        self._assert_costop_restopped(scaler, docker)

    def test_reload_failure_restops_parent(self, tmp_path: Path) -> None:
        scaler, docker = self.scaler(tmp_path)
        docker.service_runtime.side_effect = [
            ("exited", "none"),
            ("running", "healthy"),
        ]
        docker.reload_router_nginx.side_effect = OperatorError(
            "reload", has_fix=False
        )
        scaler.store.mark_scaled_to_zero(self.APP)
        with self.with_scale_locks():
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is False
        docker.stop_service.assert_called_with(self.APP)
        assert scaler.store.is_scaled_to_zero(self.APP)

    def test_opt_out_dep_stays_up_when_parent_wake_fails(self, tmp_path: Path) -> None:
        _home, docker, scaler = self._opt_out_scaler(tmp_path)
        self._wire_dep_then_parent_fail(docker)
        scaler.store.mark_scaled_to_zero(self.APP)
        with self.with_scale_locks():
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is False
        assert [c.args[0] for c in docker.stop_service.call_args_list] == [self.APP]
        assert scaler.store.is_scaled_to_zero(self.APP)
        assert not scaler.store.is_scaled_to_zero("sidecar")

    def test_missing_docker_image_pull_failure_skips_start(
        self, tmp_path: Path
    ) -> None:
        scaler, docker = self._docker_scaler(tmp_path)
        docker.image_present.return_value = False
        docker.prepare_pulled_image.side_effect = OperatorError(
            "unauthorized", has_fix=False
        )
        scaler.store.mark_scaled_to_zero(self.APP)
        with self.with_scale_locks():
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is False
        docker.start_service.assert_not_called()
        docker.prepare_pulled_image.assert_called_once()

    def test_missing_docker_image_is_pulled_before_start(
        self, tmp_path: Path
    ) -> None:
        scaler, docker = self._docker_scaler(tmp_path)
        self._wire_successful_wake(docker)
        docker.image_present.return_value = False
        scaler.store.mark_scaled_to_zero(self.APP)
        with self.with_scale_locks():
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is True
        docker.prepare_pulled_image.assert_called_once()
        docker.start_service.assert_called_once_with(self.APP)

    def test_present_docker_image_skips_pull(self, tmp_path: Path) -> None:
        scaler, docker = self._docker_scaler(tmp_path)
        docker.image_present.return_value = True
        docker.service_runtime.return_value = ("running", "healthy")
        docker.router_serves_host.return_value = True
        scaler.store.mark_scaled_to_zero(self.APP)
        with self.with_scale_locks():
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is True
        docker.prepare_pulled_image.assert_not_called()

    def test_wake_pull_unknown_chain_app(self, tmp_path: Path) -> None:
        scaler, docker = self.scaler(tmp_path)
        scaler.store.mark_scaled_to_zero(self.APP)
        with self.with_scale_locks(), patch.object(
            scaler._wake._images, "_app", return_value=None
        ):
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is False
        docker.start_service.assert_not_called()

    def test_wake_pull_bad_pin(self, tmp_path: Path) -> None:
        scaler, docker = self._docker_scaler(tmp_path)
        scaler.store.mark_scaled_to_zero(self.APP)
        pin = property(lambda _self: (_ for _ in ()).throw(ValueError("empty")))
        with self.with_scale_locks(), patch.object(App, "compose_pin_image", pin):
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is False
        docker.start_service.assert_not_called()

    def test_docker_source_without_image_skips_pull(self, tmp_path: Path) -> None:
        scaler, docker = self.scaler(tmp_path)
        app = App(
            name=self.APP,
            public_host="web.test",
            source="docker",
            path="services/web/checkout",
        )
        docker.service_runtime.return_value = ("running", "healthy")
        docker.router_serves_host.return_value = True
        scaler.store.mark_scaled_to_zero(self.APP)
        with self.with_scale_locks(), patch.object(
            scaler._wake._images, "_app", return_value=app
        ):
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is True
        docker.prepare_pulled_image.assert_not_called()

    def test_rollback_marks_zero_when_parent_compose_missing(
        self, tmp_path: Path
    ) -> None:
        _home, docker, scaler = self.dep_scaler(tmp_path)
        scaler.store.clear_scaled_to_zero("api")
        with patch.object(scaler._deps, "compose_id", return_value=None):
            scaler._wake._rollback.rollback(self.APP)
        docker.stop_service.assert_not_called()
        assert scaler.store.is_scaled_to_zero("api")

    def test_rollback_depends_error_still_stops_parent(self, tmp_path: Path) -> None:
        scaler, docker = self.scaler(tmp_path)
        with patch.object(scaler._deps, "costop_deps", return_value=None):
            scaler._wake._rollback.rollback(self.APP)
        docker.stop_service.assert_called_once_with(self.APP)

    def test_failed_wake_keeps_wake_request(self, tmp_path: Path) -> None:
        scaler, docker = self.scaler(tmp_path)
        docker.service_runtime.return_value = ("exited", "none")
        docker.start_service.side_effect = OperatorError("boom", has_fix=False)
        scaler.store.mark_scaled_to_zero(self.APP)
        wake_id = scaler.store.request_wake(self.APP, now=1.0)
        with self.with_scale_locks():
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is False
        state = scaler.store.load(self.APP)
        assert state.wake_id == wake_id
        assert state.wake_requested_at == 1.0

    def test_wake_lock_error_returns_false(self, tmp_path: Path) -> None:
        scaler, _docker = self.scaler(tmp_path)
        scaler.store.mark_scaled_to_zero(self.APP)
        with patch(
            "raft.services.controller.jobs.scale.wake.AppsAndStackLocks",
            side_effect=OperatorError("lock", has_fix=False),
        ):
            assert scaler.wake_now(self.APP, ScalingSpec(10, 30, 5), now=1.0) is False

    def test_wake_images_missing_app(self, tmp_path: Path) -> None:
        scaler, _docker = self.scaler(tmp_path)
        assert scaler._wake._images.ensure_chain(("ghost",), progress_app=self.APP) is False

    def test_rollback_stop_error_is_logged(self, tmp_path: Path) -> None:
        scaler, docker = self.scaler(tmp_path)
        docker.stop_service.side_effect = OperatorError("stop", has_fix=False)
        scaler._wake._rollback.rollback(self.APP)
        docker.stop_service.assert_called_once_with(self.APP)

    @staticmethod
    def _wire_dep_then_parent_fail(docker: MagicMock) -> None:
        docker.service_runtime.side_effect = [
            ("exited", "none"),
            ("running", "healthy"),
            ("exited", "none"),
        ]
        docker.start_service.side_effect = [
            None,
            OperatorError("boom", has_fix=False),
        ]

    @staticmethod
    def _wire_successful_wake(docker: MagicMock) -> None:
        docker.service_runtime.side_effect = [
            ("exited", "none"),
            ("running", "healthy"),
        ]
        docker.router_serves_host.return_value = True

    def _assert_costop_restopped(self, scaler: Scaler, docker: MagicMock) -> None:
        assert [c.args[0] for c in docker.stop_service.call_args_list] == [
            self.APP,
            "api",
        ]
        assert scaler.store.is_scaled_to_zero(self.APP)
        assert scaler.store.is_scaled_to_zero("api")

    def _docker_scaler(self, tmp_path: Path):
        home = self.raft_home(tmp_path)
        AppliedInventory.write_applied_app(
            home,
            self.APP,
            source="docker",
            image=_IMAGE,
            ref="abc123",
            extra=self.scaling_extra(),
        )
        docker = MagicMock()
        return Scaler(home, docker), docker

    def _opt_out_scaler(self, tmp_path: Path):
        home = self.raft_home(tmp_path)
        AppliedInventory.write_applied_app(home, "sidecar")
        AppliedInventory.write_applied_app(
            home,
            self.APP,
            extra={
                **self.scaling_extra(),
                "dependsOn": [{"name": "sidecar", "scaleWithParent": False}],
            },
        )
        docker = MagicMock()
        return home, docker, Scaler(home, docker)
