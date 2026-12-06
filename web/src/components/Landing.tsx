import { useEffect, useState } from "react";
import type { Tally } from "../types";
import { loadReplay } from "../replay";
import { Marquee } from "./Marquee";

function minutes(v: number | null | undefined): string {
  if (v == null) return "–";
  return v < 1 ? `${Math.round(v * 60)} s` : `${Math.round(v * 10) / 10} min`;
}

interface OrbitCard {
  id: string;
  title: string;
  tag: string;
  metric: string;
  sub: string;
  status: string;
  pill: "green" | "amber" | "red" | "lilac";
  href: string;
  svg: "agents" | "topology" | "shield" | "contract";
}

const ORBIT_CARDS: OrbitCard[] = [
  {
    id: "agents",
    title: "4-Agent Orchestrator",
    tag: "AegisSupervisor",
    metric: "0.8 ms",
    sub: "Triage · Gatekeeper · Executor · Scribe",
    status: "4 ROLES",
    pill: "green",
    href: "#board",
    svg: "agents",
  },
  {
    id: "topology",
    title: "Blast-Radius Topology",
    tag: "6-Node Live Graph",
    metric: "4/6 → 0/6",
    sub: "Auth Isolated · RBAC Scoped",
    status: "LIVE MAP",
    pill: "amber",
    href: "#topology",
    svg: "topology",
  },
  {
    id: "redteam",
    title: "5-Layer Red-Team Shield",
    tag: "Zero-Write Gatekeeper",
    metric: "5 / 5",
    sub: "Blocked · >=85% Conf · 0 Mutations",
    status: "HARDENED",
    pill: "red",
    href: "#redteam",
    svg: "shield",
  },
  {
    id: "contracts",
    title: "Sleep Contracts",
    tag: "Autonomous Auto-Heal",
    metric: "0 WOKEN",
    sub: "7d TTL · 3 Runs · SHA-256 Cert",
    status: "ACTIVE",
    pill: "lilac",
    href: "#contracts",
    svg: "contract",
  },
];

