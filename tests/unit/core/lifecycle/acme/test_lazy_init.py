"""Lazy ``raft.core.lifecycle.acme`` package exports."""

import pytest

import raft.core.lifecycle.acme as acme_pkg
from raft.core.lifecycle.acme.paths import AcmePaths
from tests.unit.base import RaftTestCase


class TestAcmeLazyInit(RaftTestCase):
    def test_getattr_resolves_paths(self) -> None:
        assert acme_pkg.AcmePaths is AcmePaths

    def test_getattr_unknown_raises(self) -> None:
        with pytest.raises(AttributeError, match="no attribute"):
            getattr(acme_pkg, "NotARealExport")
