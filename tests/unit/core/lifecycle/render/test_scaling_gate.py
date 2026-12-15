"""Render emits gate holding/wake snippets for ``spec.scaling`` apps."""

from __future__ import annotations

import pytest

from raft.core.core.config.paths import PackageRootFinder
from raft.core.core.config.settings.types import EdgeConfig
from raft.core.core.errors.cta import OperatorError
from raft.core.core.models.app import App
from raft.core.core.models.manifest import AppSpec
from raft.core.core.models.ports import PortSpec
from raft.core.core.models.scaling_spec import ScalingSpec
from raft.core.lifecycle.render.scaling_gate import ScalingGate
from raft.core.lifecycle.render.scaling_holding import ScalingHoldingPages
from tests.shared.files import FileText

from tests.unit.base import RaftTestCase, AppliedInventory

_SCALING = {
    "idleSeconds": 60,
    "wakeTimeoutSeconds": 120,
    "minUpSeconds": 30,
}
_EDGE = EdgeConfig(http=80, https=443, streams=())
_CUSTOM_HOLDING = (
    '<!DOCTYPE html><html><head><meta http-equiv="refresh" content="2"></head>'
    "<body>demo-api waking</body></html>"
)


class TestScalingRender(RaftTestCase):
    def test_gate_http_includes_holding_and_wake(self) -> None:
        AppliedInventory.write_applied_app(self.tmp_path, "web", public_host="web.test", extra={"scaling": _SCALING})
        gen = self.render_applied(edge=_EDGE)
        FileText.contains(
            gen / "nginx/gate-http/listeners.conf",
            "scaling:web",
            "/usr/share/nginx/errors/holding.html",
            "/wake/web",
            "/activity/web",
            "server_name web.test",
            "holding-timeout.html",
        )
        conf = (gen / "nginx/gate-http/listeners.conf").read_text(encoding="utf-8")
        assert conf.index("web.zero") < conf.index("web.timeout")
        assert conf.count("/_raft_wake_web") >= 2
        assert "http-generated/holding" not in conf

    def test_custom_holding_page_copied_and_aliased(self) -> None:
        scaling = {**_SCALING, "holdingPage": ".raft/holding.html"}
        AppliedInventory.write_applied_app(self.tmp_path, "web", public_host="web.test", extra={"scaling": scaling})
        page = self.tmp_path / "services" / "web" / "checkout" / ".raft" / "holding.html"
        page.parent.mkdir(parents=True, exist_ok=True)
        page.write_text(_CUSTOM_HOLDING, encoding="utf-8")
        gen = self.render_applied(edge=_EDGE)
        dest = gen / "nginx/gate-http/holding/web.html"
        assert dest.is_file()
        assert "demo-api waking" in dest.read_text(encoding="utf-8")
        conf = (gen / "nginx/gate-http/listeners.conf").read_text(encoding="utf-8")
        assert ScalingHoldingPages.container_alias("web") in conf
        assert "/usr/share/nginx/errors/holding.html" not in conf
        assert "holding-timeout.html" in conf

    def test_custom_holding_page_missing_file_errors(self) -> None:
        scaling = {**_SCALING, "holdingPage": ".raft/holding.html"}
        AppliedInventory.write_applied_app(self.tmp_path, "web", public_host="web.test", extra={"scaling": scaling})
        with pytest.raises(OperatorError, match="holdingPage"):
            self.render_applied(edge=_EDGE)

    def test_timeout_location_enables_ssi_and_diag_alias(self) -> None:
        AppliedInventory.write_applied_app(self.tmp_path, "web", public_host="web.test", extra={"scaling": _SCALING})
        gen = self.render_applied(edge=_EDGE)
        conf = (gen / "nginx/gate-http/listeners.conf").read_text(encoding="utf-8")
        hold_loc = conf[
            conf.index("location = /_raft_hold_web") : conf.index(
                "location = /_raft_timeout_web"
            )
        ]
        timed_loc = conf[
            conf.index("location = /_raft_timeout_web") : conf.index(
                "location = /_raft_timeout_diag"
            )
        ]
        assert "ssi on;" not in hold_loc
        assert "ssi on;" in timed_loc
        assert "web.id" in conf

    def test_timeout_page_has_admin_cta_and_holding_does_not(self) -> None:
        errors = PackageRootFinder().find() / "nginx" / "errors"
        timeout = (errors / "holding-timeout.html").read_text(encoding="utf-8")
        holding = (errors / "holding.html").read_text(encoding="utf-8")
        assert "contact the administrator" in timeout
        assert 'include virtual="/_raft_timeout_diag"' in timeout
        assert "contact the administrator" not in holding
        assert "_raft_timeout_diag" not in holding

    def test_tls_scaling_snippet(self) -> None:
        AppliedInventory.write_applied_app(
            self.tmp_path,
            "web",
            public_host="web.test",
            tls="origin",
            extra={"scaling": _SCALING},
        )
        (self.tmp_path / "services" / "web" / "certs").mkdir(parents=True, exist_ok=True)
        gen = self.render_applied(edge=_EDGE)
        FileText.contains(
            gen / "nginx/gate-tls/web.conf",
            "/usr/share/nginx/errors/holding.html",
            "listen 443 ssl",
        )

    def test_contribute_http_skips(self) -> None:
        gate = ScalingGate()
        ports = (PortSpec(name="http", container_port=80, expose="http"),)
        spec = AppSpec(ports=ports, scaling=ScalingSpec(1, 1, 1))
        empty = App(name="x", public_host="", source="local", path="services/x/checkout")
        assert gate.contribute_http(empty, spec, edge=EdgeConfig(http=80)).gate_http == []
        hosted = App(name="y", public_host="y.test", source="local", path="services/y/checkout")
        assert gate.contribute_http(hosted, spec, edge=EdgeConfig(http=None)).gate_http == []

    def test_contribute_tls_emits_client_max_body_size(self) -> None:
        gate = ScalingGate()
        app = App(name="web", public_host="web.test", source="local", path="services/web/checkout")
        ports = (PortSpec(name="http", container_port=80, expose="http"),)
        plain = AppSpec(ports=ports, tls="origin", scaling=ScalingSpec(1, 1, 1))
        assert "client_max_body_size" not in gate.contribute_tls(app, plain)
        sized = AppSpec(
            ports=ports,
            tls="origin",
            scaling=ScalingSpec(1, 1, 1),
            client_max_body_size="5m",
        )
        conf = gate.contribute_tls(app, sized)
        assert "client_max_body_size 5m;" in conf

    def test_tls_scaling_requires_https(self) -> None:
        AppliedInventory.write_applied_app(
            self.tmp_path,
            "web",
            public_host="web.test",
            tls="origin",
            extra={"scaling": _SCALING},
        )
        with pytest.raises(Exception, match="edge.https"):
            self.render_applied(edge=EdgeConfig(http=80, https=None, streams=()))

    def test_acme_challenge_before_location_slash(self) -> None:
        AppliedInventory.write_applied_app(self.tmp_path, "web", public_host="web.test", extra={"scaling": _SCALING})
        gen = self.render_applied(edge=_EDGE)
        conf = (gen / "nginx/gate-http/listeners.conf").read_text(encoding="utf-8")
        assert "acme_challenge.inc" in conf
        assert conf.index("acme_challenge.inc") < conf.index("location /")
        product = PackageRootFinder().find() / "nginx" / "gate" / "proxy_router.inc"
        text = product.read_text(encoding="utf-8")
        assert "acme_challenge.inc" in text
        assert text.index("acme_challenge.inc") < text.index("location /")

    def test_tls_acme_scaling_redirect_when_certs_present(self) -> None:
        AppliedInventory.write_applied_app(
            self.tmp_path,
            "web",
            public_host="web.test",
            tls="acme",
            extra={"scaling": _SCALING},
        )
        d = self.tmp_path / "services" / "web" / "certs"
        d.mkdir(parents=True, exist_ok=True)
        (d / "acme.pem").write_text("pem\n", encoding="utf-8")
        (d / "acme.key").write_text("key\n", encoding="utf-8")
        gen = self.render_applied(edge=_EDGE)
        body = (gen / "nginx/gate-tls/web.conf").read_text(encoding="utf-8")
        assert "acme.pem" in body and "origin.pem" not in body
        http = (gen / "nginx/gate-http/listeners.conf").read_text(encoding="utf-8")
        assert "acme-redirect:web" in http and "scaling:web" not in http

    def test_tls_acme_scaling_skips_tls_without_pems(self) -> None:
        AppliedInventory.write_applied_app(
            self.tmp_path,
            "web",
            public_host="web.test",
            tls="acme",
            extra={"scaling": _SCALING},
        )
        gen = self.render_applied(edge=_EDGE)
        assert not (gen / "nginx/gate-tls/web.conf").is_file()
