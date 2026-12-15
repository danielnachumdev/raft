"""Dashboard prepare one-shot (shell supervisor bootstrap)."""

from pathlib import Path
from unittest.mock import patch

from raft.services.dashboard import prepare
from tests.unit.base import RaftTestCase


class TestDashboardPrepare(RaftTestCase):
    def test_main_writes_nginx_and_env(self) -> None:
        home = Path(self.tmp_path)
        (home / "host").mkdir(parents=True, exist_ok=True)
        (home / "host" / "settings.yaml").write_text(
            "dashboard:\n  auth:\n    mode: none\n", encoding="utf-8"
        )
        conf = home / "nginx.conf"
        env_path = home / "dashboard.env"
        with patch("raft.services.dashboard.prepare.RaftHome") as home_cls:
            home_cls.return_value.resolve.return_value = home
            with patch("raft.services.dashboard.prepare._CONF", conf):
                with patch("raft.services.dashboard.prepare._ENV", env_path):
                    prepare.main()
        text = conf.read_text(encoding="utf-8")
        assert "listen" in text
        env = env_path.read_text(encoding="utf-8")
        assert "AUTH_MODE=none" in env
        assert "APP_PORT=" in env

    def test_main_oauth_writes_proxy_cfg(self) -> None:
        home = Path(self.tmp_path)
        (home / "host").mkdir(parents=True, exist_ok=True)
        (home / "host" / "settings.yaml").write_text(
            "dashboard:\n  auth:\n    mode: oauth\n", encoding="utf-8"
        )
        conf = home / "nginx.conf"
        env_path = home / "dashboard.env"
        with patch("raft.services.dashboard.prepare.RaftHome") as home_cls:
            home_cls.return_value.resolve.return_value = home
            with patch("raft.services.dashboard.prepare._CONF", conf):
                with patch("raft.services.dashboard.prepare._ENV", env_path):
                    with patch(
                        "raft.services.dashboard.prepare.DashboardOAuthProxyProcess"
                    ) as oauth_cls:
                        prepare.main()
                        oauth_cls.return_value.write_config.assert_called_once()
        assert "AUTH_MODE=oauth" in env_path.read_text(encoding="utf-8")
