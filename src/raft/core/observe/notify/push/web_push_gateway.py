"""Raw Web Push POSTs via pywebpush."""

import logging
from pathlib import Path
from typing import Any, Optional

from .vapid_store import VapidKeyStore

logger = logging.getLogger(__name__)


class WebPushGateway:
    """Transport-level encrypted push send."""

    def __init__(
        self,
        home: Path,
        *,
        keys: Optional[VapidKeyStore] = None,
    ) -> None:
        self._keys = keys or VapidKeyStore(home)

    def post(
        self,
        *,
        endpoint: str,
        p256dh: str,
        auth: str,
        payload: str,
        ttl: int = 86400,
    ) -> int:
        # pywebpush pulls cryptography; keep it off the serve import path.
        from pywebpush import WebPushException, webpush

        try:
            return self._send(webpush, endpoint, p256dh, auth, payload, ttl)
        except WebPushException as exc:
            status = self._status_from_exception(exc)
            if status is not None:
                return status
            raise

    def _send(
        self, webpush, endpoint, p256dh, auth, payload, ttl
    ) -> int:
        response = webpush(
            subscription_info={
                "endpoint": endpoint,
                "keys": {"p256dh": p256dh, "auth": auth},
            },
            data=payload,
            vapid_private_key=self._keys.private_key(),
            vapid_claims={"sub": self._keys.subject()},
            ttl=ttl,
            timeout=10.0,
        )
        if response is None or isinstance(response, str):
            return 201
        return int(getattr(response, "status_code", 201))

    @staticmethod
    def _status_from_exception(exc: Any) -> Optional[int]:
        response: Any = getattr(exc, "response", None)
        if response is None:
            return None
        code = getattr(response, "status_code", None)
        return int(code) if code is not None else None
