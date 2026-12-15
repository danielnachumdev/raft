"""One-shot: write dashboard nginx (+ oauth cfg) then exit.

Used by ``start.sh`` so the long-lived supervisor is shell, not a second
Python process holding Settings/Stack imports (~40MiB).
"""

from __future__ import annotations

import os
from pathlib import Path

from raft.core.core.config.paths import RaftHome
from raft.core.core.config.settings import SettingsLoader
from raft.core.core.config.settings.dashboard_config import DashboardConfig
from raft.core.lifecycle.dashboard.proxy_nginx import (
    DEFAULT_APP_PORT,
    DashboardProxyNginx,
)

from .process_oauth import DashboardOAuthProxyProcess

_CONF = Path("/tmp/raft-dashboard-nginx.conf")
_ENV = Path("/tmp/raft-dashboard.env")


def main() -> None:
    home = RaftHome().resolve()
    cfg = SettingsLoader().load(home).dashboard
    listen = _listen_port(cfg.port)
    app_port = _app_port()
    _log(f"auth.mode={cfg.auth.mode} listen={listen} app={app_port}")
    _write_nginx(cfg, listen=listen, app_port=app_port)
    if cfg.auth.mode == "oauth":
        DashboardOAuthProxyProcess().write_config(cfg)
    _write_env(auth_mode=cfg.auth.mode, listen=listen, app_port=app_port)
    _log(f"wrote {_ENV}")


def _write_nginx(cfg: DashboardConfig, *, listen: int, app_port: int) -> None:
    text = DashboardProxyNginx().render(cfg, listen=listen, app_port=app_port)
    _CONF.write_text(text, encoding="utf-8")
    _log(f"wrote {_CONF}")


def _write_env(*, auth_mode: str, listen: int, app_port: int) -> None:
    _ENV.write_text(
        f"AUTH_MODE={auth_mode}\n"
        f"LISTEN={listen}\n"
        f"APP_PORT={app_port}\n"
        f"NGINX_CONF={_CONF}\n",
        encoding="utf-8",
    )


def _listen_port(settings_port: int) -> int:
    env = (os.environ.get("RAFT_SERVE_PORT") or "").strip()
    return int(env) if env.isdigit() else settings_port


def _app_port() -> int:
    env = (os.environ.get("RAFT_DASHBOARD_APP_PORT") or "").strip()
    return int(env) if env.isdigit() else DEFAULT_APP_PORT


def _log(msg: str) -> None:
    print(f"dashboard: {msg}", flush=True)


if __name__ == "__main__":  # pragma: no cover
    main()
