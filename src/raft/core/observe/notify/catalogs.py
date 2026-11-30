"""Shipped notification strategy catalogs (composition root)."""

from pathlib import Path
from typing import Optional

from .registry import NotificationRegistry
from .strategies.email import EmailStrategy
from .strategies.webhook import WebhookStrategy
from .strategies.webpush import WebPushStrategy
from .strategies.whatsapp import WhatsAppStrategy


class NotificationCatalogs:
    """Register concrete strategies for serve catalog + Notifier defaults."""

    @staticmethod
    def default(home: Optional[Path] = None) -> NotificationRegistry:
        registry = NotificationRegistry()
        registry.register(WebhookStrategy())
        registry.register(EmailStrategy())
        registry.register(WhatsAppStrategy())
        registry.register(WebPushStrategy(home))
        return registry
