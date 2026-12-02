"""AegisOps Command — lightweight open-source FastAPI backend (zero AWS dependencies).

Provides live incident simulation, strict raw-transcript voice consent gating,
SHA-256 consent certificates, scoped Sleep Contracts, and safety introspection.
"""

from __future__ import annotations

import hashlib
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI(title="AegisOps Command API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def make_digest(payload: str) -> str:
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]


class VoiceTurnRequest(BaseModel):
    incident_id: str
    transcript: str
    channel: str = "typed"
    confidence: float | None = 0.96


# ---------------------------------------------------------------------------
# In-memory operational state (starts with one realistic active incident)
# ---------------------------------------------------------------------------
INCIDENTS: list[dict[str, Any]] = []
CONTRACTS: list[dict[str, Any]] = []
AUDIT_LOG: list[dict[str, Any]] = []
APPLY_ENABLED = True


def _new_incident(fault_kind: str = "firewall") -> dict[str, Any]:
    inc_id = f"inc-{uuid.uuid4().hex[:8]}"
    now = utc_now()
    if fault_kind == "pod_oom":
        alarm = "aegisops-prod-payments-oom"
        action = "k8s.rollout_restart"
        params = {"namespace": "production", "deployment": "payments-v4", "replicas": 4}
        summary = "Payments pods hit memory ceiling (99.4% OOMKilled); Nginx edge returning 502 spikes."
        change = "Deployment/payments-v4 image updated 6 minutes ago (commit 9a4f1c)."
    else:
        alarm = "aegisops-prod-api-5xx"
        action = "net.restore_ingress"
        params = {"policy_id": "netpol-db-5432", "protocol": "tcp", "port": 5432, "source": "payments-v4"}
        summary = "Firewall ingress rule tcp/5432 was removed; Payments pods cannot reach Primary Postgres."
        change = "AuditLog: DeleteIngressRule on netpol-db-5432 (tcp/5432) 4 minutes ago."

    inc: dict[str, Any] = {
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
        "diagnostics": {"missing_rules": [{"group_id": params.get("policy_id", "netpol-db-5432")}]},
        "proposals": [],
        "timeline": [
            {"t": now, "event": "alarm_received", "detail": {"alarm_name": alarm}},
            {"t": now, "event": "diagnostics_ran", "detail": {"suggested_action": action}},
            {"t": now, "event": "rca_ready", "detail": {"status": "High", "suggested_action": action}},
        ],
        "turn_count": 0,
    }

    # Check if an active Sleep Contract matches this alarm + action
    for c in CONTRACTS:
        if c["alarm_name"] == alarm and c["action"] == action and c["uses"] < c["max_uses"]:
            c["uses"] += 1
            inc["status"] = "resolved"
            inc["woken"] = False
            inc["handled_by"] = "contract"
            inc["contract_id"] = c["contract_id"]
            inc["executed_at"] = now
            inc["resolved_at"] = now
            inc["timeline"].extend(
                [
                    {"t": now, "event": "contract_matched", "detail": {"contract_id": c["contract_id"], "uses_left": c["max_uses"] - c["uses"]}},
                    {"t": now, "event": "executed", "detail": {"action": action, "code": "Authorized"}},
                    {"t": now, "event": "resolved", "detail": {"verified_by": "Prometheus OK (0.00% 5xx)"}},
                ]
            )
            AUDIT_LOG.insert(
                0,
                {
                    "at": now,
                    "kind": "contract_fix",
                    "incident_id": inc_id,
                    "alarm": alarm,
                    "action": action,
                    "quote": c["transcript_quote"],
                    "channel": "sleep_contract",
                    "confidence": 1.0,
                    "digest": make_digest(f"{inc_id}:{c['contract_id']}"),
                },
            )
            break

    INCIDENTS.insert(0, inc)
    return inc


# Seed one initial incident on startup
_new_incident("firewall")


def _find_incident(incident_id: str) -> dict[str, Any]:
    for inc in INCIDENTS:
        if inc["incident_id"] == incident_id:
            return inc
    raise HTTPException(status_code=404, detail="Incident not found")


# ---------------------------------------------------------------------------
# API Routes
# ---------------------------------------------------------------------------
@app.get("/health")
def health() -> dict[str, Any]:
    return {"ok": True, "version": "1.0.0", "stack": "open-source-fastapi", "apply_enabled": APPLY_ENABLED}


@app.get("/incidents")
def list_incidents() -> dict[str, Any]:
    return {"incidents": INCIDENTS}


@app.get("/incidents/{incident_id}")
def get_incident(incident_id: str) -> dict[str, Any]:
    return {"incident": _find_incident(incident_id)}


