import { useState } from "react";
import type { AgentTraceStep } from "../types";

const STATUS_CLS: Record<AgentTraceStep["status"], string> = {
  DONE: "green",
  BLOCKED: "red",
  SKIPPED: "dim",
};

/** 4-stage horizontal multi-agent stepper with 3D tilt, status pulses & compact JSON pill. */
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

  const onMove = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const rx = ((e.clientY - r.top) / r.height - 0.5) * -6;
    const ry = ((e.clientX - r.left) / r.width - 0.5) * 6;
    e.currentTarget.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    e.currentTarget.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  };
  const onLeave = (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
  };

  return (
    <div
      className={`ap-wrap${compact ? " compact" : ""}`}
      onClick={(e) => e.stopPropagation()}
      aria-label="4-Agent Orchestration Pipeline"
    >
      <div className="ap-head">
        <span className="mono small">AegisSupervisor · 4-Agent Trace</span>
        <div className="row" style={{ gap: 8 }}>
          <span className="mono small faint">
            {trace.reduce((acc, s) => acc + (s.latency_ms ?? 0), 0).toFixed(1)} ms
          </span>
          <button
            type="button"
            className={`json-pill${selected ? " on" : ""}`}
            onClick={() => setOpenStep(selected ? null : trace[0].agent)}
            title="Toggle JSON handoff"
          >
            {"{ } JSON"}
          </button>
        </div>
      </div>
      <ol className="ap-steps">
        {trace.map((step) => {
          const active = openStep === step.agent;
          return (
            <li
              key={step.agent}
              className={`ap-step tilt-3d ${step.status.toLowerCase()}${active ? " active" : ""}`}
              onMouseMove={onMove}
              onMouseLeave={onLeave}
            >
              <button
                type="button"
                className="ap-btn"
                aria-expanded={active}
                onClick={() => setOpenStep(active ? null : step.agent)}
                title={`${step.agent} (${step.role})`}
              >
                <div className="ap-top">
                  <span className="ap-label">{step.label}</span>
                  <span className={`pill ${STATUS_CLS[step.status]}`}>{step.status}</span>
                </div>
                <div className="ap-meta mono">
                  <span>{step.role}</span>
                  <span>{step.latency_ms.toFixed(1)} ms</span>
                </div>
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
              ×
            </button>
          </div>
          <pre className="ap-json">{JSON.stringify(selected.handoff ?? {}, null, 2)}</pre>
        </div>
      ) : null}
    </div>
  );
}
