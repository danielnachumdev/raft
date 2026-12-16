"""Serve SPA shell (static) and JSON status / metrics / action APIs."""


from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import HTTPException
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse

from raft.core.core.errors.cta import OperatorError

from raft.core.core.models.stack import Stack
from raft.core.observe.ops.actions import ServiceActions
from raft.core.observe.ops.logs import DEFAULT_LOG_TAIL, Logs
from raft.core.observe.ops.status import Status
from raft.core.observe.read.definition import AppDefinitionRead
from raft.core.observe.read.http_requests import (
    DEFAULT_LIMIT as _HTTP_REQ_DEFAULT,
    MAX_LIMIT as _HTTP_REQ_MAX,
    HttpRequestsRead,
)
from raft.core.observe.read.metrics import HttpMetricsRead, MetricsRead
from raft.core.observe.read.status import StatusRead
from raft.core.observe.read.status_payload_cache import StatusPayloadCache
from .log_stream import LogSseStream
from .paths import ServePaths

# GET /api/status — shared read contract (see raft.core.observe.read).
# GET /api/metrics — historical resource series + GraphEvents (poll + since).
# GET /api/metrics/http — HTTP edge request series from http.jsonl.
# GET /api/service/{name} — one Compose service from the status snapshot.
# GET /api/service/{name}/http-requests — recent per-request HTTP rows (Host apps).
# GET /api/service/{name}/definition — applied App manifest YAML (services/*/app.yaml).
# GET /api/service/{name}/logs — container stdout/stderr tail (Logs.snapshot).
# GET /api/service/{name}/logs/follow — SSE follow (Logs.follow; CLI ``-f``).
# POST /api/service/{name}/up|down|redeploy — mutative lifecycle actions.
# GET /api/purge — reclaimable Docker disk preview (``docker system df``).
# POST /api/purge — unused Docker images + build cache (same as ``raft purge``).
# GET /api/exports + */download — ServeDownloads (export registry).
# GET / and non-API paths — compiled React SPA (deep-link fallback).

_MAX_LOG_TAIL = 5000
_SSE_HEADERS = {
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}
# Unhashed PWA bootstrap files: CDNs/browsers must revalidate so SW updates land.
_REVALIDATE_FILES = frozenset({"sw.js", "registerSW.js", "manifest.webmanifest"})
_REVALIDATE_HEADERS = {"Cache-Control": "no-cache"}


