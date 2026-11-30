"""Canonical notification surfaces × delivery channels for the matrix UI."""

from dataclasses import dataclass
from typing import List, Tuple

CHANNEL_INBOX = "inbox"
CHANNEL_PUSH = "push"
CHANNELS: Tuple[str, ...] = (CHANNEL_INBOX, CHANNEL_PUSH)

GROUP_EVENT = "event"
GROUP_INBOX = "inbox"


@dataclass(frozen=True)
class DeliverySurface:
    """One matrix row: stable id, operator label, grouping."""

    id: str
    label: str
    group: str


class DeliverySurfaces:
    """Catalog of event kinds + inbox sources (option 3: union)."""

    _ROWS: Tuple[DeliverySurface, ...] = (
        DeliverySurface("heal.escalate", "Heal escalate", GROUP_EVENT),
        DeliverySurface("scale.wake_timeout", "Scale wake timeout", GROUP_EVENT),
        DeliverySurface("acme.last_error", "ACME error", GROUP_EVENT),
        DeliverySurface("serve.deploy_failed", "Deploy failed", GROUP_EVENT),
        DeliverySurface("alert.firing", "Alert firing", GROUP_EVENT),
        DeliverySurface("alert.resolved", "Alert resolved", GROUP_EVENT),
        DeliverySurface(
            "inbox.firewall-recommendation",
            "Firewall recommendations",
            GROUP_INBOX,
        ),
        DeliverySurface(
            "inbox.alerts-recommendation",
            "Alert setup recommendations",
            GROUP_INBOX,
        ),
    )

    @classmethod
    def all(cls) -> Tuple[DeliverySurface, ...]:
        return cls._ROWS

    @classmethod
    def ids(cls) -> frozenset[str]:
        return frozenset(row.id for row in cls._ROWS)

    @classmethod
    def public(cls) -> List[dict]:
        return [
            {"id": row.id, "label": row.label, "group": row.group}
            for row in cls._ROWS
        ]

    @staticmethod
    def inbox_source_surface(source_id: str) -> str:
        return f"inbox.{source_id}"
