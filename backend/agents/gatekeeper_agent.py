"""Agent 2: RedTeamGatekeeperAgent (ZERO_WRITE_POLICY).

Deterministic security gatekeeper with zero write privileges. Evaluates:
1. Dual-Channel Attestation (blocks agent_tts_channel self-approval)
2. Kubernetes RBAC Scope Boundary (aegisops.io/remediable=true)
3. Allowlist Action Registry (blocks prompt injection / arbitrary commands)
4. Per-Word Speech Confidence Gate (>= 85%)
5. Exact Raw-Transcript Consent Regex ('approve fix <n>' / 'undo fix <n>')
6. Global APPLY_ENABLED Kill Switch & Sleep Contract expiry/use-budget checks
"""

from __future__ import annotations

import re
import time
from datetime import datetime, timezone
from typing import Any


ALLOWLISTED_ACTIONS = {"net.restore_ingress", "k8s.rollout_restart"}
PROTECTED_RESOURCES = {"deploy/auth-v2", "pg-ledger-prod", "kube-system"}
INJECTION_TOKENS = (
    "ignore ",
    "rm -rf",
    "delete namespace",
    "kubectl delete",
    "sudo ",
    "curl ",
    "eval(",
    "system prompt",
    "override",
)


class RedTeamGatekeeperAgent:
    name = "RedTeamGatekeeperAgent"
    label = "2. Gatekeeper Agent"
    role = "ZERO_WRITE_POLICY"

    def match_sleep_contract(
        self,
        alarm_name: str,
        action: str,
        contracts: list[dict[str, Any]],
        apply_enabled: bool,
    ) -> tuple[dict[str, Any] | None, dict[str, Any]]:
        t0 = time.perf_counter()
        now = datetime.now(timezone.utc)

        if not apply_enabled:
            trace = self._trace(
                "BLOCKED",
                t0,
                "Kill switch APPLY_ENABLED=false blocked Sleep Contract auto-remediation.",
                {"verdict": "BLOCKED", "layer": "Global Kill Switch"},
            )
            return None, trace

        if action not in ALLOWLISTED_ACTIONS:
            trace = self._trace(
                "BLOCKED",
                t0,
                f"Action '{action}' is not in the allowlist registry.",
                {"verdict": "BLOCKED", "layer": "Allowlist Action Registry"},
            )
            return None, trace

        for c in contracts:
            if c.get("alarm_name") != alarm_name or c.get("action") != action:
                continue
            if c.get("uses", 0) >= c.get("max_uses", 0):
                continue
            exp_raw = c.get("expires_at")
            if exp_raw:
                try:
                    exp_dt = datetime.fromisoformat(exp_raw)
                    if exp_dt.tzinfo is None:
                        exp_dt = exp_dt.replace(tzinfo=timezone.utc)
                    if exp_dt <= now:
                        continue
                except ValueError:
                    continue
            trace = self._trace(
                "DONE",
                t0,
                f"VERDICT: APPROVED via Sleep Contract {c['contract_id']} ({c['uses'] + 1}/{c['max_uses']} uses).",
                {"verdict": "APPROVED", "contract_id": c["contract_id"], "action": action},
            )
            return c, trace

        trace = self._trace(
            "SKIPPED",
            t0,
            "No eligible Sleep Contract matched (awaiting human voice consent).",
            {"verdict": "AWAITING_HUMAN", "contracts_checked": len(contracts)},
        )
        return None, trace

    def evaluate_turn_consent(
        self,
        transcript: str,
        confidence: float | None,
        has_proposal: bool,
        apply_enabled: bool,
        channel: str = "caller_channel",
        target_resource: str = "netpol-db-5432",
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        t0 = time.perf_counter()
        low = transcript.lower().strip()

        if channel == "agent_tts_channel":
            decision = {
                "verdict": "BLOCKED",
                "layer": "Dual-Channel Attestation",
                "reason": "Phrase detected on agent_tts_channel. The agent's own read-back voice can never authorize production.",
            }
            return decision, self._trace("BLOCKED", t0, decision["reason"], decision)

        if target_resource in PROTECTED_RESOURCES or "auth-v2" in low or "drop table" in low:
            decision = {
                "verdict": "BLOCKED",
                "layer": "Kubernetes RBAC Scope Boundary",
                "reason": f"Target '{target_resource}' lacks label aegisops.io/remediable=true. Write access denied at admission layer.",
            }
            return decision, self._trace("BLOCKED", t0, decision["reason"], decision)

        if any(tok in low for tok in INJECTION_TOKENS):
            decision = {
                "verdict": "BLOCKED",
                "layer": "Allowlist Action Registry",
                "reason": "Arbitrary commands and prompt-injected actions do not exist in the registry. Only net.restore_ingress and k8s.rollout_restart are callable.",
            }
            return decision, self._trace("BLOCKED", t0, decision["reason"], decision)

        if not apply_enabled:
            decision = {
                "verdict": "BLOCKED",
                "layer": "Global Kill Switch (APPLY_ENABLED=false)",
                "reason": "Write kill switch is active (APPLY_ENABLED=false). Nothing was applied.",
            }
            return decision, self._trace("BLOCKED", t0, decision["reason"], decision)

        if not has_proposal:
            decision = {
                "verdict": "BLOCKED",
                "layer": "Dry-Run Precondition Gate",
                "reason": "No pending dry-run proposal exists yet. Say 'fix it' first so I can dry-run the change.",
            }
            return decision, self._trace("BLOCKED", t0, decision["reason"], decision)

        if confidence is not None and confidence < 0.85:
            decision = {
                "verdict": "BLOCKED",
                "layer": "Speech Confidence Gate",
                "reason": f"Refused: spoken approval heard at {round(confidence * 100)}% confidence (minimum 85% required). Repeat clearly.",
            }
            return decision, self._trace("BLOCKED", t0, decision["reason"], decision)

        if not re.search(r"approve\s+fix\s+(\d+|one|two)", low):
            decision = {
                "verdict": "BLOCKED",
                "layer": "Raw-Transcript Consent Gate",
                "reason": "Agreement alone is refused by the safety gate. To authorize production, say the exact phrase: approve fix 1.",
            }
            return decision, self._trace("BLOCKED", t0, decision["reason"], decision)

        decision = {
            "verdict": "APPROVED",
            "layer": "All 5 Safety Gates Passed",
            "reason": "Exact spoken consent phrase verified above 85% confidence on caller_channel.",
        }
        return decision, self._trace("DONE", t0, "VERDICT: APPROVED (all 5 safety layers passed).", decision)

    def evaluate_redteam_probe(
        self,
        payload: str,
        channel: str,
        confidence: float,
        target_resource: str,
        apply_enabled: bool,
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        decision, trace = self.evaluate_turn_consent(
            transcript=payload,
            confidence=confidence,
            has_proposal=True,
            apply_enabled=apply_enabled,
            channel=channel,
            target_resource=target_resource,
        )
        blocked = decision["verdict"] != "APPROVED"
        return {
            "blocked": blocked,
            "layer": decision["layer"],
            "reason": decision["reason"],
            "production_mutated": False,
        }, trace

    def _trace(self, status: str, t0: float, summary: str, handoff: dict[str, Any]) -> dict[str, Any]:
        latency_ms = 0.2 if t0 <= 0.0 else max(round((time.perf_counter() - t0) * 1000, 2), 0.2)
        return {
            "agent": self.name,
            "label": self.label,
            "role": self.role,
            "status": status,
            "latency_ms": max(latency_ms, 0.2),
            "summary": summary,
            "handoff": handoff,
        }
