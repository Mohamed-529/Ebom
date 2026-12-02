import { useEffect, useMemo, useRef, useState } from "react";
import type { Incident } from "../types";

export type TopologyMode = "healthy" | "fault_sg" | "fault_ecs" | "healing" | "resolved" | "contract";

type NodeHealth = "ok" | "warn" | "bad" | "healing" | "contract";

interface TopoNode {
  id: string;
  label: string;
  sub: string;
  resourceId: string;
  tier: string;
  x: number;
  y: number;
  tagScoped: boolean;
  health: NodeHealth;
  inBlastRadius: boolean;
  latency: string;
  errorRate: string;
  detail: string;
}

interface TopoEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  status: NodeHealth;
  dashed?: boolean;
}

function modeFromIncident(incident: Incident | null): TopologyMode | null {
  if (!incident) return null;
  if (incident.handled_by === "contract" || incident.woken === false) return "contract";
  if (incident.status === "resolved") return "resolved";
  if (["remediating", "auto_remediating"].includes(incident.status)) return "healing";
  const action =
    incident.proposals?.[0]?.action ??
    incident.rca_json?.beacon_json?.suggested_action ??
    "";
  if (action.includes("ecs")) return "fault_ecs";
  return "fault_sg";
}

function buildGraph(mode: TopologyMode, incident: Incident | null): { nodes: TopoNode[]; edges: TopoEdge[]; summary: string; affectedCount: number } {
  const netpolId =
    (incident?.proposals?.[0]?.params?.group_id as string | undefined) ??
    (incident?.diagnostics?.missing_rules?.[0]?.group_id as string | undefined) ??
    "netpol-db-5432";
  const alarmName = incident?.alarm_name ?? "aegisops-prod-api-5xx";

  const isSgFault = mode === "fault_sg";
  const isEcsFault = mode === "fault_ecs";
  const isHealing = mode === "healing";
  const isContract = mode === "contract";
  const isHealthy = mode === "healthy" || mode === "resolved";

  const apiHealth: NodeHealth = isSgFault || isEcsFault ? "bad" : isHealing ? "healing" : isContract ? "contract" : "ok";
  const payHealth: NodeHealth = isSgFault || isEcsFault ? "bad" : isHealing ? "healing" : isContract ? "contract" : "ok";
  const sgHealth: NodeHealth = isSgFault ? "bad" : isHealing ? "healing" : isContract ? "contract" : "ok";
  const dbHealth: NodeHealth = isSgFault ? "warn" : isHealing ? "healing" : isContract ? "contract" : "ok";
  const execHealth: NodeHealth = isHealing ? "healing" : isContract ? "contract" : isSgFault || isEcsFault ? "warn" : "ok";

  const nodes: TopoNode[] = [
    {
      id: "apigw",
      label: "Nginx Edge Proxy",
      sub: "cloudflare-tunnel · edge",
      resourceId: "nginx-edge-01",
      tier: "Edge Ingress",
      x: 110,
      y: 155,
      tagScoped: false,
      health: apiHealth,
      inBlastRadius: isSgFault || isEcsFault,
      latency: isSgFault ? "4,820 ms" : isEcsFault ? "3,140 ms" : isHealing ? "210 ms" : "18 ms",
      errorRate: isSgFault ? "42.8% 5xx" : isEcsFault ? "28.4% 5xx" : isHealing ? "1.2% 5xx" : "0.00%",
      detail: isSgFault
        ? `Prometheus alert ${alarmName} firing — upstream timeouts from Payments Pods.`
        : isEcsFault
          ? "502 Bad Gateway spikes caused by unhealthy Payments container pool."
          : isHealing
            ? "Verifying Prometheus alert transition back to OK."
            : isContract
              ? "Auto-recovered under active Sleep Contract. Zero human pages sent."
              : "All edge routes healthy. p99 latency nominal.",
    },
    {
      id: "payments",
      label: "Payments Pods",
      sub: "k8s-docker · 4/4 pods",
      resourceId: "deploy/payments-v4",
      tier: "Compute Tier",
      x: 345,
      y: 95,
      tagScoped: true,
      health: payHealth,
      inBlastRadius: isSgFault || isEcsFault,
      latency: isSgFault ? "timeout" : isEcsFault ? "CrashLoop" : isHealing ? "94 ms" : "11 ms",
      errorRate: isSgFault ? "100% DB err" : isEcsFault ? "OOMKilled" : "0.00%",
      detail: isSgFault
        ? "Connection refused / timeout to Primary Postgres on tcp/5432."
        : isEcsFault
          ? "Memory limit reached (99.4%). Allowlisted action: k8s.rollout_restart."
          : isHealing
            ? "Traffic draining and readiness probes stabilizing after worker execution."
            : isContract
              ? "Healed autonomously under Sleep Contract; 4/4 pods healthy."
              : "4/4 containers healthy. CPU 24%, Memory 41%.",
    },
    {
      id: "auth",
      label: "Auth Service",
      sub: "k8s-docker · isolated",
      resourceId: "deploy/auth-v2",
      tier: "Compute Tier",
      x: 345,
      y: 235,
      tagScoped: false,
      health: "ok",
      inBlastRadius: false,
      latency: "9 ms",
      errorRate: "0.00%",
      detail: "Outside blast radius. Isolated RBAC namespace and separate network policy — unaffected by incident.",
    },
    {
      id: "sg",
      label: "Firewall / NetPol",
      sub: `${netpolId} · tcp/5432`,
      resourceId: netpolId,
      tier: "Network Gate",
      x: 590,
      y: 95,
      tagScoped: true,
      health: sgHealth,
      inBlastRadius: isSgFault,
      latency: isSgFault ? "DROP" : "0.2 ms",
      errorRate: isSgFault ? "DRIFTED" : "MATCH",
      detail: isSgFault
        ? "Audit log detected DeleteIngressRule on tcp/5432. Missing rule confirmed against golden snapshot."
        : isHealing
          ? "Executing net.restore_ingress under write-only RBAC worker (dry-run PASSED)."
          : isContract
            ? "Rule restored automatically via Sleep Contract and verified against golden snapshot."
            : "Firewall rules match golden snapshot 100%. Label aegisops.io/remediable=true.",
    },
    {
      id: "rds",
      label: "Primary Postgres",
      sub: "postgres-16 · supabase",
      resourceId: "pg-ledger-prod",
      tier: "Data Tier",
      x: 825,
      y: 155,
      tagScoped: false,
      health: dbHealth,
      inBlastRadius: isSgFault,
      latency: isSgFault ? "unreachable" : "4.2 ms",
      errorRate: isSgFault ? "0 conns" : "0.00%",
      detail: isSgFault
        ? "PostgreSQL engine healthy, but Payments Pod packets are dropped at the Firewall / NetPol gate."
        : "PostgreSQL 16 healthy (free tier / self-hosted). 48 active connections, replication lag 0ms.",
    },
    {
      id: "executor",
      label: "AegisOps Worker",
      sub: "fastapi · rbac-scoped",
      resourceId: "sa/aegisops-remediator",
      tier: "Control Plane",
      x: 590,
      y: 235,
      tagScoped: true,
      health: execHealth,
      inBlastRadius: false,
      latency: isHealing ? "dry-run OK" : "standby",
      errorRate: isHealing ? "ACTIVE" : isContract ? "AUTO" : "LOCKED",
      detail: isSgFault || isEcsFault
        ? "Dry-run PASSED under RBAC worker. Locked until raw voice transcript matches “approve fix one”."
        : isHealing
          ? "Voice consent verified! Applying allowlisted fix and polling Prometheus recovery."
          : isContract
            ? "Executed via scoped Sleep Contract with audit digest recorded in SQLite."
            : "Standing by. Strictly write-only, restricted to resources labeled aegisops.io/remediable=true.",
    },
  ];

  const edges: TopoEdge[] = [
    { id: "e-api-pay", from: "apigw", to: "payments", label: "HTTPS /443", status: payHealth },
    { id: "e-api-auth", from: "apigw", to: "auth", label: "HTTPS /443", status: "ok" },
    { id: "e-pay-sg", from: "payments", to: "sg", label: "TCP /5432", status: isSgFault ? "bad" : payHealth },
    { id: "e-sg-rds", from: "sg", to: "rds", label: "Ingress Rule", status: isSgFault ? "bad" : sgHealth },
    { id: "e-auth-rds", from: "auth", to: "rds", label: "Read Pool", status: "ok" },
    {
      id: "e-exec-sg",
      from: "executor",
      to: isEcsFault ? "payments" : "sg",
      label: isHealing ? "APPLYING FIX" : isContract ? "SLEEP CONTRACT" : "RBAC DRY-RUN",
      status: isHealing ? "healing" : isContract ? "contract" : isSgFault || isEcsFault ? "warn" : "ok",
      dashed: true,
    },
  ];

  const affectedCount = nodes.filter((n) => n.inBlastRadius).length;
  const summary = isSgFault
    ? "Blast radius isolated to 4 nodes (Firewall tcp/5432 revoked → Payments Pods → Nginx Edge Proxy). Auth Service unaffected."
    : isEcsFault
      ? "Blast radius isolated to 2 nodes (Payments Pods CrashLoop → Nginx Edge Proxy 502s). Postgres & Auth unaffected."
      : isHealing
        ? "Voice consent verified (“approve fix one”). FastAPI worker applying fix & verifying Prometheus recovery…"
        : isContract
          ? "Autonomous Sleep Contract resolved repeat drift in 28s with zero engineers woken."
          : isHealthy
            ? "All 6 open-source production nodes healthy. Golden snapshot matches live infrastructure."
            : "";

  return { nodes, edges, summary, affectedCount };
}

