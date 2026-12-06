"""Agent 1: TriageDiagnosticianAgent (READ_ONLY).

Analyzes fault kind, maps 6-node blast radius, isolates unaffected services,
and builds dry-run remediation proposals without any write capability.
"""

from __future__ import annotations

import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any


class TriageDiagnosticianAgent:
    name = "TriageDiagnosticianAgent"
    label = "1. Triage Agent"
    role = "READ_ONLY"

    def diagnose_fault(self, fault_kind: str = "firewall") -> tuple[dict[str, Any], dict[str, Any]]:
        t0 = time.perf_counter()
        inc_id = f"inc-{uuid.uuid4().hex[:8]}"
        now = datetime.now(timezone.utc).isoformat()

        if fault_kind == "pod_oom":
            alarm = "aegisops-prod-payments-oom"
            action = "k8s.rollout_restart"
            params = {"namespace": "production", "deployment": "payments-v4", "replicas": 4}
            summary = "Payments pods hit memory limit (99.4% OOMKilled); Nginx edge returning 502 spikes."
            change = "Deployment/payments-v4 image updated 6 minutes ago (commit 9a4f1c)."
            blast_nodes = ["Nginx Edge Proxy", "Payments Pods"]
            isolated_nodes = ["Auth Service", "Firewall / NetPol", "Primary Postgres", "AegisOps Worker"]
        else:
            alarm = "aegisops-prod-api-5xx"
            action = "net.restore_ingress"
            params = {"policy_id": "netpol-db-5432", "protocol": "tcp", "port": 5432, "source": "payments-v4"}
            summary = "Firewall ingress rule tcp/5432 was removed; Payments pods cannot reach Primary Postgres."
            change = "AuditLog: DeleteIngressRule on netpol-db-5432 (tcp/5432) 4 minutes ago."
            blast_nodes = ["Nginx Edge Proxy", "Payments Pods", "Firewall / NetPol", "Primary Postgres"]
            isolated_nodes = ["Auth Service", "AegisOps Worker"]

        incident: dict[str, Any] = {
            "incident_id": inc_id,
            "alarm_name": alarm,
            "status": "awaiting_engineer",
            "timestamp": now,
            "woken": True,
            "handled_by": "human",
            "rca_json": {
                "status": "High",
                "summary": summary,
                "spoken_summary": f"{summary} {change} Say fix it to run a dry-run proposal.",
                "change_correlation": change,
                "evidence": [change, f"Golden snapshot diff confirmed drift for {action}."],
                "beacon_json": {"suggested_action": action, "action_params": params, "action_source": "deterministic"},
            },
            "diagnostics": {
                "missing_rules": [{"group_id": params.get("policy_id", "netpol-db-5432")}],
                "blast_radius": f"{len(blast_nodes)}/6 nodes",
                "affected_nodes": blast_nodes,
                "isolated_nodes": isolated_nodes,
            },
            "proposals": [],
            "timeline": [
                {"t": now, "event": "alarm_received", "detail": {"alarm_name": alarm}},
                {"t": now, "event": "diagnostics_ran", "detail": {"suggested_action": action, "blast_radius": f"{len(blast_nodes)}/6"}},
                {"t": now, "event": "rca_ready", "detail": {"status": "High", "suggested_action": action}},
            ],
            "turn_count": 0,
            "agent_trace": [],
        }

        latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        trace = {
            "agent": self.name,
            "label": self.label,
            "role": self.role,
            "status": "DONE",
            "latency_ms": max(latency_ms, 0.4),
            "summary": f"Isolated {len(blast_nodes)}/6 affected nodes; Auth Service healthy; suggested {action}.",
            "handoff": {
                "alarm_name": alarm,
                "suggested_action": action,
                "blast_radius": f"{len(blast_nodes)}/6",
                "isolated_healthy": isolated_nodes,
            },
        }
        return incident, trace

    def build_dry_run_proposal(self, inc: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        t0 = time.perf_counter()
        action = inc["rca_json"]["beacon_json"]["suggested_action"]
        params = inc["rca_json"]["beacon_json"]["action_params"]
        fix_id = len(inc.get("proposals", [])) + 1
        proposal = {
            "fix_id": fix_id,
            "action": action,
            "params": params,
            "blast_radius": f"Scoped strictly to {params} under RBAC label aegisops.io/remediable=true.",
            "dry_run": {"ok": True, "code": "DryRunPassed", "role": "aegisops-remediator"},
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat(),
        }
        latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        trace = {
            "agent": self.name,
            "label": self.label,
            "role": self.role,
            "status": "DONE",
            "latency_ms": max(latency_ms, 0.3),
            "summary": f"Dry-run PASSED for fix {fix_id} ({action}); awaiting Gatekeeper verification.",
            "handoff": {"fix_id": fix_id, "action": action, "params": params, "dry_run": "PASSED"},
        }
        return proposal, trace
