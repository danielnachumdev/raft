"""Docker Compose helpers for the compose stack."""

import logging
from typing import Optional, Sequence

from raft.core.core.errors.checked import CheckedCommands
from raft.core.core.errors.cta import OperatorError

from raft.core.core.models.app import App
from raft.core.core.models.stack import Stack
from ..shell import Shell
from .compose_diagnostics import DIAG_LOG_TAIL, DIAG_MAX_LINES, ComposeDiagnostics
from .compose_lifecycle import DockerComposeLifecycle
from .compose_status import ComposeStatusTable
from .edge import DockerEdge
from .images import DockerImages
from .inspect import DockerInspect

_PS_FORMAT = "{{.Service}} {{.State}} {{.Health}}"

logger = logging.getLogger(__name__)


class DockerStack(DockerComposeLifecycle, DockerInspect, DockerImages, DockerEdge):
    def __init__(self, stack: Stack, shell: Shell) -> None:
        self.stack = stack
        self.sh = shell
        self._diagnostics = ComposeDiagnostics(stack, shell, self)
        self._init_cid_cache()

    def compose_service_status(self) -> ComposeStatusTable:
        """One ``docker compose ps`` batch: Service / State / Health per service."""
        result = self.sh.compose(
            "ps",
            "--format",
            _PS_FORMAT,
            capture=True,
            check=False,
        )
        stdout = result.stdout or ""
        if result.returncode != 0 and not stdout.strip():
            logger.debug("compose ps batch failed rc=%s", result.returncode)
            return ComposeStatusTable({})
        return ComposeStatusTable.from_ps_stdout(stdout)

    def running_services(self) -> list[str]:
        """Return compose services that are currently running.

        Uses one batch ``compose ps`` (not per-service ``ps -q``). Services absent
        from the project simply do not appear — same as a non-running result.
        """
        running = self.compose_service_status().running_names(self.stack.core_services)
        logger.debug("running services: %s", running)
        return running

    def recreate_router(self) -> None:
        logger.info("force-recreate router")
        self._drain_compose(self.stack.router)
        CheckedCommands.run_compose(
            self.sh,
            ("up", "-d", "--no-deps", "--force-recreate", self.stack.router),
            action="recreate router",
            stream=True,
        )
        self.invalidate_service_cid_cache()

    def redeploy_gate(self) -> None:
        logger.info("force-recreate gate (published edge ports)")
        self._drain_compose(self.stack.gate)
        CheckedCommands.run_compose(
            self.sh,
            ("up", "-d", "--no-deps", "--force-recreate", self.stack.gate),
            action="redeploy gate",
            hint="after edge port changes in ~/.raft/host/settings.yaml",
            stream=True,
        )
        self.invalidate_service_cid_cache()

    def rebuild_service(self, service: str) -> None:
        """``compose build --pull`` then recreate without a second build.

        Split from ``up --build`` so registry ``FROM`` tags (e.g. ``:latest``)
        are refreshed the same way as :meth:`build_services`, and so callers can
        prepare the image while an old container is still serving.
        """
        logger.info("rebuild service %s", service)
        self.build_services((service,))
        self.recreate_service(service)

    def recreate_pulled_service(self, app: App, *, pull_ref: str) -> None:
        pin = app.compose_pin_image
        logger.info(
            "pull %s then recreate compose service %s (pin %s)",
            pull_ref,
            app.compose_id,
            pin,
        )
        # Cold/ensure paths may skip pull when the pin ref is already local.
        self._pull_and_tag(app, pull_ref=pull_ref, pin=pin, always=False)
        self.recreate_service(app.compose_id)

    def prepare_pulled_image(self, app: App, *, pull_ref: str) -> None:
        """Always pull ``pull_ref`` and retag to the compose pin (no bounce)."""
        pin = app.compose_pin_image
        logger.info("prepare pulled image %s (pin %s)", pull_ref, pin)
        self._pull_and_tag(app, pull_ref=pull_ref, pin=pin, always=True)

    def recreate_service(self, compose_id: str) -> None:
        """Force-recreate a compose unit from the already-built/pinned image."""
        self._drain_compose(compose_id)
        try:
            CheckedCommands.run_compose(
                self.sh,
                (
                    "up",
                    "-d",
                    "--no-deps",
                    "--no-build",
                    "--force-recreate",
                    compose_id,
                ),
                action=f"recreate service {compose_id}",
                stream=True,
            )
        except OperatorError as exc:
            raise self.enrich_compose_failure(exc, services=(compose_id,)) from exc
        self.invalidate_service_cid_cache()

    def _drain_compose(self, compose_id: str) -> None:
        from raft.core.observe.ops.logs.hooks import ServiceLogsHooks

        ServiceLogsHooks.before_compose_recreate(self.stack, compose_id, self)

    def _pull_and_tag(
        self, app: App, *, pull_ref: str, pin: str, always: bool = False
    ) -> None:
        self._pull_image(app, pull_ref, always=always)
        if pull_ref != pin:
            CheckedCommands.run_docker(
                self.sh,
                ("tag", pull_ref, pin),
                action=f"tag {pull_ref} as {pin}",
            )

    def _pull_image(self, app: App, pull_ref: str, *, always: bool = False) -> None:
        if not always and self.image_present(pull_ref):
            logger.info("image %s already present; skip pull", pull_ref)
            return
        result = self.sh.docker("pull", pull_ref, capture=True, check=False)
        if result.returncode == 0:
            return
        detail = (result.stderr or result.stdout or "").strip()
        CheckedCommands.raise_for_docker_pull_failure(
            pull_ref, detail=detail, app=app.name, repo=app.repo
        )

    def restart_service(self, service: str) -> None:
        """Restart a running service (Compose ``restart``)."""
        logger.info("compose restart %s", service)
        try:
            CheckedCommands.run_compose(
                self.sh,
                ("restart", service),
                action=f"restart service {service}",
                stream=True,
            )
        except OperatorError as exc:
            raise self.enrich_compose_failure(exc, services=(service,)) from exc
        self.invalidate_service_cid_cache()

    def stop_service(self, service: str) -> None:
        """Stop a service without removing it (Compose ``stop``)."""
        logger.info("compose stop %s", service)
        try:
            CheckedCommands.run_compose(
                self.sh,
                ("stop", service),
                action=f"stop service {service}",
                stream=True,
            )
        except OperatorError as exc:
            raise self.enrich_compose_failure(exc, services=(service,)) from exc
        self.invalidate_service_cid_cache()

    def start_service(self, service: str, *, build: bool = False) -> None:
        """Start / ensure a service is up (Compose ``up -d --no-deps``).

        Default skips rebuild (``--no-build``). Pass ``build=True`` for ``--build``.
        """
        flag = "--build" if build else "--no-build"
        logger.info("compose up -d --no-deps %s %s", flag, service)
        try:
            CheckedCommands.run_compose(
                self.sh,
                ("up", "-d", "--no-deps", flag, service),
                action=f"start service {service}",
                stream=True,
            )
        except OperatorError as exc:
            raise self.enrich_compose_failure(exc, services=(service,)) from exc
        self.invalidate_service_cid_cache()

    def remove_container(self, name: str) -> None:
        logger.debug("remove container %s", name)
        from raft.core.observe.ops.logs.hooks import ServiceLogsHooks

        ServiceLogsHooks.before_container_remove(self.stack, name, self)
        self.sh.docker("rm", "-f", name, check=False, capture=True)
        self.invalidate_service_cid_cache()

    def container_logs_since(self, name: str, *, since: str = "", **bounds) -> str:
        """Timestamped ``docker logs`` for shipper / final drain (bounded)."""
        return self._diagnostics.container_logs_since(name, since=since, **bounds)

    def run_tmp(
        self,
        *,
        name: str,
        alias: str,
        image: str,
        network: str,
        env_file: Optional[str] = None,
    ) -> None:
        logger.info("run tmp container name=%s alias=%s image=%s", name, alias, image)
        self.remove_container(name)
        args = self._tmp_run_args(name, alias, image, network, env_file)
        CheckedCommands.run_docker(
            self.sh,
            tuple(args),
            action=f"start cutover tmp container {name}",
            hint="raft doctor; docker compose ps",
        )

    @staticmethod
    def _tmp_run_args(
        name: str,
        alias: str,
        image: str,
        network: str,
        env_file: Optional[str],
    ) -> list[str]:
        args: list[str] = [
            "run",
            "-d",
            "--name",
            name,
            "--network",
            network,
            "--network-alias",
            alias,
            "--restart",
            "no",
        ]
        if env_file:
            args.extend(["--env-file", env_file])
        args.append(image)
        return args

    def compose_logs(self, *services: str, tail: int = DIAG_LOG_TAIL) -> str:
        """Tail recent Compose logs for ``services`` (declarative log relay)."""
        return self._diagnostics.compose_logs(*services, tail=tail)

    def follow_compose_logs(self, *services: str, tail: int = DIAG_LOG_TAIL) -> None:
        """Stream Compose logs to the terminal until Ctrl+C (or compose exits)."""
        return self._diagnostics.follow_compose_logs(*services, tail=tail)

    def iter_follow_compose_logs(self, *services: str, tail: int = DIAG_LOG_TAIL):
        """Yield Compose follow lines (shared by CLI ``-f`` and serve SSE)."""
        return self._diagnostics.iter_follow_compose_logs(*services, tail=tail)

    def container_logs(self, name: str, *, tail: int = DIAG_LOG_TAIL) -> str:
        """Tail logs for a named container (e.g. cutover ``_tmp``)."""
        return self._diagnostics.container_logs(name, tail=tail)

    def service_health_summary(self, service: str) -> str:
        """Short status/health (+ last healthcheck output when present)."""
        return self._diagnostics.service_health_summary(service)

    def not_ready_services(self, services: Optional[list[str]] = None) -> list[str]:
        """Compose services that are missing, exited, or unhealthy."""
        return self._diagnostics.not_ready_services(services)

    def diagnostics_for(
        self,
        *services: str,
        containers: Sequence[str] = (),
        tail: int = DIAG_LOG_TAIL,
        max_lines: int = DIAG_MAX_LINES,
    ) -> str:
        """Readable log/health blocks for Compose services and/or containers."""
        return self._diagnostics.diagnostics_for(
            *services, containers=containers, tail=tail, max_lines=max_lines
        )

    def enrich_compose_failure(
        self,
        exc: OperatorError,
        *,
        services: Optional[Sequence[str]] = None,
        detail: str = "",
    ) -> OperatorError:
        """Append recent logs for unhealthy/exited services to a compose CTA."""
        return self._diagnostics.enrich_compose_failure(exc, services=services, detail=detail)