function CardVisual({ kind }: { kind: OrbitCard["svg"] }) {
  if (kind === "agents") {
    return (
      <svg viewBox="0 0 240 84" className="orb-svg" aria-hidden="true">
        <line x1="28" y1="42" x2="212" y2="42" stroke="#18191b" strokeOpacity="0.2" strokeWidth="2" />
        <line x1="28" y1="42" x2="212" y2="42" stroke="#ff4a1f" strokeWidth="2" strokeDasharray="6 8" className="topo-flow" />
        {[
          { x: 28, c: "#15803d", t: "T1" },
          { x: 90, c: "#ff4a1f", t: "G2" },
          { x: 150, c: "#15803d", t: "E3" },
          { x: 212, c: "#18191b", t: "S4" },
        ].map((n) => (
          <g key={n.t} transform={`translate(${n.x}, 42)`}>
            <circle r="15" fill="#ffffff" stroke={n.c} strokeWidth="2" />
            <text y="4" textAnchor="middle" fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="600" fill="#18191b">
              {n.t}
            </text>
          </g>
        ))}
      </svg>
    );
  }
  if (kind === "topology") {
    return (
      <svg viewBox="0 0 240 84" className="orb-svg" aria-hidden="true">
        <line x1="34" y1="42" x2="105" y2="20" stroke="#ff4a1f" strokeWidth="2" strokeDasharray="5 6" className="topo-flow bad" />
        <line x1="34" y1="42" x2="105" y2="64" stroke="#15803d" strokeWidth="2" />
        <line x1="105" y1="20" x2="202" y2="42" stroke="#ff4a1f" strokeWidth="2" strokeDasharray="5 6" className="topo-flow bad" />
        <line x1="105" y1="64" x2="202" y2="42" stroke="#15803d" strokeWidth="1.5" strokeOpacity="0.5" />
        <circle cx="34" cy="42" r="11" fill="#ffffff" stroke="#ff4a1f" strokeWidth="2" />
        <circle cx="105" cy="20" r="11" fill="#ffffff" stroke="#ff4a1f" strokeWidth="2" />
        <circle cx="105" cy="64" r="11" fill="#ffffff" stroke="#15803d" strokeWidth="2" />
        <circle cx="202" cy="42" r="11" fill="#ffffff" stroke="#b45309" strokeWidth="2" />
      </svg>
    );
  }
  if (kind === "shield") {
    return (
      <svg viewBox="0 0 240 84" className="orb-svg" aria-hidden="true">
        <circle cx="120" cy="42" r="34" fill="none" stroke="#ff4a1f" strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="120" cy="42" r="24" fill="none" stroke="#15803d" strokeOpacity="0.45" strokeWidth="1.5" />
        <path d="M120 18L138 25V41C138 52 130 60 120 64C110 60 102 52 102 41V25L120 18Z" fill="#ffffff" stroke="#18191b" strokeWidth="2" />
        <path d="M112 42L118 48L129 35" fill="none" stroke="#15803d" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 240 84" className="orb-svg" aria-hidden="true">
      <rect x="28" y="20" width="184" height="44" rx="6" fill="#18191b" />
      <path d="M44 44H74L86 28L102 56L114 44H196" fill="none" stroke="#ff4a1f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="196" cy="44" r="3.5" fill="#22c55e" />
    </svg>
  );
}

export function Landing({ tally, replay, local, onRunNight }: { tally: Tally | null; replay: boolean; local: boolean; onRunNight?: () => void }) {
  const live = Boolean(tally && tally.resolved > 0);
  const [archived, setArchived] = useState<Tally | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (live || archived) return;
    void loadReplay()
      .then((b) => setArchived(b.tally))
      .catch(() => undefined);
  }, [live, archived]);

  const shown = live ? tally : archived;
  const stats = shown
    ? [
        { n: String(shown.resolved), l: "Resolved" },
        { n: minutes(shown.median_minutes_to_recovery), l: "Median MTTR" },
        { n: String(shown.humans_woken), l: "Woken" },
        { n: "5 / 5", l: "Gates Active" },
      ]
    : [
        { n: "2", l: "Resolved" },
        { n: "28 s", l: "Median MTTR" },
        { n: "0", l: "Repeat Woken" },
        { n: "5 / 5", l: "Gates Active" },
      ];

  return (
    <main id="main-content" key="home" className="landing cockpit-home">
      <section className="hero cockpit-hero" data-enter="">
        <div className="cockpit-top">
          <div>
            <div className="row" style={{ gap: 8, marginBottom: 10 }}>
              <span className="pill green">{replay ? "REPLAY" : "LIVE COCKPIT"}</span>
              <span className="mono small faint">4-AGENT · ZERO AWS · SQLITE WAL</span>
            </div>
            <h1 className="display hero-h">AegisOps Command</h1>
          </div>
          <div className="hero-cta">
            <a className="btn primary" href="#board">
              Command Board
            </a>
            {local && onRunNight ? (
              <button type="button" className="btn" onClick={onRunNight}>
                Run Shift
              </button>
            ) : (
              <a className="btn" href="#topology">
                Topology
              </a>
            )}
            <a className="btn" href="#redteam">
              Red Team
            </a>
          </div>
        </div>

        {/* 3D Automated Orbiting Subsystem Carousel */}
        <div
          className={`orbit-stage${paused ? " paused" : ""}`}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="orbit-ring">
            {ORBIT_CARDS.map((card, idx) => (
              <a
                key={card.id}
                href={card.href}
                className="orbit-card"
                style={{ "--card-i": idx } as React.CSSProperties}
              >
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className="mono small faint">{card.tag}</span>
                  <span className={`pill ${card.pill}`}>{card.status}</span>
                </div>
                <div className="orb-title">{card.title}</div>
                <CardVisual kind={card.svg} />
                <div className="orb-foot">
                  <span className="orb-metric">{card.metric}</span>
                  <span className="mono small faint">{card.sub}</span>
                </div>
              </a>
            ))}
          </div>
        </div>

        {/* Pure Micro-Telemetry KPI Strip */}
        <div className="cockpit-kpis">
          {stats.map((s) => (
            <div key={s.l} className="stat">
              <div className="n">{s.n}</div>
              <div className="l mono">{s.l}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="band">
        <Marquee label="Stack" />
      </div>
    </main>
  );
}
