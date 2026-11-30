"""Delivery matrix defaults and patch persistence."""

import pytest

from raft.core.core.errors.cta import OperatorError
from raft.core.observe.notify.push.matrix_service import DeliveryMatrixService
from raft.core.observe.notify.push.matrix_store import DeliveryMatrixStore
from raft.core.observe.notify.push.surfaces import CHANNEL_PUSH, DeliverySurfaces
from tests.unit.base import RaftTestCase


class TestDeliveryMatrixStore(RaftTestCase):
    def test_defaults_inbox_on_push_off(self) -> None:
        store = DeliveryMatrixStore(self.tmp_path)
        matrix = store.load()
        for surface in DeliverySurfaces.ids():
            assert matrix[surface]["inbox"] is True
            assert matrix[surface]["push"] is False

    def test_allows_reads_persisted_toggle(self) -> None:
        store = DeliveryMatrixStore(self.tmp_path)
        store.save({"alert.firing": {"inbox": True, "push": True}})
        assert store.allows("alert.firing", CHANNEL_PUSH) is True

    def test_service_patch_unknown_surface_errors(self) -> None:
        service = DeliveryMatrixService(self.tmp_path)
        with pytest.raises(OperatorError, match="Unknown delivery surface"):
            service.patch({"matrix": {"nope.kind": {"push": True}}})

    def test_service_round_trip(self) -> None:
        service = DeliveryMatrixService(self.tmp_path)
        out = service.patch({"matrix": {"heal.escalate": {"push": True}}})
        assert out["matrix"]["heal.escalate"]["push"] is True
        assert out["matrix"]["heal.escalate"]["inbox"] is True
        assert len(out["surfaces"]) == len(DeliverySurfaces.all())
