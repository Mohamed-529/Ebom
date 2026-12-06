import { formatAge, formatStamp } from "../hooks";
import type { Incident, Tally } from "../types";
import { useCountUp } from "../motion";
import { Marquee } from "./Marquee";
import { Timeline } from "./Timeline";
import { AgentPipeline } from "./AgentPipeline";

const STATUS: Record<string, { label: string; cls: string; pulse?: boolean }> = {
  awaiting_engineer: { label: "awaiting your word", cls: "amber" },
  remediating: { label: "remediating", cls: "amber", pulse: true },
  auto_remediating: { label: "handled under contract", cls: "lilac", pulse: true },
  resolved: { label: "resolved", cls: "green" },
  escalated: { label: "escalated", cls: "red" },
};

export function StatusPill({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: "dim" };
  return <span className={`pill ${s.cls}${s.pulse ? " pulse" : ""}`}>{s.label}</span>;
}

/** Full local date-time for hover titles; the visible text stays relative. */
function absolute(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString([], { dateStyle: "medium", timeStyle: "medium" });
}

function recoveredIn(start: string, end: string): string {
  const s = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 1000);
  if (Number.isNaN(s) || s < 0) return "–";
  if (s < 1) return "< 1 s";
  if (s < 90) return `${s} s`;
  return `${Math.round((s / 60) * 10) / 10} min`;
}

function inr(v: number | undefined): string {
  if (v == null) return "–";
  if (v >= 1) return `₹${v.toFixed(2)}`;
  return `₹${v.toFixed(3)}`;
}

export function TallyStrip({ tally }: { tally: Tally | null }) {
  // the numbers count up over 600 ms when they change (serif, tabular digits)
  const resolved = useCountUp(tally?.resolved);
  const median = useCountUp(tally?.median_minutes_to_recovery);
  const woken = useCountUp(tally?.humans_woken);
  const cost = useCountUp(tally?.cost_inr_per_incident);
  const sleep = useCountUp(tally?.sleep_protected_hours);
  return (
    <div className="tally reveal in">
      <div className="tile" style={{ "--i": 0 } as React.CSSProperties}>
        <div className="n">{resolved == null ? "–" : Math.round(resolved)}</div>
        <div className="l">incidents resolved</div>
      </div>
      <div className="tile" style={{ "--i": 1 } as React.CSSProperties}>
        <div className="n">{median == null ? "–" : median < 1 ? `${Math.round(median * 60)} s` : `${Math.round(median * 10) / 10} min`}</div>
        <div className="l">median time to recovery</div>
      </div>
      <div className="tile moon" style={{ "--i": 2 } as React.CSSProperties}>
        <div className="n">{woken == null ? "–" : Math.round(woken)}</div>
        <div className="l">humans woken</div>
      </div>
      <div className="tile" style={{ "--i": 3 } as React.CSSProperties}>
        <div className="n">{cost == null ? "–" : inr(cost)}</div>
        <div className="l">model cost per incident</div>
      </div>
      <div className="tile moon" style={{ "--i": 4 } as React.CSSProperties}>
        <div className="n">{sleep == null ? "–" : `${Math.round(sleep * 10) / 10} h`}</div>
        <div className="l">sleep protected · night IST</div>
      </div>
    </div>
  );
}

