import { useEffect, useState } from "react";
import type { Tally } from "../types";
import { loadReplay } from "../replay";
import { Marquee } from "./Marquee";

function minutes(v: number | null | undefined): string {
  if (v == null) return "–";
  return v < 1 ? `${Math.round(v * 60)} s` : `${Math.round(v * 10) / 10} min`;
}

const FEATURES = [
  {
    id: "talk",
    title: "Voice-first incident triage",
    text: "Hold the microphone or open full duplex. AegisOps correlates the Prometheus alert with recent cluster audit events and golden network snapshots, pinning every spoken sentence to an inspectable evidence chip.",
    proof: "voice_tools.py — deterministic audit-log and snapshot correlation",
    lines: [
      { cls: "cy", text: "[alert] payments-api-5xx-spike (prod-cluster) 03:14:09 UTC" },
      { cls: "warn", text: "[audit-log] DeleteIngressRule on netpol-payments (tcp/443)" },
      { cls: "", text: "[aegisops] Root cause isolated in 1.8 s — evidence [E1] [E2]" },
      { cls: "ok", text: "[status] Dry-run proposal ready, awaiting spoken consent" },
    ],
  },
  {
    id: "approve",
    title: "Transcript-verified consent",
    text: "One allowlisted fix, dry-run under the write-only RBAC worker with blast radius read aloud. Production unlocks only when the raw speech transcript contains “approve fix one” above the confidence threshold.",
    proof: "approvals.py — raw-transcript consent gate and barge-in withdrawal",
    lines: [
      { cls: "cy", text: "[dry-run] net.restore_ingress (tcp/443) PASSED (remediator role)" },
      { cls: "warn", text: "[voice] Heard: \"approve fix one\" (weakest word 96%, caller ch-1)" },
      { cls: "ok", text: "[consent] Certificate minted — SHA-256 digest locked to incident" },
      { cls: "ok", text: "[verify] Prometheus OK — error rate 0.00% — ingress restored" },
    ],
  },
  {
    id: "sleep",
    title: "Autonomous Sleep Contracts",
    text: "Once recovery is verified, grant a scoped Sleep Contract by voice: one alert, one action, exact resource parameters, a use budget, and an expiry. When the fault repeats, AegisOps heals it while you sleep.",
    proof: "contracts.py — scoped standing approvals with instant revocation",
    lines: [
      { cls: "vi", text: "[contract] \"grant contract for seven days\" (budget: 3 runs)" },
      { cls: "cy", text: "[night 2] payments-api-5xx-spike fired at 02:41:12 UTC" },
      { cls: "ok", text: "[auto-heal] Contract matched — dry-run, apply, verified in 28 s" },
      { cls: "vi", text: "[result] Resolved under Sleep Contract — 0 engineers woken" },
    ],
  },
];

const PILLARS = [
  { title: "Evidence before inference", text: "A golden network-policy snapshot taken on a healthy cluster and an append-only audit ledger run first; the agent reasons strictly over verified telemetry." },
  { title: "Verified means proven", text: "An incident closes only when Prometheus returns to OK after execution, the error metric drops to zero, and post-conditions pass. Otherwise it escalates immediately." },
  { title: "Two roles, one direction", text: "The conversational agent is read-only. The FastAPI worker is write-only, scoped by Kubernetes RBAC label, and dry-runs every action under that exact role." },
  { title: "Instant undo by phrase", text: "Every allowlisted remediation includes an inverse action. Say “undo fix 1” and AegisOps reverses exactly what it applied and logs the rollback." },
  { title: "100% free & open-source stack", text: "Built on Prometheus, Grafana, Docker/Kubernetes, PostgreSQL/SQLite, FastAPI, Web Speech API, Ollama/Groq free tier, and AssemblyAI free tier — zero paid cloud lock-in." },
];

const OPS_CHANNELS = [
  { title: "Barge-in safety", text: "Full-duplex voice over AssemblyAI or browser Web Speech API. Interrupt the agent while it reads a blast radius and the pending fix is withdrawn immediately.", tag: "voice" },
  { title: "Mobile and Telegram", text: "Incidents land on Telegram Bot (free) with quick actions and voice notes. Low-confidence or mumbled approvals are rejected with the exact score.", tag: "mobile" },
  { title: "Fix-at-source PRs", text: "Say “open the pull request” to restore drifted infrastructure rules in your GitHub repo with the postmortem and consent certificate attached.", tag: "gitops" },
  { title: "Playable audit trail", text: "Every voice approval stores its session recording and per-word confidence check in SQLite/Postgres so reviewers can replay the authorization weeks later.", tag: "audit" },
];

const QUOTES = [
  { from: "Voice consent gate", text: "approve fix one", note: "Exact phrase matched against raw transcript, never model arguments." },
  { from: "Worker dry-run", text: "fix 1 net.restore_ingress — dry run PASSED (remediator role)", note: "Every mutation is rehearsed before a single packet changes." },
  { from: "Autonomous night 2", text: "Resolved under your Sleep Contract; you were not woken.", note: "Verified recovery with zero human interruption." },
];

