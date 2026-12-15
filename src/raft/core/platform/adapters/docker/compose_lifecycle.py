"""Compose up / down / pull / build for the raft stack."""

import logging
from typing import Optional, Sequence

from raft.core.core.errors.checked import CheckedCommands
from raft.core.core.errors.cta import OperatorError

from raft.core.core.models.app import COMPOSE_PROJECT
from raft.core.core.models.stack import Stack
from ..shell import Shell
from .project_cleanup import ComposeProjectCleanup

logger = logging.getLogger(__name__)


class DockerComposeLifecycle:
    """Mixin: stack start/stop and image prepare (pull + build).

    Concrete ``DockerStack`` supplies ``enrich_compose_failure`` /
    ``remove_container`` / ``router_network``.
    """

    stack: Stack
    sh: Shell

    def start_stack(
        self,
        services: Optional[Sequence[str]] = None,
        *,
        build: bool = False,
    ) -> None:
        args = self._start_stack_args(services, build=build)
        logger.info("compose %s", " ".join(args))
        try:
            CheckedCommands.run_compose(
                self.sh,
                args,
                action="bring the stack up",
                stream=True,
            )
        except OperatorError as exc:
            raise self.enrich_compose_failure(exc) from exc
        self.invalidate_service_cid_cache()

    def stop_stack(self) -> None:
        logger.info("compose down --remove-orphans")
        self._ship_logs_before_down()
        CheckedCommands.run_compose(
            self.sh,
            ("down", "--remove-orphans"),
            action="bring the stack down",
            stream=True,
        )
        self.invalidate_service_cid_cache()
        for app in self.stack.apps:
            self.remove_container(app.tmp_container)
        leftover = ComposeProjectCleanup(self.sh).remove_labeled()
        if leftover:
            logger.info("cleared leftover project containers after down: %s", leftover)

    def _ship_logs_before_down(self) -> None:
        """Drain service logs (parallel across services) before compose down.

        Completes (or fails best-effort) before return so ``raft down`` never
        exits with a truncated ship. Containers stay available for ``docker logs``.
        """
        from raft.core.observe.ops.logs.hooks import ServiceLogsHooks

        try:
            ServiceLogsHooks.before_stack_down(self.stack, self)  # type: ignore[arg-type]
        except Exception as exc:  # noqa: BLE001 — ship must not fail stack down
            logger.debug("service-logs ship before down skipped err=%s", exc)

    def network_holders(self) -> list:
        """Names still attached to the compose network (ok when stack is down)."""
        return ComposeProjectCleanup(self.sh).network_holders(self._holders_network())

    def _holders_network(self) -> str:
        """Prefer the router's network; default when the router is not running."""
        try:
            return self.router_network()
        except OperatorError:
            return f"{COMPOSE_PROJECT}_default"

    def pull_services(self, services: Sequence[str]) -> None:
        needed = self._services_needing_pull(services)
        if not needed:
            return
        logger.info("compose pull %s", " ".join(needed))
        try:
            CheckedCommands.run_compose(
                self.sh,
                ("pull", "--ignore-buildable", *needed),
                action="pull service images",
                stream=True,
            )
        except OperatorError as exc:
            raise self.enrich_compose_failure(exc, services=needed) from exc

    def _services_needing_pull(self, services: Sequence[str]) -> tuple[str, ...]:
        return tuple(sid for sid in services if self._compose_service_needs_pull(sid))

    def _compose_service_needs_pull(self, compose_id: str) -> bool:
        image = self._pin_image_for_compose_id(compose_id)
        if image is None:
            return True
        if self.image_present(image):
            logger.info(
                "image %s already present; skip compose pull for %s", image, compose_id
            )
            return False
        return True

    def _pin_image_for_compose_id(self, compose_id: str) -> Optional[str]:
        for app in self.stack.apps:
            if app.compose_id == compose_id and app.image:
                return app.compose_pin_image
        return None

    def build_services(self, services: Sequence[str]) -> None:
        if not services:
            return
        # Always --pull so git-build Apps that FROM registry tags (e.g. :latest)
        # cannot assemble a new API layer with a stale locally-cached web base.
        logger.info("compose build --pull %s", " ".join(services))
        try:
            CheckedCommands.run_compose(
                self.sh,
                ("build", "--pull", *services),
                action="build service images",
                stream=True,
            )
        except OperatorError as exc:
            raise self.enrich_compose_failure(exc, services=services) from exc

    def remove_service(self, service: str) -> None:
        """Stop and delete a Compose service unit (``rm -sf``)."""
        logger.info("compose rm -sf %s", service)
        try:
            CheckedCommands.run_compose(
                self.sh,
                ("rm", "-sf", service),
                action=f"remove service {service}",
                stream=True,
            )
        except OperatorError as exc:
            raise self.enrich_compose_failure(exc, services=(service,)) from exc

    @staticmethod
    def _start_stack_args(
        services: Optional[Sequence[str]], *, build: bool = False
    ) -> tuple[str, ...]:
        args: tuple[str, ...] = ("up", "-d")
        if build:
            args += ("--build",)
        args += ("--remove-orphans",)
        if not services:
            return args
        return args + ("--no-deps", *services)
