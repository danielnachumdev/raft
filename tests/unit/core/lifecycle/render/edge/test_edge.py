"""Edge handlers and readiness strategy."""

from pathlib import Path
from unittest.mock import MagicMock

import pytest

from raft.core.core.config.settings.types import EdgeConfig, EdgeStream
from raft.core.core.models.manifest import AppSpec
from raft.core.core.models.ports import PortSpec
from raft.core.core.models.readiness_spec import ReadinessSpec
from raft.core.lifecycle.deploy.readiness import ReadinessStrategy
from raft.core.lifecycle.render.edge import (
    EdgeHandlers,
    HostEdge,
    HttpEdge,
    StreamEdge,
    TlsEdge,
)

from tests.unit.base import RaftTestCase, AppMakers


class TestEdgeHandlers(RaftTestCase):
    def test_http_edge(self) -> None:
        app = AppMakers.make_app("web", public_host="web.example.com")
        spec = AppSpec(
            ports=(PortSpec(name="http", container_port=80, expose="http"),),
        )
        frag = HttpEdge().contribute(app, spec, spec.ports[0], edge=EdgeConfig())
        assert "web-http.conf" in frag.upstreams
        assert any("server_name web.example.com" in line for line in frag.router_servers)
        assert not any("client_max_body_size" in line for line in frag.router_servers)

    def test_http_edge_emits_client_max_body_size(self) -> None:
        app = AppMakers.make_app("web", public_host="web.example.com")
        spec = AppSpec(
            ports=(PortSpec(name="http", container_port=80, expose="http"),),
            client_max_body_size="5m",
        )
        frag = HttpEdge().contribute(app, spec, spec.ports[0], edge=EdgeConfig())
        joined = "\n".join(frag.router_servers)
        assert "client_max_body_size 5m;" in joined
        assert joined.index("server_name") < joined.index("client_max_body_size")

    def test_tls_edge_requires_https(self) -> None:
        app = AppMakers.make_app("web", public_host="web.example.com")
        home = self.tmp_path
        spec = AppSpec(
            ports=(PortSpec(name="http", container_port=80, expose="http"),),
            tls="origin",
        )
        with pytest.raises(RuntimeError, match="edge.https"):
            TlsEdge().contribute_app(app, spec, edge=EdgeConfig(https=None), data_home=home)
        frag = TlsEdge().contribute_app(app, spec, edge=EdgeConfig(), data_home=home)
        assert "web.conf" in frag.gate_tls
        assert "client_max_body_size" not in frag.gate_tls["web.conf"]

    def test_tls_edge_emits_client_max_body_size(self) -> None:
        app = AppMakers.make_app("web", public_host="web.example.com")
        home = self.tmp_path
        spec = AppSpec(
            ports=(PortSpec(name="http", container_port=80, expose="http"),),
            tls="origin",
            client_max_body_size="5m",
        )
        frag = TlsEdge().contribute_app(app, spec, edge=EdgeConfig(), data_home=home)
        conf = frag.gate_tls["web.conf"]
        assert "client_max_body_size 5m;" in conf
        assert conf.index("server_name") < conf.index("client_max_body_size")

    def test_tls_acme_requires_http_and_https(self) -> None:
        app = AppMakers.make_app("web", public_host="web.example.com")
        home = self.tmp_path
        spec = AppSpec(
            ports=(PortSpec(name="http", container_port=80, expose="http"),),
            tls="acme",
        )
        self._assert_acme_edge_required(app, spec, home)
        self._assert_acme_tls_when_pems(app, spec, home)

    def _assert_acme_edge_required(self, app, spec, home) -> None:
        with pytest.raises(RuntimeError, match="edge.http"):
            TlsEdge().contribute_app(
                app, spec, edge=EdgeConfig(http=None, https=443), data_home=home
            )
        with pytest.raises(RuntimeError, match="edge.https"):
            TlsEdge().contribute_app(
                app, spec, edge=EdgeConfig(http=80, https=None), data_home=home
            )
        assert TlsEdge().contribute_app(
            app, spec, edge=EdgeConfig(), data_home=home
        ).gate_tls == {}

    def _assert_acme_tls_when_pems(self, app, spec, home) -> None:
        d = home / "services" / "web" / "certs"
        d.mkdir(parents=True, exist_ok=True)
        (d / "acme.pem").write_text("pem\n", encoding="utf-8")
        (d / "acme.key").write_text("key\n", encoding="utf-8")
        frag = TlsEdge().contribute_app(app, spec, edge=EdgeConfig(), data_home=home)
        assert "acme.pem" in frag.gate_tls["web.conf"]
        assert "origin.pem" not in frag.gate_tls["web.conf"]

    def test_stream_edge_undeclared(self) -> None:
        app = AppMakers.make_app("mail", public_host="mail.example.com")
        port = PortSpec(
            name="smtp",
            container_port=25,
            expose="stream",
            public_port=25,
        )
        spec = AppSpec(ports=(port,))
        with pytest.raises(RuntimeError, match="not declared"):
            StreamEdge().contribute(app, spec, port, edge=EdgeConfig())

    def test_stream_and_host(self) -> None:
        app = AppMakers.make_app("mail", public_host="mail.example.com")
        smtp = PortSpec(
            name="smtp",
            container_port=25,
            expose="stream",
            public_port=25,
            proxy_protocol=True,
        )
        sub = PortSpec(
            name="submission",
            container_port=587,
            expose="host",
            public_port=587,
        )
        spec = AppSpec(ports=(smtp, sub))
        edge = EdgeConfig(streams=(EdgeStream(name="smtp", port=25, protocol="tcp"),))
        stream_frag = StreamEdge().contribute(app, spec, smtp, edge=edge)
        assert "proxy_protocol on" in stream_frag.gate_stream[0]
        host_frag = HostEdge().contribute(app, spec, sub, edge=edge)
        assert '"587:587"' in host_frag.host_publish

    def test_handler_for(self) -> None:
        assert EdgeHandlers.for_expose("http") is not None
        with pytest.raises(KeyError):
            EdgeHandlers.for_expose("bogus")


