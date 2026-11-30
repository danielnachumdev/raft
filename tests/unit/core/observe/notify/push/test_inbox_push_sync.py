"""Inbox push sync: seed seen set, push fresh items, prune."""

from unittest.mock import MagicMock

from raft.core.observe.inbox.item import InboxItem
from raft.core.observe.notify.push.inbox_push_sync import InboxPushSync
from raft.core.observe.notify.push.seen_store import InboxPushSeenStore
from tests.unit.base import RaftTestCase


def _item(item_id: str, source: str = "firewall-recommendation") -> InboxItem:
    return InboxItem(
        id=item_id,
        source=source,
        source_item_id=item_id.split(":", 1)[-1],
        title="t",
        summary="s",
        severity="info",
        href="/inbox",
        dismissible=True,
    )


class TestInboxPushSync(RaftTestCase):
    def test_first_tick_seeds_without_push(self) -> None:
        inbox = MagicMock()
        inbox.list_public.return_value = {
            "items": [_item("firewall-recommendation:a").to_public()]
        }
        delivery = MagicMock()
        seen = InboxPushSeenStore(self.tmp_path)
        InboxPushSync(
            self.tmp_path, inbox=inbox, seen=seen, delivery=delivery
        ).tick()
        assert "firewall-recommendation:a" in seen.list_ids()
        delivery.deliver_inbox_item.assert_not_called()

    def test_second_tick_pushes_new_items(self) -> None:
        seen = InboxPushSeenStore(self.tmp_path)
        seen.mark(["firewall-recommendation:a"])
        inbox = MagicMock()
        inbox.list_public.return_value = {
            "items": [
                _item("firewall-recommendation:a").to_public(),
                _item("firewall-recommendation:b").to_public(),
            ]
        }
        delivery = MagicMock()
        InboxPushSync(
            self.tmp_path, inbox=inbox, seen=seen, delivery=delivery
        ).tick()
        delivery.deliver_inbox_item.assert_called_once()
        assert delivery.deliver_inbox_item.call_args.kwargs["item_id"] == (
            "firewall-recommendation:b"
        )
        assert "firewall-recommendation:b" in seen.list_ids()

    def test_tick_swallows_errors(self) -> None:
        inbox = MagicMock()
        inbox.list_public.side_effect = RuntimeError("boom")
        InboxPushSync(self.tmp_path, inbox=inbox).tick()
