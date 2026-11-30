"""FastAPI handlers for notification channel CRUD + strategy catalog."""

from typing import Any, Dict, Optional

from fastapi import Body, Depends, HTTPException

from raft.core.core.errors.cta import OperatorError
from raft.core.core.models.stack import Stack
from raft.core.observe.notify.catalogs import NotificationCatalogs
from raft.core.observe.notify.push.matrix_service import DeliveryMatrixService
from raft.core.observe.notify.push.subscription_service import (
    PushSubscriptionService,
)
from raft.core.observe.notify.registry import NotificationRegistry
from raft.core.observe.notify.settings_write import NotificationsSettingsWriter
from raft.core.observe.notify.tester import NotificationsTester
from raft.services.serve.auth.require import require_read, require_write


class ServeNotificationsApi:
    """Localhost JSON API over ``host/notifications.yaml`` + push delivery."""

    def __init__(
        self,
        stack: Stack,
        *,
        registry: Optional[NotificationRegistry] = None,
        writer: Optional[NotificationsSettingsWriter] = None,
        tester: Optional[NotificationsTester] = None,
        matrix: Optional[DeliveryMatrixService] = None,
        push: Optional[PushSubscriptionService] = None,
    ) -> None:
        self.stack = stack
        self._registry = registry or NotificationCatalogs.default(stack.root)
        self._settings = writer or NotificationsSettingsWriter(
            stack.root, registry=self._registry
        )
        self._tester = tester or NotificationsTester(
            stack.root, registry=self._registry
        )
        self._matrix = matrix or DeliveryMatrixService(stack.root)
        self._push = push or PushSubscriptionService(stack.root)

    def register(self, app) -> None:
        app.state.raft_home = self.stack.root
        read = Depends(require_read("notifications"))
        write = Depends(require_write("notifications"))
        self._register_channels(app, read, write)
        self._register_delivery(app, read, write)

    def _register_channels(self, app, read, write) -> None:
        app.get("/api/notifications/channels", dependencies=[read])(self.api_list)
        app.get("/api/notifications/channels/{channel_id}", dependencies=[read])(
            self.api_get
        )
        app.post("/api/notifications/channels", dependencies=[write])(self.api_create)
        app.put("/api/notifications/channels/{channel_id}", dependencies=[write])(
            self.api_update
        )
        app.delete("/api/notifications/channels/{channel_id}", dependencies=[write])(
            self.api_delete
        )
        app.post(
            "/api/notifications/channels/{channel_id}/test", dependencies=[write]
        )(self.api_test)
        app.get("/api/notifications/strategies", dependencies=[read])(
            self.api_strategies
        )

    def _register_delivery(self, app, read, write) -> None:
        app.get("/api/notifications/delivery", dependencies=[read])(
            self.api_delivery_get
        )
        app.patch("/api/notifications/delivery", dependencies=[write])(
            self.api_delivery_patch
        )
        app.get("/api/notifications/push/vapid-public-key", dependencies=[read])(
            self.api_vapid
        )
        app.get("/api/notifications/push/subscriptions", dependencies=[read])(
            self.api_push_list
        )
        app.post("/api/notifications/push/subscriptions", dependencies=[write])(
            self.api_push_upsert
        )
        app.delete(
            "/api/notifications/push/subscriptions/{subscription_id}",
            dependencies=[write],
        )(self.api_push_delete)

    def api_list(self) -> Dict[str, Any]:
        return self._settings.list_public()

    def api_get(self, channel_id: str) -> Dict[str, Any]:
        try:
            return self._settings.get_public(channel_id)
        except KeyError as exc:
            raise self._missing(channel_id) from exc

    def api_create(self, body: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
        try:
            return self._settings.create(body)
        except OperatorError as exc:
            raise self._bad(exc) from exc

    def api_update(
        self, channel_id: str, body: Dict[str, Any] = Body(...)
    ) -> Dict[str, Any]:
        try:
            return self._settings.update(channel_id, body)
        except KeyError as exc:
            raise self._missing(channel_id) from exc
        except OperatorError as exc:
            raise self._bad(exc) from exc

    def api_delete(self, channel_id: str) -> Dict[str, Any]:
        try:
            self._settings.delete(channel_id)
        except KeyError as exc:
            raise self._missing(channel_id) from exc
        return {"ok": True, "deleted": channel_id}

    def api_test(self, channel_id: str) -> Dict[str, Any]:
        try:
            deliveries = self._tester.send(channel_id)
        except KeyError as exc:
            raise self._missing(channel_id) from exc
        except OperatorError as exc:
            raise self._bad(exc) from exc
        return self._tester.public_response(deliveries)

    def api_strategies(self) -> Dict[str, Any]:
        return {"strategies": self._registry.catalog()}

    def api_delivery_get(self) -> Dict[str, Any]:
        return self._matrix.get_public()

    def api_delivery_patch(self, body: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
        try:
            return self._matrix.patch(body)
        except OperatorError as exc:
            raise self._bad(exc) from exc

    def api_vapid(self) -> Dict[str, Any]:
        return self._push.vapid_public()

    def api_push_list(self) -> Dict[str, Any]:
        return self._push.list_public()

    def api_push_upsert(self, body: Dict[str, Any] = Body(...)) -> Dict[str, Any]:
        try:
            return self._push.upsert(body)
        except OperatorError as exc:
            raise self._bad(exc) from exc

    def api_push_delete(self, subscription_id: str) -> Dict[str, Any]:
        try:
            self._push.delete(subscription_id)
        except KeyError as exc:
            raise HTTPException(
                status_code=404,
                detail=(
                    f"push subscription '{subscription_id}' not found. "
                    "Fix: GET /api/notifications/push/subscriptions"
                ),
            ) from exc
        return {"ok": True, "deleted": subscription_id}

    @staticmethod
    def _missing(channel_id: str) -> HTTPException:
        return HTTPException(
            status_code=404,
            detail=(
                f"notification channel '{channel_id}' not found. "
                f"Fix: GET /api/notifications/channels"
            ),
        )

    @staticmethod
    def _bad(exc: OperatorError) -> HTTPException:
        return HTTPException(status_code=400, detail=str(exc))