class TestReadinessStrategy(RaftTestCase):
    def test_http_and_tcp_and_none(self) -> None:
        self._assert_http_ready()
        self._assert_tcp_ready()
        self._assert_tcp_custom_timing()
        self._assert_none_ready()

    def _assert_http_ready(self) -> None:
        http = AppSpec(
            ports=(PortSpec(name="http", container_port=80, expose="http"),),
            readiness=ReadinessSpec(type="http", port="http", path="/ready"),
        )
        s = ReadinessStrategy.from_spec(http)
        assert s.healthcheck_test()[0] == "CMD-SHELL"
        shell = s.healthcheck_test()[1]
        assert "/ready" in shell
        assert "wget" in shell and "curl" in shell and "python3" in shell
        assert "/dev/tcp/" in shell and "bash" in shell

    def _smtp_spec(self, **ready_kw) -> AppSpec:
        return AppSpec(
            ports=(PortSpec(name="smtp", container_port=25, expose="stream", public_port=25),),
            readiness=ReadinessSpec(type="tcp", port="smtp", **ready_kw),
        )

    def _assert_tcp_ready(self) -> None:
        t = ReadinessStrategy.from_spec(self._smtp_spec())
        assert t.healthcheck_test()[0] == "CMD-SHELL"
        assert "nc -z" in t.healthcheck_test()[1]
        lines = t.healthcheck_compose_lines()
        assert "      start_period: 45s" in lines
        assert "      timeout: 5s" in lines
        assert "      retries: 15" in lines

    def _assert_tcp_custom_timing(self) -> None:
        lines = ReadinessStrategy.from_spec(
            self._smtp_spec(
                start_period_seconds=60, timeout_seconds=180, retries=10, interval_seconds=3
            )
        ).healthcheck_compose_lines()
        assert "      start_period: 60s" in lines
        assert "      interval: 3s" in lines
        assert "      retries: 10" in lines

    def _assert_none_ready(self) -> None:
        none = AppSpec(
            ports=(PortSpec(name="http", container_port=80, expose="http"),),
            readiness=ReadinessSpec(type="none"),
        )
        assert ReadinessStrategy.from_spec(none).healthcheck_test() is None
        assert ReadinessStrategy.from_spec(none).healthcheck_compose_lines() == []
        assert (
            ReadinessStrategy.from_spec(none).wait_predicate(
                AppMakers.make_app(), self.local_stack(), MagicMock()
            )
            is None
        )
