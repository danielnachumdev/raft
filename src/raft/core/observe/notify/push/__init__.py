"""Web Push + surface×channel delivery matrix for the operator PWA.

Import concrete modules (``delivery_service``, ``matrix_store``, …) from their
owning files — keep this barrel free of inbox/controller edges to avoid cycles.
"""

from .surfaces import CHANNEL_INBOX, CHANNEL_PUSH, CHANNELS, DeliverySurfaces

__all__ = [
    "CHANNEL_INBOX",
    "CHANNEL_PUSH",
    "CHANNELS",
    "DeliverySurfaces",
]
