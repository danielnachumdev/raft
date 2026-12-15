"""Lazy DoctorRead export on ``raft.core.observe.read``."""

import pytest

import raft.core.observe.read as read_pkg
from raft.core.observe.read.doctor import DoctorRead
from tests.unit.base import RaftTestCase


class TestLazyDoctorExport(RaftTestCase):
    def test_getattr_resolves_doctor_read(self) -> None:
        assert read_pkg.DoctorRead is DoctorRead

    def test_getattr_unknown_raises(self) -> None:
        with pytest.raises(AttributeError, match="no attribute"):
            getattr(read_pkg, "NotARealExport")