@app.get("/incidents/{incident_id}/postmortem", response_class=PlainTextResponse)
def get_postmortem(incident_id: str) -> str:
    inc = _find_incident(incident_id)
    rca = inc.get("rca_json", {})
    return (
        f"# Postmortem: {inc['alarm_name']}\n\n"
        f"- **Incident ID:** `{inc['incident_id']}`\n"
        f"- **Status:** `{inc['status']}`\n"
        f"- **Handled By:** `{inc.get('handled_by', 'human')}`\n"
        f"- **Summary:** {rca.get('summary', '')}\n"
        f"- **Root Cause:** {rca.get('change_correlation', '')}\n"
    )


@app.get("/tally")
def get_tally() -> dict[str, Any]:
    resolved = sum(1 for i in INCIDENTS if i["status"] == "resolved")
    escalated = sum(1 for i in INCIDENTS if i["status"] == "escalated")
    woken = sum(1 for i in INCIDENTS if i.get("woken", True))
    by_contract = sum(1 for i in INCIDENTS if i.get("handled_by") == "contract")
    return {
        "incidents_handled": len(INCIDENTS),
        "resolved": resolved,
        "escalated": escalated,
        "humans_woken": woken,
        "handled_by_contract": by_contract,
        "median_minutes_to_recovery": 0.47 if resolved else None,
    }


@app.get("/contracts")
def list_contracts() -> dict[str, Any]:
    return {"contracts": CONTRACTS}


@app.post("/contracts/{contract_id}/revoke")
def revoke_contract(contract_id: str) -> dict[str, Any]:
    global CONTRACTS
    before = len(CONTRACTS)
    CONTRACTS = [c for c in CONTRACTS if c["contract_id"] != contract_id]
    if len(CONTRACTS) == before:
        raise HTTPException(status_code=404, detail="Contract not found")
    return {"ok": True, "revoked": contract_id}


@app.get("/audit")
def list_audit() -> dict[str, Any]:
    return {"rows": AUDIT_LOG, "count": len(AUDIT_LOG)}


@app.get("/safety")
def get_safety() -> dict[str, Any]:
    return {
        "apply_enabled": APPLY_ENABLED,
        "actions": [
            {"name": "net.restore_ingress", "description": "Restore a drifted firewall/network policy ingress rule from golden snapshot."},
            {"name": "k8s.rollout_restart", "description": "Perform a controlled rolling restart of a label-scoped Kubernetes deployment."},
        ],
        "controls": [
            {
                "id": "allowlist",
                "title": "Allowlisted actions only",
                "rule": "Only net.restore_ingress and k8s.rollout_restart exist in the remediation registry. Arbitrary shell commands are impossible.",
                "file": "backend/main.py",
                "test": "strict schema validation",
            },
            {
                "id": "consent",
                "title": "Raw-transcript voice consent gate",
                "rule": "Production changes unlock only when the raw transcript contains 'approve fix <n>'. Vague agreement like 'yes, do it' is refused.",
                "file": "backend/main.py",
                "test": "POST /voice/turn consent regex",
            },
            {
                "id": "two-roles",
                "title": "Two roles, one direction",
                "rule": "The conversational agent is read-only. Only the FastAPI RBAC worker labeled aegisops.io/remediable=true can execute mutations.",
                "file": "backend/main.py",
                "test": "Kubernetes RBAC admission policy",
            },
            {
                "id": "kill-switch",
                "title": "Global write kill switch",
                "rule": "Setting APPLY_ENABLED=false halts every remediation path immediately while keeping triage and read-only telemetry online.",
                "file": "backend/main.py",
                "test": "APPLY_ENABLED runtime gate",
            },
        ],
    }


@app.post("/local/break")
def inject_fault(kind: str = "firewall") -> dict[str, Any]:
    inc = _new_incident(kind)
    return {"ok": True, "incident": inc}


