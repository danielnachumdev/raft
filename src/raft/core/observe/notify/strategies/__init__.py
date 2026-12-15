"""Concrete NotificationStrategy implementations."""

from typing import Any

from .email import EmailStrategy
from .webhook import WebhookStrategy
from .whatsapp import WhatsAppStrategy

__all__ = [
    "EmailStrategy",
    "WebhookStrategy",
    "WebPushStrategy",
    "WhatsAppStrategy",
]


def __getattr__(name: str) -> Any:
    if name != "WebPushStrategy":
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    from .webpush import WebPushStrategy

    globals()[name] = WebPushStrategy
    return WebPushStrategy