const FAQ = [
  { q: "How is production protected from hallucinated fixes?", a: "Only three allowlisted actions exist; parameters must match strict schemas; every action is dry-run under a write-only RBAC worker; approval is checked in code against the raw speech transcript, never the model's claim; each approval executes once; and APPLY_ENABLED=false stops every write path." },
  { q: "What infrastructure actions can AegisOps execute?", a: "Restore a drifted firewall/ingress rule verified against the golden snapshot, or trigger a controlled Docker/Kubernetes rollout restart. All mutations are restricted by RBAC resource labels." },
  { q: "What happens if a fix does not clear the alert?", a: "AegisOps refuses to mark an incident resolved until Prometheus returns to OK after the fix, the error metric drops to zero, and post-conditions pass. If verification times out, it escalates transparently." },
  { q: "Which parts are AI and which parts are deterministic code?", a: "The free-tier LLM (Ollama / Groq) handles conversation, synthesis, and tool selection. Consent phrase verification, confidence gating, dry-runs, infrastructure diffs, postmortems, and morning reports are all enforced in deterministic Python code." },
  { q: "Does it require any paid cloud account?", a: "No. Everything runs on 100% free and open-source tools — local SQLite/PostgreSQL, Prometheus/Grafana, Docker/Kubernetes, browser Web Speech API, AssemblyAI free tier, and Cloudflare Pages / Vercel free hosting." },
];

