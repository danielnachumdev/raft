"""CRUD for host Web Push subscriptions (serve adapter uses this)."""

from pathlib import Path
from typing import Any, Dict, Mapping, Optional

from raft.core.core.errors.cta import OperatorError
from raft.core.platform.locking import PushLock

from .subscription_store import PushSubscriptionStore
from .vapid_store import VapidKeyStore


class PushSubscriptionService:
    """Validate and persist browser push subscriptions."""

    def __init__(
        self,
        home: Path,
        *,
        store: Optional[PushSubscriptionStore] = None,
        keys: Optional[VapidKeyStore] = None,
    ) -> None:
        self._home = home
        self._store = store or PushSubscriptionStore(home)
        self._keys = keys or VapidKeyStore(home)

    def vapid_public(self) -> Dict[str, str]:
        return {"publicKey": self._keys.public_key()}

    def list_public(self) -> Dict[str, Any]:
        rows = [
            {
                "id": row["id"],
                "endpoint": row["endpoint"],
                "userAgent": row.get("user_agent"),
                "createdAt": row.get("created_at"),
                "updatedAt": row.get("updated_at"),
            }
            for row in self._store.list()
        ]
        return {"subscriptions": rows}

    def upsert(self, body: Mapping[str, Any]) -> Dict[str, Any]:
        endpoint, p256dh, auth = self._require_keys(body)
        user_agent = body.get("userAgent") or body.get("user_agent")
        with PushLock(self._home):
            row = self._store.upsert(
                endpoint=endpoint,
                p256dh=p256dh,
                auth=auth,
                user_agent=str(user_agent) if user_agent else None,
            )
        return {
            "id": row["id"],
            "endpoint": row["endpoint"],
            "userAgent": row.get("user_agent"),
            "createdAt": row.get("created_at"),
            "updatedAt": row.get("updated_at"),
        }

    def delete(self, subscription_id: str) -> None:
        with PushLock(self._home):
            ok = self._store.delete(subscription_id)
        if not ok:
            raise KeyError(subscription_id)

    def _require_keys(self, body: Mapping[str, Any]) -> tuple[str, str, str]:
        endpoint = str(body.get("endpoint") or "").strip()
        keys = body.get("keys") if isinstance(body.get("keys"), Mapping) else {}
        p256dh = str(keys.get("p256dh") or "").strip()
        auth = str(keys.get("auth") or "").strip()
        if not endpoint.lower().startswith("https://"):
            raise OperatorError(
                "subscription endpoint must be https://.\n"
                "Fix: use the PushSubscription.endpoint from the browser",
                has_fix=False,
            )
        if not p256dh or not auth:
            raise OperatorError(
                "subscription keys.p256dh and keys.auth are required.\n"
                "Fix: pass PushSubscription.toJSON().keys",
                has_fix=False,
            )
        return endpoint, p256dh, auth
