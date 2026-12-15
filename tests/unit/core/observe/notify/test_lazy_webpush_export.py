"""Lazy WebPushStrategy re-exports on notify package inits."""

import pytest

import raft.core.observe.notify as notify_pkg
import raft.core.observe.notify.strategies as strategies_pkg
from raft.core.observe.notify.strategies.webpush import WebPushStrategy
from tests.unit.base import RaftTestCase


class TestLazyWebPushExport(RaftTestCase):
    def test_notify_package_getattr(self) -> None:
        assert notify_pkg.WebPushStrategy is WebPushStrategy

    def test_strategies_package_getattr(self) -> None:
        assert strategies_pkg.WebPushStrategy is WebPushStrategy

    def test_unknown_export_raises(self) -> None:
        with pytest.raises(AttributeError, match="no attribute"):
            getattr(notify_pkg, "NotARealExport")
        with pytest.raises(AttributeError, match="no attribute"):
            getattr(strategies_pkg, "NotARealExport")
