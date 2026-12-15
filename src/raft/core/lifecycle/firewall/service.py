"""Persist ordered firewall rules then render + reload gate nginx."""

from typing import TYPE_CHECKING, Any, Dict, Mapping, Optional

from raft.core.core.models.firewall import FirewallDocument
from raft.core.core.models.stack import Stack
from raft.core.core.models.state.ops_event_store import OpsEventStore
from raft.core.lifecycle.render.firewall import FirewallEffective
from .eligibility import FirewallEligibility
from .from_inspection import InspectionFirewall
from .recommendations import FirewallRecommendations
from .store_write import FirewallDocumentWriter

if TYPE_CHECKING:
    from raft.core.lifecycle.deploy.orchestrator import Orchestrator


class FirewallService:
    """Durable firewall CRUD + import/export + recommendations + apply."""

    def __init__(
        self,
        stack: Stack,
        *,
        orchestrator: Optional["Orchestrator"] = None,
    ) -> None:
        self._stack = stack
        self._orch = orchestrator
        self._writer = FirewallDocumentWriter(stack.root)
        self._eligibility = FirewallEligibility(stack)
        self._recommendations = FirewallRecommendations(stack.root)
        self._inspection = InspectionFirewall(stack)

    def bind_stack(self, stack: Stack) -> None:
        """Adopt a reloaded registry (serve out-of-band apply/delete)."""
        self._stack = stack
        self._orch = None
        self._writer = FirewallDocumentWriter(stack.root)
        self._eligibility = FirewallEligibility(stack)
        self._recommendations = FirewallRecommendations(stack.root)
        self._inspection = InspectionFirewall(stack)

    def get(self) -> Dict[str, Any]:
        return FirewallEffective(self._stack.root).document.to_public()

    def put(self, body: Mapping[str, Any]) -> Dict[str, Any]:
        result = self._writer.put(body)
        self._apply()
        self._record_ops_event(result)
        return {**result, "applied": True}

    def export_document(self) -> Dict[str, Any]:
        return FirewallEffective(self._stack.root).document.to_export()

    def import_document(self, body: Mapping[str, Any]) -> Dict[str, Any]:
        document = FirewallDocument.from_mapping(
            body, path="firewall.import", source="firewall"
        )
        return self.put(document.to_export())

    def services(self) -> Dict[str, Any]:
        self.bind_stack(Stack.load_apps(self._stack.root))
        apps = []
        for app in self._stack.apps:
            meta = self._eligibility.meta(app.name)
            if meta.get("supported"):
                apps.append(
                    {"name": app.name, "publicHost": meta.get("publicHost")}
                )
        dash = self._eligibility.meta("raft-dashboard")
        if dash.get("supported"):
            apps.append(
                {
                    "name": "raft-dashboard",
                    "publicHost": dash.get("publicHost"),
                }
            )
        return {"services": [{"name": "any", "label": "Any (edge-wide)"}, *apps]}

    def recommendations(self) -> Dict[str, Any]:
        return self._recommendations.list_public()

    def dismiss_recommendation(self, recommendation_id: str) -> Dict[str, Any]:
        return self._recommendations.dismiss(recommendation_id)

    def inspection_draft(
        self, *, client_ip: str, service: str = "", action: str = "deny"
    ) -> Dict[str, Any]:
        return self._inspection.draft(
            client_ip=client_ip, service=service, action=action
        )

    def apply_from_inspection(self, body: Mapping[str, Any]) -> Dict[str, Any]:
        document = self._inspection.apply_rule(body.get("rule") or body)
        return self.put(document.to_export())

    def remove_from_inspection(self, body: Mapping[str, Any]) -> Dict[str, Any]:
        document = self._inspection.remove_for_client(
            client_ip=str(body.get("client_ip") or ""),
            rule_id=str(body.get("rule_id") or ""),
        )
        return self.put(document.to_export())

    def _apply(self) -> None:
        self._orchestrator().render()

    def _orchestrator(self) -> "Orchestrator":
        if self._orch is not None:
            return self._orch
        from raft.core.lifecycle.deploy.orchestrator import Orchestrator

        self._orch = Orchestrator(self._stack)
        return self._orch

    def _record_ops_event(self, result: Mapping[str, Any]) -> None:
        rules = result.get("rules")
        count = len(rules) if isinstance(rules, list) else 0
        OpsEventStore(self._stack.root).record_firewall_apply(rule_count=count)
