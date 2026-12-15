"""Dashboard/serve cold import must not pull ACME client or pywebpush."""

import sys
from unittest import TestCase


class TestServeImportFootprint(TestCase):
    def test_serve_app_factory_skips_heavy_optional_deps(self) -> None:
        banned = ("acme", "acme.client", "pywebpush", "py_vapid", "cryptography")
        before = {name for name in banned if name in sys.modules}
        from raft.services.serve.http import ServeAppFactory  # noqa: F401

        loaded = [name for name in banned if name in sys.modules and name not in before]
        assert loaded == [], f"unexpected heavy imports: {loaded}"

    def test_acme_paths_skips_acme_client(self) -> None:
        sys.modules.pop("acme.client", None)
        sys.modules.pop("acme", None)
        from raft.core.lifecycle.acme.paths import AcmePaths  # noqa: F401

        assert "acme.client" not in sys.modules
