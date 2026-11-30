"""Web Push channel settings validation (no required secrets in YAML)."""

from typing import Any, Mapping


class WebPushSettings:
    """Accept empty or note-only settings for the webpush strategy."""

    def validate(self, settings: Mapping[str, Any]) -> None:
        _ = settings
