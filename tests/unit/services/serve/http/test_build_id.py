"""Served SPA build id (``build.json``) → ``X-Raft-Build`` on every response."""

import asyncio
import json
import os
from pathlib import Path
from unittest.mock import patch

import pytest
import yaml

from raft.services.serve.http import BuildIdMiddleware, ServeBuildId, ServePaths
from tests.unit.base import RaftTestCase, StackMakers
from tests.unit.services.serve import fixtures as serve_fx


def _write(path: Path, doc: object) -> Path:
    path.write_text(json.dumps(doc), encoding="utf-8")
    return path


class TestServeBuildId(RaftTestCase):
    def test_reads_build_id(self) -> None:
        path = _write(self.tmp_path / "build.json", {"buildId": "mxl1iqbs"})
        assert ServeBuildId(path).current() == "mxl1iqbs"

    def test_missing_file_is_none(self) -> None:
        assert ServeBuildId(self.tmp_path / "build.json").current() is None

    def test_rejects_unreadable_or_unsafe_ids(self) -> None:
        path = self.tmp_path / "build.json"
        for raw in ("{not json", "[]", '{"buildId": 7}', '{"buildId": "a\\nb"}'):
            path.write_text(raw, encoding="utf-8")
            assert ServeBuildId(path).current() is None, raw

    def test_rereads_only_when_file_changes(self) -> None:
        path = _write(self.tmp_path / "build.json", {"buildId": "one"})
        build = ServeBuildId(path)
        assert build.current() == "one"
        with patch.object(Path, "read_text", side_effect=AssertionError):
            assert build.current() == "one"
        _write(path, {"buildId": "two"})
        os.utime(path, ns=(1, 1))
        assert build.current() == "two"

    def test_default_path_is_beside_index(self) -> None:
        assert ServePaths.spa_build_file() == ServePaths.spa_dir() / "build.json"


class TestBuildIdHeader(RaftTestCase):
    @pytest.fixture(autouse=True)
    def _build_file(self, tmp_path: Path):
        self.build_path = tmp_path / "spa-build.json"
        with patch.object(ServePaths, "spa_build_file", return_value=self.build_path):
            yield

    def test_spa_and_api_carry_the_served_build(self) -> None:
        client = self._client(build_id="mxl1iqbs")
        for path in ("/", "/api/status"):
            assert client.get(path).headers["X-Raft-Build"] == "mxl1iqbs", path

    def test_auth_denials_carry_the_served_build(self) -> None:
        client = self._client(build_id="mxl1iqbs", auth={"mode": "oauth"})
        response = client.get("/api/status")
        assert response.status_code == 401
        assert response.headers["X-Raft-Build"] == "mxl1iqbs"

    def test_no_header_without_a_baked_spa(self) -> None:
        client = self._client(build_id=None)
        assert "X-Raft-Build" not in client.get("/api/status").headers

    def test_non_http_scope_passthrough(self) -> None:
        calls: list[str] = []

        async def inner(scope, receive, send):
            calls.append(scope["type"])

        mw = BuildIdMiddleware(inner, ServeBuildId(self.tmp_path / "build.json"))
        asyncio.run(mw({"type": "lifespan"}, None, None))  # type: ignore[arg-type]
        assert calls == ["lifespan"]

    def _client(self, *, build_id, auth=None):
        stack = StackMakers.make_stack(self.tmp_path)
        if auth:
            (stack.root / "host" / "settings.yaml").write_text(
                yaml.safe_dump({"dashboard": {"auth": auth}}), encoding="utf-8"
            )
        if build_id:
            _write(self.build_path, {"buildId": build_id})
        client, _ = serve_fx.client_and_status(stack, serve_fx.full_snapshot())
        return client