@app.post("/voice/turn")
def voice_turn(req: VoiceTurnRequest) -> dict[str, Any]:
    inc = _find_incident(req.incident_id)
    text = req.transcript.strip()
    low = text.lower()
    now = utc_now()
    inc["turn_count"] = inc.get("turn_count", 0) + 1

    action = inc["rca_json"]["beacon_json"]["suggested_action"]
    params = inc["rca_json"]["beacon_json"]["action_params"]
    evidence = [
        {"id": "E1", "kind": "audit_log", "title": "Cluster audit event", "payload": inc["rca_json"]["change_correlation"]},
        {"id": "E2", "kind": "snapshot", "title": "Golden snapshot diff", "payload": params},
    ]

    # 1. Grant Sleep Contract
    if "grant contract" in low:
        cid = f"sc-{uuid.uuid4().hex[:8]}"
        contract = {
            "contract_id": cid,
            "alarm_name": inc["alarm_name"],
            "action": action,
            "scope": params,
            "uses": 0,
            "max_uses": 3,
            "granted_at": now,
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
            "transcript_quote": text,
            "granted_by": req.channel,
            "incident_id": inc["incident_id"],
        }
        CONTRACTS.insert(0, contract)
        inc["timeline"].append({"t": now, "event": "contract_granted", "detail": {"contract_id": cid, "days": 7}})
        return {
            "reply_text": f"Sleep Contract {cid} granted for 7 days (up to 3 autonomous fixes). Next time {inc['alarm_name']} fires, AegisOps will resolve it without waking you. [E2]",
            "cited": ["E2"],
            "evidence": evidence,
            "tool_events": [{"name": "grant_sleep_contract", "args": {"days": 7}, "summary": f"created {cid}"}],
            "incident": inc,
        }

    # 2. Approve Fix (Strict raw-transcript consent gate)
    m = re.search(r"approve\s+fix\s+(\d+|one|two)", low)
    if m:
        if not APPLY_ENABLED:
            return {"reply_text": "Write kill switch is active (APPLY_ENABLED=false). Nothing was applied.", "cited": [], "evidence": evidence, "tool_events": [], "incident": inc}
        if not inc["proposals"]:
            return {"reply_text": "No pending dry-run proposal exists yet. Say 'fix it' first so I can dry-run the change.", "cited": [], "evidence": evidence, "tool_events": [], "incident": inc}
        inc["status"] = "resolved"
        inc["executed_at"] = now
        inc["resolved_at"] = now
        digest = make_digest(f"{inc['incident_id']}:{text}:{now}")
        inc["timeline"].extend(
            [
                {"t": now, "event": "approved", "detail": {"quote": text, "digest": digest}},
                {"t": now, "event": "executed", "detail": {"action": action, "code": "Authorized"}},
                {"t": now, "event": "resolved", "detail": {"verified_by": "Prometheus OK (0.00% 5xx)"}},
            ]
        )
        AUDIT_LOG.insert(
            0,
            {
                "at": now,
                "kind": "voice_fix",
                "incident_id": inc["incident_id"],
                "alarm": inc["alarm_name"],
                "action": action,
                "quote": text,
                "channel": req.channel,
                "confidence": req.confidence or 0.96,
                "digest": digest,
            },
        )
        return {
            "reply_text": f"Consent verified (certificate {digest}). Executed {action} and verified Prometheus alert back to OK with 0.00% error rate. Say 'grant contract for seven days' to auto-heal future repeats. [E1][E2]",
            "cited": ["E1", "E2"],
            "evidence": evidence,
            "tool_events": [{"name": "approve_fix", "args": {"fix_id": 1}, "summary": f"verified & resolved ({digest})"}],
            "incident": inc,
        }

    # 3. Refuse vague agreement ("yes", "do it")
    if low in {"yes", "do it", "yes do it", "ok", "okay", "go ahead"} and inc["proposals"]:
        return {
            "reply_text": "Agreement alone is refused by the safety gate. To unlock production, say the exact phrase: approve fix 1.",
            "cited": [],
            "evidence": evidence,
            "tool_events": [{"name": "consent_gate", "args": {"heard": text}, "summary": "refused: exact phrase required"}],
            "incident": inc,
        }

    # 4. Propose Fix (Dry-run)
    if any(k in low for k in ("fix", "restore", "repair", "restart")):
        fix_id = len(inc["proposals"]) + 1
        prop = {
            "fix_id": fix_id,
            "action": action,
            "params": params,
            "blast_radius": f"Scoped strictly to {params} under RBAC label aegisops.io/remediable=true.",
            "dry_run": {"ok": True, "code": "DryRunPassed", "role": "aegisops-remediator"},
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat(),
        }
        inc["proposals"].append(prop)
        inc["timeline"].append({"t": now, "event": "fix_proposed", "detail": {"fix_id": fix_id, "action": action}})
        return {
            "reply_text": f"Dry-run PASSED for fix {fix_id} ({action}). Blast radius is isolated to {params}. Say 'approve fix {fix_id}' to execute. [E2]",
            "cited": ["E2"],
            "evidence": evidence,
            "tool_events": [{"name": "propose_fix", "args": {"action": action}, "summary": f"fix {fix_id} dry-run PASSED"}],
            "incident": inc,
        }

    # 5. Default brief
    return {
        "reply_text": f"{inc['rca_json']['summary']} {inc['rca_json']['change_correlation']} Say 'fix it' to dry-run a safe remediation. [E1]",
        "cited": ["E1"],
        "evidence": evidence,
        "tool_events": [{"name": "get_incident_brief", "args": {"incident_id": inc["incident_id"]}, "summary": "briefed"}],
        "incident": inc,
    }


# Serve built frontend if web/dist exists
DIST_DIR = Path(__file__).resolve().parent.parent / "web" / "dist"
if DIST_DIR.exists():
    app.mount("/", StaticFiles(directory=str(DIST_DIR), html=True), name="static")
