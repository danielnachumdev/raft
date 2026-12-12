"""ASGI middleware: ``X-Raft-Build`` on every response (stale-bundle check)."""

from typing import Optional

from starlette.types import ASGIApp, Receive, Scope, Send

from .build_id import ServeBuildId

BUILD_HEADER = b"x-raft-build"


class BuildIdMiddleware:
    """Echo the served SPA build id so a tab on an older bundle reloads."""

    def __init__(self, app: ASGIApp, build: Optional[ServeBuildId] = None) -> None:
        self.app = app
        self._build = build or ServeBuildId()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        build_id = self._build.current() if scope["type"] == "http" else None
        if build_id is None:
            await self.app(scope, receive, send)
            return
        value = build_id.encode("ascii")

        async def send_with_build(message: dict) -> None:
            if message["type"] == "http.response.start":
                headers = list(message.get("headers") or [])
                headers.append((BUILD_HEADER, value))
                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, receive, send_with_build)