class ServePage:
    """Localhost dashboard: static SPA + status/metrics/action JSON APIs."""

    def __init__(
        self,
        stack: Stack,
        status: Optional[Status] = None,
        actions: Optional[ServiceActions] = None,
        logs: Optional[Logs] = None,
    ) -> None:
        self.stack = stack
        self._read = StatusRead(stack, status=status)
        self._status_cache = StatusPayloadCache()
        self._metrics = MetricsRead(stack.root)
        self._http_metrics = HttpMetricsRead(stack.root)
        self._http_requests = HttpRequestsRead(stack)
        self._definition = AppDefinitionRead(stack)
        self._actions = actions or ServiceActions(stack)
        self._logs = logs or Logs(stack)

    def index(self, full_path: str = "") -> FileResponse:
        """SPA shell for ``/`` and client routes (not ``/api/*``).

        Root files from the Vite bake (e.g. ``favicon.svg``) are served as
        static assets; everything else falls back to ``index.html``.
        """
        if self._is_api_path(full_path):
            raise HTTPException(status_code=404, detail="Not Found")
        static = self._spa_static_file(full_path)
        if static is not None:
            headers = _REVALIDATE_HEADERS if full_path in _REVALIDATE_FILES else None
            return FileResponse(static, headers=headers)
        return FileResponse(
            ServePaths.spa_index(), media_type="text/html", headers=_REVALIDATE_HEADERS
        )

    def api_status(self) -> Dict[str, Any]:
        """Stack status for the SPA: lite live runtime + controller resource overlay.

        Skips ``docker stats`` on the hot path; CPU/mem come from controller
        ``resources.jsonl``. Short TTL + single-flight coalesce overlapping polls.
        """
        return self._status_cache.get_or_load(self._load_status_payload)

    def _load_status_payload(self) -> Dict[str, Any]:
        payload = self._read.api_payload(
            refresh_apps=True,
            include_stats=False,
            overlay_resources=True,
        )
        self._adopt_stack(self._read.stack)
        return payload

    def api_service(self, name: str) -> Dict[str, Any]:
        """Full status for one Compose service id."""
        detail = self._read.service_detail(name, refresh_apps=True)
        self._adopt_stack(self._read.stack)
        if detail is None:
            raise HTTPException(status_code=404, detail=f"service '{name}' not found")
        return detail

    def _adopt_stack(self, stack: Stack) -> None:
        """Keep page + mutative collaborators on the reloaded registry."""
        if stack is self.stack:
            return
        self.stack = stack
        self._actions.bind_stack(stack)
        self._logs.bind_stack(stack)
        self._http_requests.bind_stack(stack)
        self._definition.bind_stack(stack)

    def api_service_http_requests(
        self, name: str, limit: int = _HTTP_REQ_DEFAULT
    ) -> Dict[str, Any]:
        """Recent per-request HTTP rows for a Host-routed App (access.log tail)."""
        self._read.collect(refresh_apps=True)
        self._adopt_stack(self._read.stack)
        payload = self._http_requests.for_service(
            name, limit=self._clamp_http_limit(limit)
        )
        if payload.get("unknown"):
            raise HTTPException(status_code=404, detail=f"service '{name}' not found")
        return payload

    def api_service_definition(self, name: str) -> Dict[str, Any]:
        """Durable applied App manifest YAML for diagnostics."""
        self._read.collect(refresh_apps=True)
        self._adopt_stack(self._read.stack)
        payload = self._definition.for_service(name)
        if payload.get("unknown"):
            raise HTTPException(status_code=404, detail=f"service '{name}' not found")
        return payload

    def api_service_logs(self, name: str, tail: int = DEFAULT_LOG_TAIL) -> Dict[str, Any]:
        """Recent container logs for one service (CLI ``raft logs`` snapshot)."""
        lines = self._clamp_tail(tail)
        try:
            text = self._logs.snapshot(name, tail=lines)
        except OperatorError as exc:
            raise self._http_for_operator(exc) from exc
        return {"service": name, "tail": lines, "text": text}

    def api_service_logs_follow(
        self, name: str, tail: int = DEFAULT_LOG_TAIL
    ) -> StreamingResponse:
        """SSE stream of follow lines (same ``Logs.follow`` as CLI ``-f``)."""
        lines = self._clamp_tail(tail)
        try:
            stream = self._logs.follow(name, tail=lines)
        except OperatorError as exc:
            raise self._http_for_operator(exc) from exc
        return StreamingResponse(
            LogSseStream.events(stream),
            media_type="text/event-stream",
            headers=_SSE_HEADERS,
        )

    def api_service_up(
        self, name: str, no_deps: bool = False, build: bool = False
    ) -> Dict[str, Any]:
        """Bring one service up; default brings up ``dependsOn`` (wake order)."""
        try:
            return self._actions.up(name, no_deps=no_deps, build=build)
        except OperatorError as exc:
            raise self._http_for_operator(exc) from exc

    def api_service_down(self, name: str) -> Dict[str, Any]:
        return self._run_action(self._actions.down, name)

    def api_service_redeploy(self, name: str) -> JSONResponse:
        """Redeploy one service; dashboard self-Redeploy returns 202 started."""
        try:
            result = self._actions.redeploy(name)
        except OperatorError as exc:
            raise self._http_for_operator(exc) from exc
        code = 202 if result.get("started") else 200
        return JSONResponse(result, status_code=code)

    def api_purge_preview(self) -> Dict[str, Any]:
        """Reclaimable unused images + build cache sizes for Settings → Storage."""
        try:
            return self._actions.purge_preview()
        except OperatorError as exc:
            raise self._http_for_operator(exc) from exc

    def api_purge(self) -> Dict[str, Any]:
        """Purge unused Docker images/build cache; return reclaim summary."""
        try:
            return self._actions.purge()
        except OperatorError as exc:
            raise self._http_for_operator(exc) from exc

    def api_metrics(
        self,
        window: int = 3600,
        since: Optional[str] = None,
        start: Optional[str] = None,
        end: Optional[str] = None,
        services: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Historical resource series; ``start``/``end`` pin a range, ``since`` polls."""
        try:
            return self._metrics.history(
                window_seconds=window,
                since=since,
                start=start,
                end=end,
                services=self._split_services(services),
            )
        except OperatorError as exc:
            raise self._http_for_operator(exc) from exc

    def api_metrics_http(
        self,
        window: int = 3600,
        since: Optional[str] = None,
        start: Optional[str] = None,
        end: Optional[str] = None,
        services: Optional[str] = None,
    ) -> Dict[str, Any]:
        """HTTP edge request series (RPS / latency / status classes)."""
        try:
            return self._http_metrics.history(
                window_seconds=window,
                since=since,
                start=start,
                end=end,
                services=self._split_services(services),
            )
        except OperatorError as exc:
            raise self._http_for_operator(exc) from exc

    def _run_action(self, fn, name: str) -> Dict[str, Any]:
        try:
            return fn(name)
        except OperatorError as exc:
            raise self._http_for_operator(exc) from exc

    @staticmethod
    def _clamp_tail(tail: int) -> int:
        if tail < 1:
            return 1
        if tail > _MAX_LOG_TAIL:
            return _MAX_LOG_TAIL
        return tail

    @staticmethod
    def _clamp_http_limit(limit: int) -> int:
        if limit < 1:
            return 1
        if limit > _HTTP_REQ_MAX:
            return _HTTP_REQ_MAX
        return limit

    @staticmethod
    def _http_for_operator(exc: OperatorError) -> HTTPException:
        text = str(exc)
        code = 404 if text.startswith("unknown") else 400
        return HTTPException(status_code=code, detail=text)

    @staticmethod
    def _is_api_path(full_path: str) -> bool:
        return full_path == "api" or full_path.startswith("api/")

    @staticmethod
    def _spa_static_file(full_path: str) -> Optional[Path]:
        """Return a baked SPA root file when ``full_path`` names one safely."""
        if not full_path or full_path in (".", "index.html"):
            return None
        if ".." in full_path or full_path.startswith(("/", "\\")):
            return None
        root = ServePaths.spa_dir().resolve()
        candidate = (root / full_path).resolve()
        try:
            candidate.relative_to(root)
        except ValueError:
            return None
        if candidate.is_file():
            return candidate
        return None

    @staticmethod
    def _split_services(raw: Optional[str]) -> Optional[List[str]]:
        if raw is None or not raw.strip():
            return None
        parts = [p.strip() for p in raw.split(",") if p.strip()]
        return parts or None
