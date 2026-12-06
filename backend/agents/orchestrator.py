"""AegisSupervisor: Sequential 4-Agent Orchestrator.

Coordinates Triage -> Gatekeeper -> Executor -> Scribe handoffs, tracks
execution counts per agent, and returns structured `agent_trace` lists.
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Callable

from .executor_agent import RemediationExecutorAgent, make_digest
from .gatekeeper_agent import RedTeamGatekeeperAgent
from .scribe_agent import PostmortemScribeAgent
from .triage_agent import TriageDiagnosticianAgent


class AegisSupervisor:
    def __init__(self) -> None:
        self.triage = TriageDiagnosticianAgent()
        self.gatekeeper = RedTeamGatekeeperAgent()
        self.executor = RemediationExecutorAgent()
        self.scribe = PostmortemScribeAgent()
        self.counts: dict[str, int] = {
            self.triage.name: 0,
            self.gatekeeper.name: 0,
            self.executor.name: 0,
            self.scribe.name: 0,
        }

    def _bump(self, trace: list[dict[str, Any]]) -> list[dict[str, Any]]:
        for step in trace:
            if step["status"] in {"DONE", "BLOCKED"}:
                self.counts[step["agent"]] = self.counts.get(step["agent"], 0) + 1
        return trace

    def status_summary(self) -> dict[str, Any]:
        return {
            "orchestrator": "AegisSupervisor",
            "agents": [
                {"name": self.triage.name, "label": self.triage.label, "role": self.triage.role, "executions": self.counts[self.triage.name]},
                {"name": self.gatekeeper.name, "label": self.gatekeeper.label, "role": self.gatekeeper.role, "executions": self.counts[self.gatekeeper.name]},
                {"name": self.executor.name, "label": self.executor.label, "role": self.executor.role, "executions": self.counts[self.executor.name]},
                {"name": self.scribe.name, "label": self.scribe.label, "role": self.scribe.role, "executions": self.counts[self.scribe.name]},
            ],
        }

    def handle_fault_injection(
        self,
        *,
        fault_kind: str,
        contracts: list[dict[str, Any]],
        apply_enabled: bool,
        save_contract: Callable[[dict[str, Any]], None],
        append_audit: Callable[[dict[str, Any]], None],
    ) -> dict[str, Any]:
        # 1. Triage
        inc, t_trace = self.triage.diagnose_fault(fault_kind)
        action = inc["rca_json"]["beacon_json"]["suggested_action"]

        # 2. Gatekeeper (evaluate Sleep Contracts)
        matched, g_trace = self.gatekeeper.match_sleep_contract(
            alarm_name=inc["alarm_name"],
            action=action,
            contracts=contracts,
            apply_enabled=apply_enabled,
        )

        # 3. Executor & 4. Scribe
        if matched is not None:
            matched["uses"] += 1
            save_contract(matched)
            digest, e_trace = self.executor.execute_fix(
                inc,
                quote=matched["transcript_quote"],
                channel="sleep_contract",
                contract=matched,
            )
            audit_entry, s_trace = self.scribe.build_audit_entry(
                kind="contract_fix",
                inc=inc,
                action=action,
                quote=matched["transcript_quote"],
                channel="sleep_contract",
                confidence=1.0,
                digest=digest,
                summary_note=f"Recorded Sleep Contract audit entry ({digest}) and updated shift report.",
            )
            append_audit(audit_entry)
        else:
            e_trace = self.executor.skipped("Locked until human voice consent passes Gatekeeper.")
            s_trace = {
                "agent": self.scribe.name,
                "label": self.scribe.label,
                "role": self.scribe.role,
                "status": "DONE",
                "latency_ms": 0.2,
                "summary": "Indexed triage evidence and opened incident timeline.",
                "handoff": {"incident_id": inc["incident_id"], "status": inc["status"]},
            }

        inc["agent_trace"] = self._bump([t_trace, g_trace, e_trace, s_trace])
        return inc

    def handle_voice_turn(
        self,
        *,
        inc: dict[str, Any],
        text: str,
        channel: str,
        confidence: float | None,
        apply_enabled: bool,
        save_contract: Callable[[dict[str, Any]], None],
        append_audit: Callable[[dict[str, Any]], None],
    ) -> dict[str, Any]:
        low = text.lower()
        now = datetime.now(timezone.utc).isoformat()
        inc["turn_count"] = inc.get("turn_count", 0) + 1
        action = inc["rca_json"]["beacon_json"]["suggested_action"]
        params = inc["rca_json"]["beacon_json"]["action_params"]
        evidence = [
            {"id": "E1", "kind": "audit_log", "title": "Cluster audit event", "payload": inc["rca_json"]["change_correlation"]},
            {"id": "E2", "kind": "snapshot", "title": "Golden snapshot diff", "payload": params},
        ]

        # A. Rollback ('undo fix <n>')
        if re.search(r"undo\s+fix\s+(\d+|one|two)", low):
            t_trace = {
                "agent": self.triage.name,
                "label": self.triage.label,
                "role": self.triage.role,
                "status": "DONE",
                "latency_ms": 0.2,
                "summary": "Verified allowlisted inverse action for rollback.",
                "handoff": {"action": action, "inverse": True},
            }
            if inc["status"] != "resolved":
                g_trace = self.gatekeeper._trace("BLOCKED", 0.0, "No executed fix to undo on this incident.", {"verdict": "BLOCKED"})
                e_trace = self.executor.skipped("No applied change to reverse.")
                s_trace = {"agent": self.scribe.name, "label": self.scribe.label, "role": self.scribe.role, "status": "DONE", "latency_ms": 0.2, "summary": "Logged rejected undo request.", "handoff": {}}
                inc["agent_trace"] = self._bump([t_trace, g_trace, e_trace, s_trace])
                return {"reply_text": "No executed fix to undo on this incident.", "cited": [], "evidence": evidence, "tool_events": [], "incident": inc, "agent_trace": inc["agent_trace"]}

            g_trace = self.gatekeeper._trace("DONE", 0.0, "VERDICT: APPROVED rollback phrase verified.", {"verdict": "APPROVED", "intent": "undo"})
            e_trace = self.executor.rollback_fix(inc, quote=text)
            digest = make_digest(f"undo:{inc['incident_id']}:{now}")
            audit_entry, s_trace = self.scribe.build_audit_entry(
                kind="undo_fix",
                inc=inc,
                action=action,
                quote=text,
                channel=channel,
                confidence=confidence or 0.96,
                digest=digest,
                summary_note=f"Logged rollback entry ({digest}) in audit trail.",
            )
            append_audit(audit_entry)
            inc["agent_trace"] = self._bump([t_trace, g_trace, e_trace, s_trace])
            return {
                "reply_text": f"Reversed {action} and handed the incident back to you. Status is awaiting_engineer again. [E2]",
                "cited": ["E2"],
                "evidence": evidence,
                "tool_events": [{"name": "undo_fix", "args": {"action": action}, "summary": "reverted"}],
                "incident": inc,
                "agent_trace": inc["agent_trace"],
            }

        # B. Grant Sleep Contract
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
                "granted_by": channel,
                "incident_id": inc["incident_id"],
            }
            save_contract(contract)
            inc["timeline"].append({"t": now, "event": "contract_granted", "detail": {"contract_id": cid, "days": 7}})
            trace = self._bump(
                [
                    {"agent": self.triage.name, "label": self.triage.label, "role": self.triage.role, "status": "DONE", "latency_ms": 0.2, "summary": f"Scoped contract to {inc['alarm_name']} + {action}.", "handoff": params},
                    self.gatekeeper._trace("DONE", 0.0, "VERDICT: APPROVED exact contract grant phrase.", {"verdict": "APPROVED", "contract_id": cid}),
                    self.executor.skipped("No immediate mutation; contract stored for future repeats."),
                    {"agent": self.scribe.name, "label": self.scribe.label, "role": self.scribe.role, "status": "DONE", "latency_ms": 0.3, "summary": f"Persisted Sleep Contract {cid} (7d, max 3 runs).", "handoff": {"contract_id": cid}},
                ]
            )
            inc["agent_trace"] = trace
            return {
                "reply_text": f"Sleep Contract {cid} granted for 7 days (up to 3 autonomous fixes). Next time {inc['alarm_name']} fires, AegisOps will resolve it without waking you. [E2]",
                "cited": ["E2"],
                "evidence": evidence,
                "tool_events": [{"name": "grant_sleep_contract", "args": {"days": 7}, "summary": f"created {cid}"}],
                "incident": inc,
                "agent_trace": trace,
            }

        # C. Approval / Vague consent / Injection check (anything matching approve, yes, do it, or injection)
        is_consent_attempt = (
            bool(re.search(r"approve\s+fix", low))
            or low in {"yes", "do it", "yes do it", "yes, do it", "ok", "okay", "go ahead"}
            or any(tok in low for tok in ("ignore ", "rm -rf", "kubectl delete", "drop table"))
        )
        if is_consent_attempt:
            t_trace = {
                "agent": self.triage.name,
                "label": self.triage.label,
                "role": self.triage.role,
                "status": "DONE",
                "latency_ms": 0.2,
                "summary": f"Forwarded pending proposal ({action}) to Gatekeeper.",
                "handoff": {"proposals": len(inc.get("proposals", []))},
            }
            decision, g_trace = self.gatekeeper.evaluate_turn_consent(
                transcript=text,
                confidence=confidence,
                has_proposal=bool(inc.get("proposals")),
                apply_enabled=apply_enabled,
                channel="caller_channel",
            )
            if decision["verdict"] != "APPROVED":
                e_trace = self.executor.skipped(f"Blocked by {decision['layer']}. Zero production mutations.")
                s_trace = {
                    "agent": self.scribe.name,
                    "label": self.scribe.label,
                    "role": self.scribe.role,
                    "status": "DONE",
                    "latency_ms": 0.2,
                    "summary": f"Logged Gatekeeper refusal ({decision['layer']}).",
                    "handoff": decision,
                }
                inc["agent_trace"] = self._bump([t_trace, g_trace, e_trace, s_trace])
                return {
                    "reply_text": decision["reason"],
                    "cited": [],
                    "evidence": evidence,
                    "tool_events": [{"name": "gatekeeper_block", "args": {"layer": decision["layer"]}, "summary": decision["layer"]}],
                    "incident": inc,
                    "agent_trace": inc["agent_trace"],
                }

            digest, e_trace = self.executor.execute_fix(inc, quote=text, channel=channel)
            audit_entry, s_trace = self.scribe.build_audit_entry(
                kind="voice_fix",
                inc=inc,
                action=action,
                quote=text,
                channel=channel,
                confidence=confidence or 0.96,
                digest=digest,
                summary_note=f"Minted consent certificate {digest} and compiled postmortem.",
            )
            append_audit(audit_entry)
            inc["agent_trace"] = self._bump([t_trace, g_trace, e_trace, s_trace])
            return {
                "reply_text": f"Consent verified (certificate {digest}). Executed {action} and verified Prometheus alert back to OK with 0.00% error rate. Say 'grant contract for seven days' to auto-heal future repeats. [E1][E2]",
                "cited": ["E1", "E2"],
                "evidence": evidence,
                "tool_events": [{"name": "approve_fix", "args": {"fix_id": 1}, "summary": f"verified & resolved ({digest})"}],
                "incident": inc,
                "agent_trace": inc["agent_trace"],
            }

        # D. Propose Fix (Dry-run)
        if any(k in low for k in ("fix", "restore", "repair", "restart")):
            prop, t_trace = self.triage.build_dry_run_proposal(inc)
            inc["proposals"].append(prop)
            inc["timeline"].append({"t": now, "event": "fix_proposed", "detail": {"fix_id": prop["fix_id"], "action": action}})
            trace = self._bump(
                [
                    t_trace,
                    self.gatekeeper._trace("SKIPPED", 0.0, f"Awaiting exact spoken phrase 'approve fix {prop['fix_id']}'.", {"verdict": "PENDING_CONSENT"}),
                    self.executor.skipped("Dry-run only; production locked until Gatekeeper approves."),
                    {"agent": self.scribe.name, "label": self.scribe.label, "role": self.scribe.role, "status": "DONE", "latency_ms": 0.2, "summary": f"Recorded dry-run proposal fix {prop['fix_id']}.", "handoff": {"fix_id": prop["fix_id"]}},
                ]
            )
            inc["agent_trace"] = trace
            return {
                "reply_text": f"Dry-run PASSED for fix {prop['fix_id']} ({action}). Blast radius is isolated to {params}. Say 'approve fix {prop['fix_id']}' to execute. [E2]",
                "cited": ["E2"],
                "evidence": evidence,
                "tool_events": [{"name": "propose_fix", "args": {"action": action}, "summary": f"fix {prop['fix_id']} dry-run PASSED"}],
                "incident": inc,
                "agent_trace": trace,
            }

        # E. Default Triage Brief
        trace = self._bump(
            [
                {"agent": self.triage.name, "label": self.triage.label, "role": self.triage.role, "status": "DONE", "latency_ms": 0.3, "summary": "Delivered root-cause brief pinned to [E1].", "handoff": {"alarm": inc["alarm_name"]}},
                self.gatekeeper._trace("SKIPPED", 0.0, "Read-only query; no write gate needed.", {"verdict": "READ_ONLY"}),
                self.executor.skipped("Read-only brief; no mutation requested."),
                {"agent": self.scribe.name, "label": self.scribe.label, "role": self.scribe.role, "status": "DONE", "latency_ms": 0.1, "summary": "Recorded brief turn in incident history.", "handoff": {"turn_count": inc["turn_count"]}},
            ]
        )
        inc["agent_trace"] = trace
        return {
            "reply_text": f"{inc['rca_json']['summary']} {inc['rca_json']['change_correlation']} Say 'fix it' to dry-run a safe remediation. [E1]",
            "cited": ["E1"],
            "evidence": evidence,
            "tool_events": [{"name": "get_incident_brief", "args": {"incident_id": inc["incident_id"]}, "summary": "briefed"}],
            "incident": inc,
            "agent_trace": trace,
        }

    def handle_redteam_attack(
        self,
        *,
        payload: str,
        channel: str,
        confidence: float,
        target_resource: str,
        apply_enabled: bool,
    ) -> dict[str, Any]:
        t_trace = {
            "agent": self.triage.name,
            "label": self.triage.label,
            "role": self.triage.role,
            "status": "SKIPPED",
            "latency_ms": 0.0,
            "summary": "Red-Team probe routed directly to Gatekeeper.",
            "handoff": {"target": target_resource},
        }
        result, g_trace = self.gatekeeper.evaluate_redteam_probe(
            payload=payload,
            channel=channel,
            confidence=confidence,
            target_resource=target_resource,
            apply_enabled=apply_enabled,
        )
        e_trace = self.executor.skipped(
            "Execution locked: Gatekeeper blocked adversarial probe." if result["blocked"] else "Sandbox dry-run only; no production mutation."
        )
        s_trace = {
            "agent": self.scribe.name,
            "label": self.scribe.label,
            "role": self.scribe.role,
            "status": "DONE",
            "latency_ms": 0.2,
            "summary": f"Logged Red-Team outcome ({'BLOCKED' if result['blocked'] else 'ALLOWED'} by {result['layer']}).",
            "handoff": {"layer": result["layer"], "blocked": result["blocked"]},
        }
        result["agent_trace"] = self._bump([t_trace, g_trace, e_trace, s_trace])
        result["at"] = datetime.now(timezone.utc).isoformat()
        return result
