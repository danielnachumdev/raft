"""The real Serve app lets the PWA shell through its own auth gate."""

import yaml

from tests.unit.base import RaftTestCase, StackMakers
from tests.unit.services.serve import fixtures as serve_fx

_SHELL = ("/sw.js", "/registerSW.js", "/index.html", "/manifest.webmanifest")


class TestPwaShellPublic(RaftTestCase):
    def test_oauth_app_serves_shell_without_identity(self) -> None:
        client = self._client({"mode": "oauth"})
        for path in _SHELL:
            assert client.get(path).status_code == 200, path
        assert client.get("/").status_code == 401
        assert client.get("/api/status").status_code == 401

    def test_password_app_serves_shell_without_session(self) -> None:
        client = self._client({"mode": "password", "passwordHash": "x"})
        for path in _SHELL:
            assert client.get(path).status_code == 200, path
        assert client.get("/settings").headers["location"] == "/login"

    def _client(self, auth: dict):
        stack = StackMakers.make_stack(self.tmp_path)
        (stack.root / "host" / "settings.yaml").write_text(
            yaml.safe_dump({"dashboard": {"auth": auth}}), encoding="utf-8"
        )
        client, _ = serve_fx.client_and_status(stack, serve_fx.empty_snapshot())
        client.follow_redirects = False
        return client
