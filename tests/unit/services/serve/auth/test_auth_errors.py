"""DashboardAuthErrors machine-coded 401 bodies."""

from fastapi import FastAPI
from fastapi.testclient import TestClient

from raft.core.core.config.settings.dashboard_config import DashboardAuthConfig
from raft.services.serve.auth.auth_errors import (
    CODE_DASHBOARD_UNAUTHENTICATED,
    CODE_INVALID_CREDENTIALS,
    DashboardAuthErrors,
)
from tests.unit.base import RaftTestCase


class TestDashboardAuthErrors(RaftTestCase):
    def test_password_login_path(self) -> None:
        body = DashboardAuthErrors.unauthenticated_body(
            DashboardAuthConfig(mode="password")
        )
        assert body["code"] == CODE_DASHBOARD_UNAUTHENTICATED
        assert body["login"] == {"path": "/login"}
        assert body["detail"] == "authentication required"

    def test_oauth_login_path(self) -> None:
        body = DashboardAuthErrors.unauthenticated_body(
            DashboardAuthConfig(mode="oauth")
        )
        assert body["login"] == {"path": "/oauth2/start?rd=/"}

    def test_external_uses_sign_in_url(self) -> None:
        body = DashboardAuthErrors.unauthenticated_body(
            DashboardAuthConfig(
                mode="external",
                sign_in_url="https://auth.demo.example/sign-in",
            )
        )
        assert body["login"] == {"path": "https://auth.demo.example/sign-in"}

    def test_external_falls_back_to_root(self) -> None:
        body = DashboardAuthErrors.unauthenticated_body(
            DashboardAuthConfig(mode="external")
        )
        assert body["login"] == {"path": "/"}
        blank = DashboardAuthErrors.unauthenticated_body(
            DashboardAuthConfig(mode="external", sign_in_url="  ")
        )
        assert blank["login"] == {"path": "/"}

    def test_none_auth_defaults_to_password_login(self) -> None:
        body = DashboardAuthErrors.unauthenticated_body(None)
        assert body["login"] == {"path": "/login"}
        assert DashboardAuthErrors.login_path(None) == "/login"

    def test_custom_detail(self) -> None:
        body = DashboardAuthErrors.unauthenticated_body(
            DashboardAuthConfig(mode="password"),
            detail="missing identity header X-Raft-Identity",
        )
        assert body["detail"].startswith("missing identity header")
        assert body["code"] == CODE_DASHBOARD_UNAUTHENTICATED

    def test_invalid_credentials_code(self) -> None:
        app = FastAPI()

        @app.get("/x")
        def x():
            return DashboardAuthErrors.invalid_credentials()

        payload = TestClient(app).get("/x").json()
        assert payload["code"] == CODE_INVALID_CREDENTIALS
        assert payload["detail"] == "invalid credentials"
