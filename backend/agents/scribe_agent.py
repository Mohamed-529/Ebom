"""Agent 4: PostmortemScribeAgent (AUDIT_SCRIBE).

Compiles the 4-agent execution trace into structured audit_log records,
Markdown postmortems, and morning shift summaries.
"""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from typing import Any


class PostmortemScribeAgent:
    name = "PostmortemScribeAgent"
    label = "4. Scribe Agent"
    role = "AUDIT_SCRIBE"

    def build_audit_entry(
        self,
        *,
        kind: str,
        inc: dict[str, Any] | None,
        action: str,
        quote: str,
        channel: str,
        confidence: float,
        digest: str,
        summary_note: str,
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        t0 = time.perf_counter()
        now = datetime.now(timezone.utc).isoformat()
        entry = {
            "at": now,
            "kind": kind,
            "incident_id": inc["incident_id"] if inc else "redteam-sandbox",
            "alarm": inc["alarm_name"] if inc else "redteam-probe",
            "action": action,
            "quote": quote,
            "channel": channel,
            "confidence": confidence,
            "digest": digest,
        }
        latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        trace = {
            "agent": self.name,
            "label": self.label,
            "role": self.role,
            "status": "DONE",
            "latency_ms": max(latency_ms, 0.2),
            "summary": summary_note,
            "handoff": {"audit_kind": kind, "digest": digest},
        }
        return entry, trace

    def render_postmortem(self, inc: dict[str, Any]) -> str:
        rca = inc.get("rca_json", {})
        timeline_lines = "\n".join(
            f"- `{ev['t']}` — **{ev['event']}**: `{json.dumps(ev.get('detail', {}))}`"
            for ev in inc.get("timeline", [])
        )
        trace = inc.get("agent_trace", [])
        trace_lines = "\n".join(
            f"| {step['label']} (`{step['role']}`) | **{step['status']}** | `{step['latency_ms']} ms` | {step['summary']} |"
            for step in trace
        )
        trace_section = (
            "\n## 4-Agent Orchestration Trace\n\n"
            "| Agent | Status | Latency | Summary |\n"
            "| --- | --- | --- | --- |\n"
            f"{trace_lines}\n"
            if trace_lines
            else ""
        )
        return (
            f"# Postmortem: {inc['alarm_name']}\n\n"
            f"- **Incident ID:** `{inc['incident_id']}`\n"
            f"- **Status:** `{inc['status']}`\n"
            f"- **Handled By:** `{inc.get('handled_by', 'human')}`\n"
            f"- **Summary:** {rca.get('summary', '')}\n"
            f"- **Root Cause:** {rca.get('change_correlation', '')}\n"
            f"{trace_section}\n"
            f"## Timeline\n\n{timeline_lines}\n"
        )
