"""FastAPI surface for ``raft serve`` (app factory, routes, SPA paths)."""

from .app import ServeAppFactory
from .build_id import ServeBuildId
from .build_middleware import BuildIdMiddleware
from .downloads import ServeDownloads
from .instructions import ServeInstructions
from .log_stream import LogSseStream
from .page import ServePage
from .paths import ServePaths
from .security_middleware import SecurityHeadersMiddleware

__all__ = [
    "BuildIdMiddleware",
    "LogSseStream",
    "SecurityHeadersMiddleware",
    "ServeAppFactory",
    "ServeBuildId",
    "ServeDownloads",
    "ServeInstructions",
    "ServePage",
    "ServePaths",
]
