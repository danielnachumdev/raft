"""In-container nginx config: auth reverse-proxy in front of the SPA."""

from pathlib import Path

from raft.core.core.config.settings.dashboard_config import DashboardConfig

from .browser_security import BrowserSecurityHeaders
from .proxy_nginx_oauth import DashboardOAuthNginx
from .proxy_nginx_parts import DashboardNginxParts

# Baked into the dashboard image; share path used when generating outside Docker.
IMAGE_LOGIN_HTML = Path("/opt/dashboard/login.html")
DEFAULT_APP_PORT = 18787


class DashboardProxyNginx:
    """Render a full nginx.conf that only proxies to the app when authorized."""

    def __init__(self) -> None:
        self._parts = DashboardNginxParts()

    def render(
        self,
        cfg: DashboardConfig,
        *,
        listen: int,
        app_port: int = DEFAULT_APP_PORT,
        login_html: Path = IMAGE_LOGIN_HTML,
    ) -> str:
        return self._wrap(
            self._server_for(
                cfg, listen=listen, app_port=app_port, login_html=login_html
            )
        )

    def _server_for(
        self,
        cfg: DashboardConfig,
        *,
        listen: int,
        app_port: int,
        login_html: Path,
    ) -> str:
        mode = cfg.auth.mode
        if mode == "password":
            return self._password(listen=listen, app_port=app_port, login=login_html)
        if mode == "external":
            return self._external(cfg, listen=listen, app_port=app_port)
        if mode == "oauth":
            return DashboardOAuthNginx().server(cfg, listen=listen, app_port=app_port)
        return self._open(listen=listen, app_port=app_port)

    def _wrap(self, server_body: str) -> str:
        return (
            f"{self._nginx_preamble()}"
            "http {\n"
            f"{self._http_temp_paths()}"
            f"{self._gzip()}"
            f"{self._fwd_proto_map()}"
            f"{BrowserSecurityHeaders.nginx_hsts_map()}"
            f"{server_body}"
            "}\n"
        )

    @staticmethod
    def _nginx_preamble() -> str:
        return (
            "pid /tmp/raft-dashboard-nginx.pid;\n"
            # /tmp — host-UID workers cannot reopen /dev/stderr after setpriv drop.
            "error_log /tmp/raft-dashboard-nginx-error.log warn;\n"
            "worker_processes 1;\n"
            "events { worker_connections 128; }\n"
        )

    @staticmethod
    def _http_temp_paths() -> str:
        return (
            "    access_log /tmp/raft-dashboard-nginx-access.log;\n"
            "    client_header_buffer_size 4k;\n"
            "    large_client_header_buffers 8 32k;\n"
            "    client_body_temp_path /tmp/nginx_client_body;\n"
            "    proxy_temp_path /tmp/nginx_proxy;\n"
            "    fastcgi_temp_path /tmp/nginx_fastcgi;\n"
            "    uwsgi_temp_path /tmp/nginx_uwsgi;\n"
            "    scgi_temp_path /tmp/nginx_scgi;\n"
        )

    @staticmethod
    def _gzip() -> str:
        # No text/html or text/event-stream: log follow SSE must stay unbuffered.
        return (
            "    gzip on;\n"
            "    gzip_proxied any;\n"
            "    gzip_min_length 1024;\n"
            "    gzip_vary on;\n"
            "    gzip_types application/json application/javascript text/css "
            "image/svg+xml;\n"
        )

    @staticmethod
    def _fwd_proto_map() -> str:
        return (
            "    # Prefer edge proto (gate TLS) over local http listen.\n"
            "    map $http_x_forwarded_proto $raft_fwd_proto {\n"
            "        default $http_x_forwarded_proto;\n"
            "        ''      $scheme;\n"
            "    }\n"
        )

    def _open(self, *, listen: int, app_port: int) -> str:
        inner = (
            f"{self.location_update(app_port, auth='')}"
            f"{self._location_slash(app_port, auth='')}"
        )
        return self._parts.server(listen, inner)

    def _password(self, *, listen: int, app_port: int, login: Path) -> str:
        auth = self._password_auth()
        inner = (
            f"{self._auth_subrequest_app(app_port)}"
            f"{self._login_page(login)}"
            f"{self._public_api(app_port, '/api/dashboard/login')}"
            f"{self._public_api(app_port, '/api/dashboard/logout')}"
            f"{self._public_api(app_port, '/api/dashboard/session')}"
            f"{self._public_api(app_port, '/api/github/callback')}"
            f"{self._parts.location_pwa_shell(app_port)}"
            f"{self.location_update(app_port, auth=auth)}"
            f"{self._location_slash(app_port, auth=auth)}"
            "        location @raft_dashboard_signin {\n"
            "            return 302 /login;\n"
            "        }\n"
        )
        return self._parts.server(listen, inner)

    def _external(self, cfg: DashboardConfig, *, listen: int, app_port: int) -> str:
        auth = self._external_auth(cfg)
        inner = (
            "        resolver 127.0.0.11 valid=10s ipv6=off;\n"
            f"{self._auth_subrequest_url(str(cfg.auth.verify_url))}"
            f"{self._parts.location_pwa_shell(app_port)}"
            f"{self.location_update(app_port, auth=auth)}"
            f"{self._location_slash(app_port, auth=auth)}"
            "        location @raft_dashboard_signin {\n"
            f"            return 302 {cfg.auth.sign_in_url};\n"
            "        }\n"
        )
        return self._parts.server(listen, inner)

    def _location_slash(self, app_port: int, *, auth: str) -> str:
        return self._parts.location_slash(app_port, auth=auth)

    def location_update(self, app_port: int, *, auth: str) -> str:
        """Longer timeouts for Settings → Update (Docker one-shot + install.sh)."""
        return self._parts.location_update(app_port, auth=auth)

    @staticmethod
    def _password_auth() -> str:
        return (
            "            auth_request /_raft_dashboard_auth;\n"
            "            error_page 401 = @raft_dashboard_signin;\n"
        )

    @staticmethod
    def _external_auth(cfg: DashboardConfig) -> str:
        header = cfg.auth.identity_header
        var = header.lower().replace("-", "_")
        return (
            "            auth_request /_raft_dashboard_auth;\n"
            f"            auth_request_set $raft_identity $upstream_http_{var};\n"
            f"            proxy_set_header {header} $raft_identity;\n"
            "            error_page 401 = @raft_dashboard_signin;\n"
        )

    @staticmethod
    def _auth_subrequest_app(app_port: int) -> str:
        return (
            "        location = /_raft_dashboard_auth {\n"
            "            internal;\n"
            f"            proxy_pass http://127.0.0.1:{app_port}/api/dashboard/auth;\n"
            "            proxy_pass_request_body off;\n"
            '            proxy_set_header Content-Length "";\n'
            "            proxy_set_header Cookie $http_cookie;\n"
            "        }\n"
        )

    @staticmethod
    def _auth_subrequest_url(verify_url: str) -> str:
        return (
            "        location = /_raft_dashboard_auth {\n"
            "            internal;\n"
            f"            proxy_pass {verify_url};\n"
            "            proxy_pass_request_body off;\n"
            '            proxy_set_header Content-Length "";\n'
            "            proxy_set_header X-Original-URI $request_uri;\n"
            "            proxy_set_header X-Real-IP $remote_addr;\n"
            "        }\n"
        )

    def _login_page(self, login: Path) -> str:
        # Static alias bypasses FastAPI — set headers here (inline CSP).
        return (
            "        location = /login {\n"
            "            default_type text/html;\n"
            f"            alias {login};\n"
            f"{self._parts.static_html_security_headers()}"
            "        }\n"
        )

    def _public_api(self, app_port: int, path: str) -> str:
        return (
            f"        location = {path} {{\n"
            f"{self._parts.proxy_pass(app_port)}"
            "        }\n"
        )
