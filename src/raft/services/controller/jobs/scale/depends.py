"""dependsOn helpers for Scaler idle co-stop and wake start order."""

import logging
from pathlib import Path
from typing import Callable, Dict, Optional, Tuple

from raft.core.platform.adapters.docker import DockerStack
from raft.core.platform.adapters.nginx import NginxUpstreams
from raft.core.core.errors.cta import OperatorError
from raft.core.core.models.app import App
from raft.core.core.models.app_document import AppDocument
from raft.core.core.models.depends import AppDependsGraph, DependsOnError, DependsOnSpec
from raft.core.core.models.state.graph_event_kinds import SCALING_ACTION_IDLE_STOP
from raft.core.core.models.state.graph_event_store import GraphEventStore
from raft.core.core.models.manifest import AppSpec
from raft.core.core.models.registry import AppRegistry
from raft.core.core.models.state.scaling_store import ScalingStore
from raft.core.core.models.stack import Stack
from raft.core.platform.locking import AppsAndStackLocks

__all__ = ["ScaleDepends"]

logger = logging.getLogger(__name__)

SleepFn = Callable[[float], None]
_WAKE_POLL_SECONDS = 0.5


class ScaleDepends:
    """Resolve dependsOn graphs; idle-stop co-deps; start wake chains."""

    def __init__(
        self,
        home: Path,
        docker: DockerStack,
        store: ScalingStore,
        *,
        clock: Callable[[], float],
        sleep: SleepFn,
    ) -> None:
        self.home = home
        self.docker = docker
        self.store = store
        self._clock = clock
        self._sleep = sleep

    def idle_stop(self, name: str, compose_id: str) -> None:
        costop = self.costop_deps(name)
        if costop is None:
            return
        # Reverse of wake start order: stop the scaled parent first, then co-deps.
        order = (name,) + tuple(reversed(costop))
        logger.info("scale idle-stop app=%s chain=%s", name, ",".join(order))
        try:
            with AppsAndStackLocks(self.home, order):
                self._stop_scaled_chain(order, parent=name, parent_compose=compose_id)
        except OperatorError as exc:
            logger.error("scale idle-stop failed app=%s: %s", name, exc)
            return
        self._record_idle_stop_event(name, compose_id)
        logger.info("scale idle-stop ok app=%s", name)

    def costop_deps(self, name: str) -> Optional[Tuple[str, ...]]:
        try:
            return AppDependsGraph(self.depends_edges()).costop_before(name)
        except DependsOnError as exc:
            logger.error("scale idle-stop dependsOn app=%s: %s", name, exc)
            return None

    def wake_chain(self, name: str) -> Optional[Tuple[str, ...]]:
        try:
            return AppDependsGraph(self.depends_edges()).wake_chain(name)
        except DependsOnError as exc:
            logger.error("scale wake dependsOn app=%s: %s", name, exc)
            return None

    def depends_edges(self) -> Dict[str, Tuple[DependsOnSpec, ...]]:
        edges: Dict[str, Tuple[DependsOnSpec, ...]] = {}
        for app in Stack.load_apps(self.home).apps:
            spec = self.load_spec(app.name)
            edges[app.name] = () if spec is None else spec.depends_on
        return edges

    def restop_chain(self, name: str, costop: Tuple[str, ...]) -> None:
        """Stop a failed wake chain without clearing the parent wake request."""
        self._stop_named(name)
        for dep in reversed(costop):
            self._stop_named(dep)
            self.store.mark_scaled_to_zero(dep)
        self._park_upstreams((name,) + tuple(costop))

    def _stop_named(self, name: str) -> None:
        compose_id = self.compose_id(name)
        if compose_id is not None:
            self.docker.stop_service(compose_id)

    def start_chain(self, chain: Tuple[str, ...], deadline: float) -> bool:
        deps = chain[:-1]
        root = chain[-1]
        for dep_name in deps:
            if not self._start_named(dep_name, deadline, progress_app=root):
                return False
            self.store.clear_scaled_to_zero(dep_name)
        if not self._start_named(root, deadline, progress_app=root):
            return False
        self._restore_upstreams(chain)
        return True

    def load_spec(self, name: str) -> Optional[AppSpec]:
        path = AppRegistry(self.home).path_for(name)
        if not path.is_file():
            return None
        try:
            _, spec = AppDocument.load(path, expect_name=name)
        except (OSError, ValueError, OperatorError):
            return None
        return spec

    def compose_id(self, name: str) -> Optional[str]:
        for app in Stack.load_apps(self.home).apps:
            if app.name == name:
                return app.compose_id
        return None

    def _record_idle_stop_event(self, name: str, compose_id: str) -> None:
        try:
            GraphEventStore(self.home).record_scaling(
                service=compose_id,
                app=name,
                action=SCALING_ACTION_IDLE_STOP,
            )
        except OSError:
            # Idle-stop must still succeed if events FS is RO (stale mounts).
            logger.warning(
                "graph event idle-stop record failed app=%s", name, exc_info=True
            )

    def _stop_scaled_chain(
        self,
        order: Tuple[str, ...],
        *,
        parent: str,
        parent_compose: str,
    ) -> None:
        for dep in order:
            compose_id = parent_compose if dep == parent else self.compose_id(dep)
            if compose_id is not None:
                self.docker.stop_service(compose_id)
            self.store.mark_scaled_to_zero(dep)
        self._park_upstreams(order)

    def _park_upstreams(self, names: Tuple[str, ...]) -> None:
        """Loopback HTTP upstreams so router nginx -t survives absent DNS names."""
        nginx, by_name = self._nginx_by_name()
        for name in names:
            app = by_name.get(name)
            if app is not None:
                nginx.point_absent(app, reload=False)

    def _restore_upstreams(self, names: Tuple[str, ...]) -> None:
        """Point HTTP upstreams back at Compose hostnames before router reload."""
        nginx, by_name = self._nginx_by_name()
        for name in names:
            app = by_name.get(name)
            if app is not None:
                nginx.point_steady(app, reload=False)

    def _nginx_by_name(self) -> Tuple[NginxUpstreams, Dict[str, App]]:
        stack = Stack.load_apps(self.home)
        by_name = {app.name: app for app in stack.apps}
        return NginxUpstreams(stack, self.docker), by_name

    def _start_named(
        self, name: str, deadline: float, *, progress_app: str
    ) -> bool:
        compose_id = self.compose_id(name)
        if compose_id is None:
            self.store.note_wake_progress(
                progress_app, "unknown_app", service=name
            )
            return False
        return self._ensure_running(
            name, compose_id, deadline, progress_app=progress_app
        )

    def _ensure_running(
        self,
        name: str,
        compose_id: str,
        deadline: float,
        *,
        progress_app: str,
    ) -> bool:
        # Compose health is not a wake gate: start_period reports "starting", and
        # some images fail healthchecks while still serving (router_can_fetch is).
        status, _health = self.docker.service_runtime(compose_id)
        if status == "running":
            return True
        if self._clock() >= deadline:
            self._note_wait_running(progress_app, name, status)
            return False
        self.docker.start_service(compose_id)
        return self._wait_running(
            name, compose_id, deadline, progress_app=progress_app
        )

    def _wait_running(
        self,
        name: str,
        compose_id: str,
        deadline: float,
        *,
        progress_app: str,
    ) -> bool:
        status = "unknown"
        while self._clock() < deadline:
            status, _health = self.docker.service_runtime(compose_id)
            if status == "running":
                return True
            self._sleep(_WAKE_POLL_SECONDS)
        self._note_wait_running(progress_app, name, status)
        return False

    def _note_wait_running(
        self, progress_app: str, service: str, status: str
    ) -> None:
        self.store.note_wake_progress(
            progress_app, "wait_running", service=service, detail=status
        )