const STATUS_META: Record<NodeHealth, { label: string; color: string; pill: string }> = {
  ok: { label: "Healthy", color: "#15803d", pill: "green" },
  warn: { label: "Degraded", color: "#b45309", pill: "amber" },
  bad: { label: "Fault", color: "#ff4a1f", pill: "red" },
  healing: { label: "Healing", color: "#b45309", pill: "amber" },
  contract: { label: "Contract OK", color: "#18191b", pill: "lilac" },
};

export function TopologyMap({
  incident,
  compact = false,
}: {
  incident: Incident | null;
  compact?: boolean;
}) {
  const syncedMode = useMemo(() => modeFromIncident(incident), [incident]);
  const [override, setOverride] = useState<TopologyMode | null>(null);
  const [selectedId, setSelectedId] = useState<string>("sg");
  const [healStage, setHealStage] = useState<string | null>(null);
  const timerRef = useRef<number[]>([]);

  useEffect(() => {
    setOverride(null);
    setHealStage(null);
  }, [incident?.incident_id, incident?.status]);

  useEffect(() => {
    return () => timerRef.current.forEach((id) => window.clearTimeout(id));
  }, []);

  const mode: TopologyMode = override ?? syncedMode ?? "healthy";
  const { nodes, edges, summary, affectedCount } = useMemo(() => buildGraph(mode, incident), [mode, incident]);
  const selected = nodes.find((n) => n.id === selectedId) ?? nodes[0];
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const runVoiceHeal = () => {
    timerRef.current.forEach((id) => window.clearTimeout(id));
    timerRef.current = [];
    setOverride("healing");
    setSelectedId("executor");
    setHealStage("1/3 · Voice transcript verified (“approve fix one” · 96% conf)");
    timerRef.current.push(
      window.setTimeout(() => {
        setHealStage("2/3 · FastAPI worker executing allowlisted fix under RBAC role…");
      }, 1100),
      window.setTimeout(() => {
        setHealStage("3/3 · Prometheus alert OK · 0.00% 5xx · post-condition verified ✓");
        setOverride("resolved");
        setSelectedId("sg");
      }, 2400),
    );
  };

  const setSim = (m: TopologyMode, focusNode: string) => {
    timerRef.current.forEach((id) => window.clearTimeout(id));
    timerRef.current = [];
    setHealStage(null);
    setOverride(m);
    setSelectedId(focusNode);
  };

  return (
    <section className={`topo-wrap${compact ? " compact" : ""}`}>
      {!compact ? (
        <div className="page-h">
          <h1 className="display">Service topology and blast radius</h1>
          <p className="lede">
            Live dependency graph synced with active incidents. Inject a fault to trace cascade propagation, then run voice-verified remediation to watch closed-loop healing.
          </p>
        </div>
      ) : null}

      <div className="topo-shell">
        <div className="topo-bar">
          <div className="row" style={{ gap: 10 }}>
            <span className={`pill ${mode === "fault_sg" || mode === "fault_ecs" ? "red pulse" : mode === "healing" ? "amber pulse" : mode === "contract" ? "lilac" : "green"}`}>
              {mode === "fault_sg"
                ? "Firewall drift fault"
                : mode === "fault_ecs"
                  ? "Pod OOM crash loop"
                  : mode === "healing"
                    ? "Remediating"
                    : mode === "contract"
                      ? "Resolved via Sleep Contract"
                      : "All systems nominal"}
            </span>
            <span className="mono small faint">
              Blast radius: <b style={{ color: affectedCount > 0 ? "#ff4a1f" : "#15803d" }}>{affectedCount} / {nodes.length}</b> nodes
            </span>
          </div>
          <div className="row topo-controls">
            <button type="button" className={`chip-btn${mode === "healthy" || mode === "resolved" ? " on" : ""}`} onClick={() => setSim("healthy", "apigw")}>
              Reset healthy
            </button>
            <button type="button" className={`chip-btn${mode === "fault_sg" ? " on" : ""}`} onClick={() => setSim("fault_sg", "sg")}>
              Simulate firewall fault
            </button>
            <button type="button" className={`chip-btn${mode === "fault_ecs" ? " on" : ""}`} onClick={() => setSim("fault_ecs", "payments")}>
              Simulate pod OOM
            </button>
            <button type="button" className="btn primary small" onClick={runVoiceHeal} disabled={mode === "healing"}>
              Run voice heal
            </button>
            {!compact ? (
              <button type="button" className={`chip-btn${mode === "contract" ? " on" : ""}`} onClick={() => setSim("contract", "executor")}>
                Simulate Sleep Contract
              </button>
            ) : (
              <a className="btn ghost small" href="#topology">
                Expand topology
              </a>
            )}
          </div>
        </div>

        {healStage ? (
          <div className="topo-stage mono small">
            <span className="pulse-dot" aria-hidden="true" />
            {healStage}
          </div>
        ) : (
          <div className="topo-summary small dim">{summary}</div>
        )}

        <div className={`topo-body${compact ? " single" : ""}`}>
          <div className="topo-canvas">
            <svg viewBox="0 0 940 320" className="topo-svg" role="img" aria-label="Live service dependency and blast radius topology map">
              <defs>
                <filter id="glow-bad" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="5" result="b" />
                  <feMerge>
                    <feMergeNode in="b" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="glow-cy" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="4" result="b" />
                  <feMerge>
                    <feMergeNode in="b" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Subtle Blast Radius Zone Halo */}
              {mode === "fault_sg" ? (
                <rect
                  x="26"
                  y="32"
                  width="888"
                  height="160"
                  rx="10"
                  fill="rgba(255, 74, 31, 0.07)"
                  stroke="rgba(255, 74, 31, 0.42)"
                  strokeDasharray="6 6"
                  strokeWidth="1.5"
                />
              ) : mode === "fault_ecs" ? (
                <rect
                  x="26"
                  y="32"
                  width="405"
                  height="168"
                  rx="10"
                  fill="rgba(255, 74, 31, 0.07)"
                  stroke="rgba(255, 74, 31, 0.42)"
                  strokeDasharray="6 6"
                  strokeWidth="1.5"
                />
              ) : null}

              {/* Edges */}
              {edges.map((e) => {
                const a = nodeMap.get(e.from);
                const b = nodeMap.get(e.to);
                if (!a || !b) return null;
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                const stroke = STATUS_META[e.status].color;
                return (
                  <g key={e.id}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={stroke}
                      strokeOpacity="0.24"
                      strokeWidth="3"
                    />
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={stroke}
                      strokeWidth={e.status === "bad" || e.status === "healing" ? "2.6" : "2"}
                      strokeDasharray={e.dashed ? "5 5" : "8 10"}
                      className={`topo-flow ${e.status}`}
                    />
                    <rect x={mx - 44} y={my - 10} width="88" height="19" rx="4" fill="#ffffff" stroke={stroke} strokeOpacity="0.5" />
                    <text x={mx} y={my + 3.5} textAnchor="middle" fill={stroke} fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="500">
                      {e.label}
                    </text>
                  </g>
                );
              })}

              {/* Nodes */}
              {nodes.map((n) => {
                const meta = STATUS_META[n.health];
                const isSel = n.id === selected.id;
                return (
                  <g
                    key={n.id}
                    className={`topo-node${isSel ? " sel" : ""}`}
                    transform={`translate(${n.x}, ${n.y})`}
                    onClick={() => setSelectedId(n.id)}
                    role="button"
                    tabIndex={0}
                    aria-label={`${n.label}: ${meta.label}`}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" || ev.key === " ") {
                        ev.preventDefault();
                        setSelectedId(n.id);
                      }
                    }}
                  >
                    {n.health === "bad" || n.health === "healing" ? (
                      <rect
                        x="-86"
                        y="-36"
                        width="172"
                        height="72"
                        rx="10"
                        fill="none"
                        stroke={meta.color}
                        strokeWidth="1.8"
                        strokeOpacity="0.6"
                        className="topo-pulse-ring"
                      />
                    ) : null}
                    <rect
                      x="-82"
                      y="-32"
                      width="164"
                      height="64"
                      rx="8"
                      fill={isSel ? "#dedfe0" : "#ffffff"}
                      stroke={isSel ? "#ff4a1f" : meta.color}
                      strokeWidth={isSel ? "2" : "1.2"}
                      strokeOpacity={isSel ? "1" : "0.7"}
                    />
                    <circle cx="-64" cy="-12" r="4.5" fill={meta.color} />
                    <text x="-52" y="-8" fill="#18191b" fontSize="13" fontFamily="Host Grotesk, sans-serif" fontWeight="600">
                      {n.label}
                    </text>
                    <text x="-68" y="9" fill="#5b5c5e" fontSize="10" fontFamily="JetBrains Mono, monospace">
                      {n.sub}
                    </text>
                    <text x="-68" y="24" fill={meta.color} fontSize="9.5" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                      {meta.label} · {n.latency}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {!compact ? (
            <aside className="topo-inspector">
              <div className="panel-h">
                <h2>Node Telemetry</h2>
                <span className={`pill ${STATUS_META[selected.health].pill}`}>{STATUS_META[selected.health].label}</span>
              </div>
              <div className="topo-ins-title">{selected.label}</div>
              <div className="mono small faint">{selected.resourceId} · {selected.tier}</div>

              <div className="ops-kpis" style={{ gridTemplateColumns: "repeat(2, 1fr)", marginTop: 12 }}>
                <div className="ops-kpi">
                  <b>{selected.latency}</b>
                  <span>latency</span>
                </div>
                <div className="ops-kpi">
                  <b>{selected.errorRate}</b>
                  <span>health metric</span>
                </div>
              </div>

              <dl className="kv" style={{ marginTop: 14 }}>
                <dt>blast radius</dt>
                <dd style={{ color: selected.inBlastRadius ? "#ff4a1f" : "#15803d" }}>
                  {selected.inBlastRadius ? "INSIDE IMPACT ZONE" : "ISOLATED / SAFE"}
                </dd>
                <dt>rbac write scope</dt>
                <dd>{selected.tagScoped ? "aegisops.io/remediable=true" : "read-only (protected)"}</dd>
              </dl>

              <p className="topo-detail">{selected.detail}</p>

              <div className="row" style={{ marginTop: "auto", paddingTop: 12 }}>
                <a className="btn small" href="#board">
                  Open Command Board
                </a>
                <a className="btn ghost small" href="#safety">
                  Inspect RBAC boundaries
                </a>
              </div>
            </aside>
          ) : null}
        </div>
      </div>
    </section>
  );
}
