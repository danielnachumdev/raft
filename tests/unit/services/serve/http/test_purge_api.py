"""Serve ``GET|POST /api/purge`` route coverage."""

from __future__ import annotations

from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from raft.core.core.errors.cta import OperatorError
from raft.core.observe.ops.status.models import StatusSnapshot
from raft.services.serve.http.app import ServeAppFactory

from tests.unit.base import RaftTestCase, AppMakers, StackMakers
from tests.unit.core.observe.ops.status import fixtures as status_fx


class TestServePurgeApi(RaftTestCase):
    def _client(self, actions) -> TestClient:
        stack = StackMakers.make_stack(self.tmp_path, (AppMakers.make_app("site"),))
        status = MagicMock()
        status.collect.return_value = StatusSnapshot(
            host=status_fx.empty_host_status(),
            containers=(),
        )
        return TestClient(
            ServeAppFactory(stack, status=status, actions=actions).create()
        )

    def test_api_purge_preview_ok(self) -> None:
        actions = MagicMock()
        actions.purge_preview.return_value = {
            "ok": True,
            "action": "purge_preview",
            "reclaimable_bytes": 4096,
            "reclaimable_human": "4.0KiB",
            "images_size_bytes": 8192,
            "images_reclaimable_bytes": 4096,
            "images_reclaimable_human": "4.0KiB",
            "builder_size_bytes": 0,
            "builder_reclaimable_bytes": 0,
            "builder_reclaimable_human": "0B",
        }
        response = self._client(actions).get("/api/purge")
        assert response.status_code == 200
        assert response.json()["reclaimable_human"] == "4.0KiB"
        actions.purge_preview.assert_called_once_with()

    def test_api_purge_preview_operator_error_is_400(self) -> None:
        actions = MagicMock()
        actions.purge_preview.side_effect = OperatorError("df failed")
        response = self._client(actions).get("/api/purge")
        assert response.status_code == 400
        assert "df failed" in response.json()["detail"]

    def test_api_purge_ok(self) -> None:
        actions = MagicMock()
        actions.purge.return_value = {
            "ok": True,
            "action": "purge",
            "reclaimed_bytes": 2048,
            "reclaimed_human": "2.0KiB",
            "images_bytes": 2048,
            "builder_bytes": 0,
        }
        response = self._client(actions).post("/api/purge")
        assert response.status_code == 200
        assert response.json()["reclaimed_human"] == "2.0KiB"
        actions.purge.assert_called_once_with()

    def test_api_purge_operator_error_is_400(self) -> None:
        actions = MagicMock()
        actions.purge.side_effect = OperatorError("failed to prune unused images")
        response = self._client(actions).post("/api/purge")
        assert response.status_code == 400
        assert "prune" in response.json()["detail"]
