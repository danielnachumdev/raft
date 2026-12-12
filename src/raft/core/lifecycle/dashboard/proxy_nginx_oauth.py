"""Gate nginx server body for dashboard ``auth.mode: oauth``."""

from pathlib import Path

from raft.core.core.config.settings.dashboard_config import DashboardConfig

from .oauth_paths import DASHBOARD_AUTH_PROXY_PORT
from .proxy_nginx_parts import DashboardNginxParts

IMAGE_UNAUTHORIZED = Path("/opt/dashboard/unauthorized.html")


class DashboardOAuthNginx:
    """auth_request → oauth2-proxy; routes + APIs only after allowlist success."""

    def __init__(self) -> None:
        self._parts = DashboardNginxParts()

    def server(
        self,
        cfg: DashboardConfig,
        *,
        listen: int,
        app_port: int,
        unauthorized: Path = IMAGE_UNAUTHORIZED,
    ) -> str:
        header = cfg.auth.identity_header
        page_auth = self._auth_directives(header, unauth="@raft_dashboard_signin")
        api_auth = self._auth_directives(header, unauth="@raft_dashboard_api_signin")
        inner = (
            f"{self._auth_subrequest()}"
            f"{self._oauth_locations()}"
            f"{self._unauthorized_page(unauthorized)}"
            f"{self._public_github_callback(app_port)}"
            f"{self._parts.location_pwa_shell(app_port)}"
            f"{self._parts.location_update(app_port, auth=api_auth)}"
            f"{self._location_api(app_port, auth=api_auth)}"
            f"{self._parts.location_slash(app_port, auth=page_auth)}"
            f"{self._named_locations()}"
        )
        return self._parts.server(listen, inner)

    def _public_github_callback(self, app_port: int) -> str:
        return (
            "        location = /api/github/callback {\n"
            f"{self._parts.proxy_pass(app_port)}"
            "        }\n"
        )

    @staticmethod
    def _auth_directives(header: str, *, unauth: str) -> str:
        var = "x_auth_request_email"
        return (
            "            auth_request /_raft_dashboard_auth;\n"
            f"            auth_request_set $raft_identity $upstream_http_{var};\n"
            f"            proxy_set_header {header} $raft_identity;\n"
            f"            error_page 401 = {unauth};\n"
            "            error_page 403 = @raft_dashboard_denied;\n"
        )

    def _location_api(self, app_port: int, *, auth: str) -> str:
        # Fetch must not follow a login redirect into /oauth2/start.
        # Each start mints another CSRF cookie until Cookie exceeds nginx limits.
        return (
            "        location /api/ {\n"
            f"{auth}"
            f"{self._parts.proxy_pass(app_port)}"
            "        }\n"
        )

    @staticmethod
    def _named_locations() -> str:
        body = (
            '{"detail":"authentication required",'
            '"code":"dashboard_unauthenticated",'
            '"login":{"path":"/oauth2/start?rd=/"}}'
        )
        return (
            "        location @raft_dashboard_signin {\n"
            "            return 302 /oauth2/start?rd=$request_uri;\n"
            "        }\n"
            "        location @raft_dashboard_api_signin {\n"
            "            default_type application/json;\n"
            f"            return 401 '{body}';\n"
            "        }\n"
            "        location @raft_dashboard_denied {\n"
            "            return 302 /unauthorized;\n"
            "        }\n"
        )

    @staticmethod
    def _auth_subrequest() -> str:
        return (
            "        location = /_raft_dashboard_auth {\n"
            "            internal;\n"
            f"            proxy_pass http://127.0.0.1:{DASHBOARD_AUTH_PROXY_PORT}"
            "/oauth2/auth;\n"
            "            proxy_pass_request_body off;\n"
            '            proxy_set_header Content-Length "";\n'
            "            proxy_set_header Host $host;\n"
            "            proxy_set_header X-Real-IP $remote_addr;\n"
            "            proxy_set_header X-Forwarded-Uri $request_uri;\n"
            "            proxy_set_header X-Forwarded-Proto $raft_fwd_proto;\n"
            "        }\n"
        )

    @staticmethod
    def _oauth_locations() -> str:
        return (
            "        location /oauth2/ {\n"
            f"            proxy_pass http://127.0.0.1:{DASHBOARD_AUTH_PROXY_PORT};\n"
            "            proxy_set_header Host $host;\n"
            "            proxy_set_header X-Real-IP $remote_addr;\n"
            "            proxy_set_header X-Forwarded-For "
            "$proxy_add_x_forwarded_for;\n"
            "            proxy_set_header X-Forwarded-Proto $raft_fwd_proto;\n"
            "            proxy_set_header X-Auth-Request-Redirect $request_uri;\n"
            "            proxy_intercept_errors on;\n"
            "            error_page 403 = @raft_dashboard_denied;\n"
            "        }\n"
        )

    def _unauthorized_page(self, path: Path) -> str:
        # Static alias bypasses FastAPI — set headers here (inline CSP).
        return (
            "        location = /unauthorized {\n"
            "            default_type text/html;\n"
            f"            alias {path};\n"
            f"{self._parts.static_html_security_headers()}"
            "        }\n"
        )
