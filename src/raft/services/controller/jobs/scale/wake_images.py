"""Pull missing docker-source images before a scale wake starts containers."""

import logging
from pathlib import Path
from typing import Optional, Tuple

from raft.core.platform.adapters.docker import DockerStack
from raft.core.core.errors.cta import OperatorError
from raft.core.core.models.app import App
from raft.core.core.models.state.scaling_store import ScalingStore
from raft.core.core.models.stack import Stack

__all__ = ["ScaleWakeImages"]

logger = logging.getLogger(__name__)


class ScaleWakeImages:
    """Ensure each docker-source chain pin is local before ``compose up``."""

    def __init__(
        self, home: Path, docker: DockerStack, store: ScalingStore
    ) -> None:
        self.home = home
        self.docker = docker
        self.store = store

    def ensure_chain(self, chain: Tuple[str, ...], *, progress_app: str) -> bool:
        for name in chain:
            if not self._ensure_one(name, progress_app):
                return False
        return True

    def _ensure_one(self, name: str, progress_app: str) -> bool:
        app = self._app(name)
        if app is None:
            self.store.note_wake_progress(
                progress_app, "unknown_app", service=name
            )
            return False
        if app.source != "docker" or not app.image:
            return True
        return self._ensure_pin(app, progress_app)

    def _ensure_pin(self, app: App, progress_app: str) -> bool:
        try:
            pin = app.compose_pin_image
        except ValueError as exc:
            return self._note_pull_fail(progress_app, app.name, str(exc))
        if self.docker.image_present(pin):
            return True
        return self._pull_pin(app, pin, progress_app)

    def _pull_pin(self, app: App, pin: str, progress_app: str) -> bool:
        try:
            self.docker.prepare_pulled_image(app, pull_ref=pin)
        except OperatorError as exc:
            logger.error("scale wake pull failed app=%s: %s", app.name, exc)
            return self._note_pull_fail(progress_app, app.name, str(exc))
        return True

    def _note_pull_fail(self, progress_app: str, service: str, detail: str) -> bool:
        self.store.note_wake_progress(
            progress_app, "pull_image", service=service, detail=detail
        )
        return False

    def _app(self, name: str) -> Optional[App]:
        for app in Stack.load_apps(self.home).apps:
            if app.name == name:
                return app
        return None