export function IncidentCard({
  incident,
  now,
  selected,
  open,
  onSelect,
  onToggle,
  onCopyLink,
  onPostmortem,
  index = 0,
}: {
  incident: Incident;
  now: Date;
  selected: boolean;
  open: boolean;
  onSelect: () => void;
  onToggle: () => void;
  onCopyLink?: () => void;
  onPostmortem?: () => void;
  index?: number;
}) {
  const rca = incident.rca_json ?? {};
  const sev = rca.status ?? "?";
  const sevCls = sev === "Critical" || sev === "High" ? "red" : sev === "Medium" ? "amber" : "dim";
  const onTilt = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const rx = ((e.clientY - r.top) / r.height - 0.5) * -4;
    const ry = ((e.clientX - r.left) / r.width - 0.5) * 4;
    e.currentTarget.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    e.currentTarget.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  };
  const resetTilt = (e: React.MouseEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
  };
  return (
    <div
      className={`card tilt-3d rise${selected ? " selected" : ""}${open ? " open" : ""}`}
      style={{ "--i": Math.min(index, 8) } as React.CSSProperties}
      onMouseMove={onTilt}
      onMouseLeave={resetTilt}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onSelect()}
    >
      <div className="title">
        <span className={`pill ${sevCls}`} title={`severity ${sev}`}>
          {sev}
        </span>
        <span className="alarm" title={incident.alarm_name ?? undefined}>
          {incident.alarm_name ?? "incident"}
        </span>
        <span className="state-col">
          <StatusPill status={incident.status} />
          {incident.handled_by === "contract" || incident.woken === false ? <span className="moon">☾ AUTO-HEAL</span> : null}
          <time className="age" dateTime={incident.timestamp} title={absolute(incident.timestamp)}>
            {formatAge(incident.timestamp, now)}
          </time>
        </span>
      </div>
      <div className="row small mono faint" style={{ marginTop: 6, gap: 10 }}>
        <span>{incident.incident_id}</span>
        {incident.rca_json?.beacon_json?.suggested_action ? <span>{incident.rca_json.beacon_json.suggested_action}</span> : null}
      </div>
      <AgentPipeline trace={incident.agent_trace} compact />
      <div className="foot">
        <button
          className="btn ghost small"
          aria-expanded={open}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
        >
          {open ? "Hide timeline" : `Timeline${incident.timeline?.length ? ` · ${incident.timeline.length}` : ""}`}
        </button>
        <span className="stamp" title={absolute(incident.timestamp)}>
          {formatStamp(incident.timestamp)}
        </span>
        {(() => {
          const pr = [...(incident.timeline ?? [])].reverse().find((e) => e.event === "pr_opened");
          const d = (pr?.detail ?? {}) as { url?: string; number?: number };
          return pr && d.url ? (
            <a className="btn ghost small" href={d.url} target="_blank" rel="noreferrer" title="The pull request Beacon opened after this incident" onClick={(e) => e.stopPropagation()}>
              PR #{String(d.number)}
            </a>
          ) : null;
        })()}
        {onPostmortem && (incident.status === "resolved" || incident.status === "escalated") ? (
          <button
            className="btn ghost small"
            title="Open the postmortem"
            onClick={(e) => {
              e.stopPropagation();
              onPostmortem();
            }}
          >
            Postmortem
          </button>
        ) : null}
        {onCopyLink ? (
          <button
            className="btn ghost small copy"
            title="Copy a link to this incident"
            onClick={(e) => {
              e.stopPropagation();
              onCopyLink();
            }}
          >
            Copy link
          </button>
        ) : null}
        {incident.resolved_at ? (
          <span className="stamp" title={`resolved ${absolute(incident.resolved_at)}`}>
            recovered in {recoveredIn(incident.timestamp, incident.resolved_at)}
          </span>
        ) : null}
      </div>
      {open ? <Timeline events={incident.timeline ?? []} /> : null}
    </div>
  );
}

export function ArchivedRunCard({ onReplay }: { onReplay: () => void }) {
  return (
    <div className="empty">
      <h3>ALL QUIET · 0 ACTIVE</h3>
      <button className="btn" onClick={onReplay}>
        ▶ Replay an archived run
      </button>
    </div>
  );
}

/** Compact telemetry spec shared with the "?" popover on every route. */
export function JudgeBody({ hasPasscode }: { hasPasscode: boolean }) {
  return (
    <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
      <span className="pill green">VOICE GATE · approve fix &lt;n&gt;</span>
      <span className="pill dim">CONFIDENCE ≥ 85%</span>
      <span className="pill dim">RBAC · aegisops.io/remediable=true</span>
      <span className={`pill ${hasPasscode ? "green" : "amber"}`}>
        SESSION · {hasPasscode ? "UNLOCKED" : "LOCKED"}
      </span>
    </div>
  );
}

export function JudgeCard({ hasPasscode, open, onRunNight }: { hasPasscode: boolean; open: boolean; onRunNight?: () => void }) {
  return (
    <details className="judge" open={open}>
      <summary>SHIFT SIMULATOR · TELEMETRY SPEC</summary>
      <div className="stack small" style={{ paddingTop: 12 }}>
        {onRunNight ? (
          <div className="row" style={{ alignItems: "center", gap: 10 }}>
            <button className="btn primary" type="button" onClick={onRunNight}>
              ▶ Run Shift Simulation
            </button>
            <span className="pill lilac">AUTO-DEMO · 2 INCIDENTS · 1 WOKEN</span>
          </div>
        ) : null}
        <JudgeBody hasPasscode={hasPasscode} />
        <Marquee />
      </div>
    </details>
  );
}
