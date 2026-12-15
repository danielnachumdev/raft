"""Unit tests for serve service logs snapshot + SSE follow."""

from __future__ import annotations

import asyncio
from typing import Iterator, List
from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from raft.core.core.errors.cta import OperatorError
from raft.core.observe.ops.status.models import StatusSnapshot
from raft.services.serve.http.app import ServeAppFactory
from raft.services.serve.http.log_stream import LogSseStream
from raft.services.serve.http.paths import ServePaths

from tests.unit.base import RaftTestCase, AppMakers, StackMakers
from tests.unit.core.observe.ops.status import fixtures as status_fx


class _ClosableLines:
    """Minimal closable follow iterator for disconnect cleanup checks."""

    def __init__(self, lines: List[str]) -> None:
        self.closed = False
        self._lines = iter(lines)

    def __iter__(self) -> "_ClosableLines":
        return self

    def __next__(self) -> str:
        return next(self._lines)

    def close(self) -> None:
        self.closed = True


class TestServeServiceLogs(RaftTestCase):
    def _client(self, logs) -> TestClient:
        ServePaths.spa_assets_dir().mkdir(parents=True, exist_ok=True)
        status = MagicMock()
        status.collect.return_value = StatusSnapshot(
            host=status_fx.empty_host_status(),
            containers=(),
        )
        stack = StackMakers.make_stack(self.tmp_path, (AppMakers.make_app("site"),))
        return TestClient(
            ServeAppFactory(stack, status=status, logs=logs).create()
        )

    def test_api_service_logs_returns_text(self) -> None:
        logs = MagicMock()
        logs.snapshot.return_value = "line1\nline2"
        response = self._client(logs).get("/api/service/site/logs", params={"tail": 20})
        assert response.status_code == 200
        data = response.json()
        assert data == {"service": "site", "tail": 20, "text": "line1\nline2"}
        logs.snapshot.assert_called_once_with("site", tail=20)

    def test_api_service_logs_default_tail(self) -> None:
        logs = MagicMock()
        logs.snapshot.return_value = ""
        response = self._client(logs).get("/api/service/raft-gate/logs")
        assert response.status_code == 200
        assert response.json()["tail"] == 100
        logs.snapshot.assert_called_once_with("raft-gate", tail=100)

    def test_api_service_logs_clamps_tail(self) -> None:
        logs = MagicMock()
        logs.snapshot.return_value = "ok"
        client = self._client(logs)
        low = client.get("/api/service/site/logs", params={"tail": 0})
        high = client.get("/api/service/site/logs", params={"tail": 99999})
        assert low.json()["tail"] == 1
        assert high.json()["tail"] == 5000
        assert logs.snapshot.call_args_list[0].kwargs["tail"] == 1
        assert logs.snapshot.call_args_list[1].kwargs["tail"] == 5000

    def test_api_service_logs_unknown_is_404(self) -> None:
        logs = MagicMock()
        logs.snapshot.side_effect = OperatorError(
            "unknown logs target 'missing' (known: gate)",
        )
        response = self._client(logs).get("/api/service/missing/logs")
        assert response.status_code == 404
        assert "missing" in response.json()["detail"]

    def test_api_service_logs_offline_empty_is_200(self) -> None:
        logs = MagicMock()
        logs.snapshot.return_value = ""
        response = self._client(logs).get("/api/service/site/logs")
        assert response.status_code == 200
        assert response.json() == {"service": "site", "tail": 100, "text": ""}

    def test_api_service_logs_retained_text_is_200(self) -> None:
        logs = MagicMock()
        logs.snapshot.return_value = "retained-line"
        response = self._client(logs).get("/api/service/site/logs", params={"tail": 50})
        assert response.status_code == 200
        assert response.json()["text"] == "retained-line"

    def test_api_service_logs_follow_streams_sse(self) -> None:
        logs = MagicMock()
        logs.follow.return_value = iter(["hello", "world"])
        with self._client(logs).stream(
            "GET", "/api/service/site/logs/follow", params={"tail": 20}
        ) as response:
            assert response.status_code == 200
            assert "text/event-stream" in response.headers["content-type"]
            body = "".join(response.iter_text())
        assert body == "data: hello\n\ndata: world\n\n"
        logs.follow.assert_called_once_with("site", tail=20)

    def test_api_service_logs_follow_closes_on_disconnect(self) -> None:
        logs = MagicMock()
        follow = _ClosableLines(["hello"])
        logs.follow.return_value = follow
        with self._client(logs).stream("GET", "/api/service/site/logs/follow") as resp:
            assert resp.status_code == 200
            assert "data: hello" in next(resp.iter_text())
        assert follow.closed

    def test_api_service_logs_follow_operator_error(self) -> None:
        logs = MagicMock()
        logs.follow.side_effect = OperatorError(
            "unknown logs target 'missing' (known: gate)",
        )
        response = self._client(logs).get("/api/service/missing/logs/follow")
        assert response.status_code == 404

    def test_log_sse_stream_strips_cr(self) -> None:
        events = self._collect_sse(iter(["a\rb"]))
        assert events == ["data: ab\n\n"]

    def test_log_sse_stream_closes_follow(self) -> None:
        follow = _ClosableLines(["a"])
        assert self._collect_sse(follow) == ["data: a\n\n"]
        assert follow.closed

    def test_log_sse_stream_close_without_close_method(self) -> None:
        assert self._collect_sse(iter(["ok"])) == ["data: ok\n\n"]

    @staticmethod
    def _collect_sse(lines: Iterator[str]) -> list[str]:
        async def collect() -> list[str]:
            return [event async for event in LogSseStream.events(lines)]

        return asyncio.run(collect())
