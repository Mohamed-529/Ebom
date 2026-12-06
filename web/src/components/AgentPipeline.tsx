import { useState } from "react";
import type { AgentTraceStep } from "../types";

const STATUS_CLS: Record<AgentTraceStep["status"], string> = {
  DONE: "green",
  BLOCKED: "red",
  SKIPPED: "dim",
};

/** 4-stage horizontal multi-agent orchestration stepper with latency & JSON handoff inspector. */
export function AgentPipeline({
  trace,
  compact = false,
}: {
  trace?: AgentTraceStep[];
  compact?: boolean;
}) {
  const [openStep, setOpenStep] = useState<string | null>(null);
  if (!trace || trace.length === 0) return null;

  const selected = trace.find((s) => s.agent === openStep) ?? null;

  return (
    <div
      className={`ap-wrap${compact ? " compact" : ""}`}
      onClick={(e) => e.stopPropagation()}
      aria-label="4-Agent Orchestration Pipeline"
    >
      <div className="ap-head">
        <span className="mono small">AegisSupervisor · 4-Agent Trace</span>
        <span className="mono small faint">
          total {trace.reduce((acc, s) => acc + (s.latency_ms ?? 0), 0).toFixed(1)} ms
        </span>
      </div>
      <ol className="ap-steps">
        {trace.map((step) => {
          const active = openStep === step.agent;
          return (
            <li key={step.agent} className={`ap-step ${step.status.toLowerCase()}${active ? " active" : ""}`}>
              <button
                type="button"
                className="ap-btn"
                aria-expanded={active}
                onClick={() => setOpenStep(active ? null : step.agent)}
                title={`${step.agent} (${step.role}) — click to inspect JSON handoff`}
              >
                <div className="ap-top">
                  <span className="ap-label">{step.label}</span>
                  <span className={`pill ${STATUS_CLS[step.status]}`}>{step.status}</span>
                </div>
                <div className="ap-meta mono">
                  <span>{step.role}</span>
                  <span>{step.latency_ms.toFixed(1)} ms</span>
                </div>
                {!compact ? <div className="ap-sum">{step.summary}</div> : null}
              </button>
            </li>
          );
        })}
      </ol>
      {selected ? (
        <div className="ap-inspect">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
            <span className="mono small">
              <b>{selected.agent}</b> · {selected.role}
            </span>
            <button type="button" className="btn ghost small" onClick={() => setOpenStep(null)}>
              Close
            </button>
          </div>
          <p className="small dim" style={{ margin: "0 0 8px" }}>
            {selected.summary}
          </p>
          <pre className="ap-json">{JSON.stringify(selected.handoff ?? {}, null, 2)}</pre>
        </div>
      ) : null}
    </div>
  );
}
