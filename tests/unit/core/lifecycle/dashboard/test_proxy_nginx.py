"""In-container dashboard nginx auth proxy config."""

import re
from pathlib import Path

from raft.core.core.config.settings.dashboard_config import (
    DashboardAuthConfig,
    DashboardConfig,
)
from raft.core.lifecycle.dashboard.proxy_nginx import DashboardProxyNginx
from raft.core.lifecycle.dashboard.proxy_nginx_parts import PWA_SHELL_PATTERN
from raft.services.serve.http.paths import ServePaths
from tests.unit.base import RaftTestCase


class TestDashboardProxyNginx(RaftTestCase):
    def test_none_proxies_open(self) -> None:
        text = DashboardProxyNginx().render(
            DashboardConfig(), listen=8787, app_port=18787
        )
        assert "listen 8787" in text
        assert "auth_request" not in text
        assert "proxy_pass http://127.0.0.1:18787" in text
        assert "map $http_x_forwarded_proto $raft_fwd_proto" in text
        assert "map $raft_fwd_proto $raft_hsts" in text
        assert 'https   "max-age=15552000"' in text
        assert "X-Forwarded-Proto $raft_fwd_proto" in text
        assert "location = /api/update" in text
        assert "proxy_read_timeout 600s" in text

    def test_gzip_json_and_assets_but_not_sse_or_html(self) -> None:
        text = DashboardProxyNginx().render(
            DashboardConfig(), listen=8787, app_port=18787
        )
        assert "gzip on;" in text
        assert "gzip_proxied any;" in text
        types = next(line for line in text.splitlines() if "gzip_types" in line)
        assert "application/json" in types
        assert "application/javascript" in types
        assert "text/event-stream" not in types
        assert "text/html" not in types

    def test_password_gates_spa(self) -> None:
        text = self._password_nginx()
        assert "auth_request /_raft_dashboard_auth" in text
        assert "server_tokens off" in text
        assert "absolute_redirect off" in text
        assert "port_in_redirect off" in text
        assert "location = /login" in text
        assert "location = /api/dashboard/login" in text
        assert "location = /api/dashboard/logout" in text
        assert "location = /api/dashboard/session" in text
        assert "location = /api/github/callback" in text
        assert "/api/dashboard/auth" in text
        assert "return 302 /login" in text

    def test_password_login_static_security_headers(self) -> None:
        text = self._password_nginx()
        assert "add_header X-Frame-Options DENY always" in text
        assert "unsafe-inline" in text
        assert "add_header Strict-Transport-Security $raft_hsts always" in text
        assert "frame-ancestors 'none'" in text

    @staticmethod
    def _password_nginx() -> str:
        cfg = DashboardConfig(
            auth=DashboardAuthConfig(mode="password", password_hash="x")
        )
        return DashboardProxyNginx().render(
            cfg,
            listen=8787,
            app_port=18787,
            login_html=Path("/opt/dashboard/login.html"),
        )

    def test_external_gates_spa(self) -> None:
        cfg = DashboardConfig(
            auth=DashboardAuthConfig(
                mode="external",
                verify_url="http://auth.demo.example/verify",
                sign_in_url="https://auth.demo.example/sign-in",
            )
        )
        text = DashboardProxyNginx().render(cfg, listen=8787, app_port=18787)
        assert "proxy_pass http://auth.demo.example/verify" in text
        assert "return 302 https://auth.demo.example/sign-in" in text
        assert "X-Raft-Identity" in text
        self._assert_pwa_shell_ungated(text)

    def test_password_pwa_shell_skips_auth(self) -> None:
        self._assert_pwa_shell_ungated(self._password_nginx())

    def test_pwa_shell_pattern_matches_bake_files_only(self) -> None:
        shell = re.compile(PWA_SHELL_PATTERN)
        for path in ("/sw.js", "/index.html", "/assets/index-Ab1.js", "/pwa-192.png"):
            assert shell.match(path), path
        for path in ("/", "/api/status", "/settings", "/assets/a/b.js", "/x/sw.js"):
            assert not shell.match(path), path

    def test_pwa_shell_pattern_covers_every_precached_bake_file(self) -> None:
        sw = (ServePaths.spa_dir() / "sw.js").read_text(encoding="utf-8")
        urls = re.findall(r'"url":"([^"]+)"', sw)
        assert "index.html" in urls
        shell = re.compile(PWA_SHELL_PATTERN)
        assert [u for u in urls if not shell.match(f"/{u}")] == []

    @staticmethod
    def _assert_pwa_shell_ungated(text: str) -> None:
        shell = text.split("location ~ ")[1].split("}")[0]
        assert PWA_SHELL_PATTERN in shell
        assert "auth_request" not in shell
