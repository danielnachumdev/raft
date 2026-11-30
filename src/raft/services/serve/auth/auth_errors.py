"""Stable dashboard auth error bodies for SPA session recovery."""

from typing import Any, Dict, Optional

from starlette.responses import JSONResponse

from raft.core.core.config.settings.dashboard_config import DashboardAuthConfig

CODE_DASHBOARD_UNAUTHENTICATED = "dashboard_unauthenticated"
CODE_INVALID_CREDENTIALS = "invalid_credentials"

_OAUTH_START = "/oauth2/start?rd=/"
_PASSWORD_LOGIN = "/login"


class DashboardAuthErrors:
    """Build machine-coded 401 JSON for dashboard auth failures."""

    @classmethod
    def unauthenticated_body(
        cls,
        auth: Optional[DashboardAuthConfig] = None,
        *,
        detail: str = "authentication required",
    ) -> Dict[str, Any]:
        return {
            "detail": detail,
            "code": CODE_DASHBOARD_UNAUTHENTICATED,
            "login": {"path": cls.login_path(auth)},
        }

    @classmethod
    def login_path(cls, auth: Optional[DashboardAuthConfig]) -> str:
        if auth is None:
            return _PASSWORD_LOGIN
        if auth.mode == "oauth":
            return _OAUTH_START
        if auth.mode == "external":
            sign_in = (auth.sign_in_url or "").strip()
            return sign_in or "/"
        return _PASSWORD_LOGIN

    @classmethod
    def invalid_credentials(cls) -> JSONResponse:
        return JSONResponse(
            {
                "detail": "invalid credentials",
                "code": CODE_INVALID_CREDENTIALS,
            },
            status_code=401,
        )