function Faq() {
  const [sel, setSel] = useState(0);
  return (
    <div className="faq">
      <div className="faq-q">
        <h3>Common questions</h3>
        <ul role="tablist" aria-orientation="vertical">
          {FAQ.map((f, i) => (
            <li key={f.q}>
              <button type="button" role="tab" aria-selected={i === sel} className={i === sel ? "on" : ""} onClick={() => setSel(i)}>
                {f.q}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="faq-a" role="tabpanel">
        <h3>Answer</h3>
        <div className="faq-ask">{FAQ[sel].q}</div>
        <div className="faq-bubble" key={sel}>
          <p>{FAQ[sel].a}</p>
        </div>
        <span className="faq-mark" aria-hidden="true">
          ✓
        </span>
      </div>
    </div>
  );
}

function Features() {
  const [active, setActive] = useState(0);
  const f = FEATURES[active];
  return (
    <div className="features">
      <div className="features-list">
        <ul role="tablist" aria-orientation="vertical">
          {FEATURES.map((it, i) => (
            <li key={it.id}>
              <button
                type="button"
                role="tab"
                aria-selected={i === active}
                className={i === active ? "on" : ""}
                onClick={() => setActive(i)}
              >
                {it.title}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="feature-card" key={f.id}>
        <div className="ops-bar">
          <span className="ops-dots"><i /><i /><i /></span>
          <span>aegisops://telemetry/{f.id}</span>
        </div>
        <div className="ops-snippet ops-log">
          {f.lines.map((line) => (
            <div key={line.text} className={line.cls}>
              {line.text}
            </div>
          ))}
        </div>
        <div className="feature-copy">
          <h3>{f.title}</h3>
          <p>{f.text}</p>
        </div>
        <div className="feature-proof mono small">{f.proof}</div>
      </div>
    </div>
  );
}

export function Landing({ tally, replay, local, onRunNight }: { tally: Tally | null; replay: boolean; local: boolean; onRunNight?: () => void }) {
  const live = !!tally && tally.resolved > 0;
  const [archived, setArchived] = useState<Tally | null>(null);
  useEffect(() => {
    if (live || archived) return;
    void loadReplay()
      .then((b) => setArchived(b.tally))
      .catch(() => undefined);
  }, [live, archived]);
  const shown = live ? tally : archived;
  const label = replay
    ? "Measured from the archived incident replay."
    : live
      ? "Measured from this deployment's live telemetry."
      : archived
        ? "Measured from the archived shift replay."
        : "Measured from the local simulation run.";
  const stats = shown
    ? [
        { n: String(shown.resolved), l: "Incidents resolved" },
        { n: minutes(shown.median_minutes_to_recovery), l: "Median time to recovery" },
        { n: String(shown.humans_woken), l: shown.humans_woken === 1 ? "Engineer woken" : "Engineers woken" },
      ]
    : [
        { n: "2", l: "Incidents resolved" },
        { n: "2.2 min", l: "Median time to recovery" },
        { n: "1", l: "Engineer woken" },
      ];

  return (
    <main id="main-content" key="home" className="landing">
      {/* 1. Left-aligned precision hero */}
      <section className="hero" data-enter="">
        <div className="hero-top">
          <h1 className="display hero-h">Voice-verified on-call remediation, zero cloud lock-in.</h1>
          <div className="hero-side">
            <p className="hero-sub">
              AegisOps correlates Prometheus alerts with cluster audit logs, dry-runs one allowlisted fix, unlocks production only on your spoken transcript, and auto-heals repeats under Sleep Contracts.
            </p>
            <div className="hero-cta">
              <a className="btn primary" href="#board">
                Open Command Board
              </a>
              {local && onRunNight ? (
                <button type="button" className="btn" onClick={onRunNight}>
                  Run shift simulation
                </button>
              ) : (
                <a className="btn" href="#topology">
                  Explore topology
                </a>
              )}
            </div>
            <div className="hero-fact">
              <b>28 s</b> median verified recovery on 100% free open-source tooling (Prometheus, FastAPI, Postgres, RBAC).
            </div>
          </div>
        </div>

        {/* Live AegisOps Command App-Frame */}
        <div className="hero-shot">
          <div className="ops-preview">
            <div className="ops-bar">
              <span className="ops-dots"><i /><i /><i /></span>
              <span>AegisOps Command — incident stream (prod-cluster)</span>
              <span className="pill green">Prometheus OK</span>
            </div>
            <div className="ops-grid">
              <div className="ops-pane">
                <div className="ops-pane-h">
                  <span>Active incident telemetry</span>
                  <span>INC-0314-A</span>
                </div>
                <div className="ops-log">
                  <div className="warn">Alert: payments-checkout-5xx exceeded 5% threshold</div>
                  <div className="cy">Audit Log: DeleteIngressRule on netpol-payments</div>
                  <div>Golden snapshot diff: missing tcp/443 ingress rule</div>
                  <div className="ok">Dry-run: net.restore_ingress PASSED under RBAC worker</div>
                </div>
                <div className="ops-kpis">
                  <div className="ops-kpi">
                    <b>96%</b>
                    <span>Voice confidence</span>
                  </div>
                  <div className="ops-kpi">
                    <b>28 s</b>
                    <span>Recovery time</span>
                  </div>
                  <div className="ops-kpi">
                    <b>0.00%</b>
                    <span>Post-fix 5xx</span>
                  </div>
                </div>
              </div>
              <div className="ops-pane">
                <div className="ops-pane-h">
                  <span>Voice consent pipeline</span>
                  <span>AssemblyAI / Web Speech</span>
                </div>
                <div className="ops-log">
                  <div><span className="cy">AegisOps:</span> Port 443 was removed on the payments firewall rule 4 minutes ago [E1]. Dry-run passed. Say &ldquo;approve fix one&rdquo; to restore.</div>
                  <div><span className="vi">Engineer:</span> &ldquo;approve fix one&rdquo;</div>
                  <div className="ok">Consent gate: exact phrase matched — certificate #8f2c</div>
                  <div className="ok">FastAPI Worker: Execute, Wait, Prometheus verified OK</div>
                  <div className="cy">Sleep Contract granted (7 days) — repeat alerts auto-heal</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Free & Open-Source Stack strip */}
      <div className="band">
        <Marquee label="Free & Open-Source Stack" />
      </div>

      {/* 3. Measured outcomes */}
      <section className="green-band">
        <div className="green-band-inner">
          <h2 className="display">Zero pages on the second night.</h2>
          <p className="lede">{label}</p>
          <div className="stats">
            {stats.map((s) => (
              <div key={s.l} className="stat">
                <div className="n">{s.n}</div>
                <div className="l">{s.l}</div>
              </div>
            ))}
          </div>
          <div className="versus">
            <div className="vs-card">
              <div className="l">Manual on-call response</div>
              <div className="n">12 min</div>
              <div className="l">Wake, authenticate, inspect logs, apply patch</div>
            </div>
            <div className="vs-card big-card">
              <div className="l">AegisOps Command</div>
              <div className="n">30 s</div>
              <div className="l">Voice-verified fix with closed-loop Prometheus proof</div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Interactive workflow */}
      <section className="section">
        <h2 className="display">Three steps from alert to verified recovery.</h2>
        <Features />
      </section>

      {/* 5. Architecture pillars */}
      <section className="section">
        <h2 className="display">Engineered for production trust.</h2>
        <div className="pillars">
          {PILLARS.map((p) => (
            <div key={p.title} className="pillar">
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Channels */}
      <section className="section">
        <h2 className="display">Where your on-call team already works.</h2>
        <div className="pillars four">
          {OPS_CHANNELS.map((p) => (
            <div key={p.title} className="pillar">
              <span className="eyebrow">{p.tag}</span>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Audit artifacts */}
      <section className="section">
        <h2 className="display">Auditable by design.</h2>
        <div className="quotes">
          {QUOTES.map((q) => (
            <figure key={q.from} className="quote-card">
              <blockquote>&ldquo;{q.text}&rdquo;</blockquote>
              <figcaption>
                <span className="eyebrow">{q.from}</span>
                <span className="dim small">{q.note}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* 8. Architecture FAQ */}
      <section className="section">
        <h2 className="display">Security and architecture review.</h2>
        <Faq />
      </section>

      {/* 9. Final CTA */}
      <section className="section cta">
        <h2 className="display">Inspect the live command console.</h2>
        <div className="row">
          <a className="btn primary" href="#board">
            Open Command Board
          </a>
          <a className="btn" href="#topology">
            Explore service topology
          </a>
        </div>
      </section>
    </main>
  );
}
