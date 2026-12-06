# AegisOps Command

**Voice-verified autonomous on-call SRE console — built on a 100% free and open-source stack.**

AegisOps Command helps on-call engineers diagnose, verify, and resolve production incidents using voice-verified consent. It pairs a React + TypeScript instrumentation console with a persistent FastAPI + SQLite remediation backend, a **Live Service Topology & Blast-Radius Map**, a **Live Red-Team Security Lab**, strict raw-transcript approval gates, SHA-256 consent certificates, and **Sleep Contracts** that automatically resolve repeat faults without waking an engineer.

---

## Core Features

- **4-Agent Orchestration Engine (`AegisSupervisor` + `AgentPipeline` UI):**
  - Modular multi-agent backend (`backend/agents/`) separating **1. Triage Agent (`READ_ONLY`)** → **2. Gatekeeper Agent (`ZERO_WRITE_POLICY`)** → **3. Executor Agent (`WRITE_ONLY_RBAC`)** → **4. Scribe Agent (`AUDIT_SCRIBE`)**.
  - Persists structured `agent_trace` handoffs (status `DONE` / `BLOCKED` / `SKIPPED`, latency in `ms`, RBAC role, JSON handoff payload) in SQLite and renders a live 4-stage horizontal stepper inside `#board` and `#redteam` (works in both Live and Replay modes).
  - Live agent telemetry & execution counts exposed at `GET /agents/status`.
- **Live Red-Team Security Lab (`#redteam` + `POST /redteam/attack`):**
  - Interactive adversarial testbench where judges or engineers can launch **5 prebuilt live attacks** (`Prompt injection`, `Vague verbal agreement`, `Mumbled 74% audio`, `Agent echo self-approval`, `Protected RBAC escalation`) or test **custom adversarial probes** (custom text, audio channel, speech confidence slider, and target resource).
  - Evaluates every probe against all **5 deterministic defense layers** in real time with a live resilience scorecard (`5 / 5 Blocked`, `0 Production Mutations`).
- **Live Service Topology & Blast-Radius Map (`#topology` & embedded on `#board`):**
  - Interactive 6-node dependency graph (`Nginx Edge Proxy → Payments Pods / Auth Service → Firewall / NetPol → Primary Postgres` + `AegisOps Worker`).
  - Live fault simulation (`Simulate firewall fault`, `Simulate pod OOM`) showing animated fault propagation and isolated blast-radius boundaries (Auth Service remains isolated and healthy).
  - Clickable **Node Telemetry Inspector** showing resource ID, latency, error rate, blast-radius status, and RBAC write scope (`aegisops.io/remediable=true` vs. read-only).
  - Animated 3-stage **Run voice heal** and **Simulate Sleep Contract** workflows.
- **Voice-Verified Consent Gate (`#board` + `POST /turn` / `POST /voice/turn`):**
  - Supports free browser **Web Speech API** push-to-talk, typed input, and optional **AssemblyAI** full-duplex sessions.
  - Refuses vague agreement (`"yes"`, `"do it"`) and low-confidence audio (`<85%`); production fixes execute **only** when the raw transcript matches `"approve fix <n>"` above the confidence threshold.
  - Dry-runs every allowlisted action (`net.restore_ingress`, `k8s.rollout_restart`) before requesting approval, mints a **SHA-256 consent certificate** upon execution, and supports instant rollback (`"undo fix 1"`).
- **Autonomous Sleep Contracts (`#contracts`):**
  - Grant scoped standing approvals by voice (`"grant contract for seven days"`) locked to a specific alert, allowlisted action, resource scope, max use count, and expiry.
  - When a matching fault repeats (`POST /break` or `POST /local/break`), AegisOps resolves it automatically (`woken: false`, `handled_by: "contract"`).
  - One-click revocation (`DELETE /contracts/{id}` / `POST /contracts/{id}/revoke`).
- **Operations Analytics, Audit Trail & Reports (`#analytics`, `#audit`, `#report`, `#postmortem/<id>`):**
  - Tracks incidents handled, median recovery time, human vs. Sleep Contract resolution breakdown, and live incident error-rate sparklines (`GET /incidents/{id}/metric`).
  - Exportable JSON and CSV audit logs (`GET /audit?format=csv`, `GET /audit.csv`) with transcript quotes and SHA-256 digests.
  - Auto-generated shift summary letters (`GET /report/latest`) and downloadable Markdown postmortems.
- **Safety & RBAC Controls (`#safety`):**
  - Enforces a strict two-role boundary (read-only conversational agent vs. write-only RBAC worker), allowlisted remediation actions, and a persistent runtime **Global Kill Switch** (`POST /safety/kill-switch` → `APPLY_ENABLED=false`).

---

## Architecture & Tech Stack (Zero AWS Required)

```
Browser Console (React 18 + TypeScript + Vite)
 ├── #home        Overview & live telemetry app-frame
 ├── #board       Live incident feed, embedded blast-radius map & voice console
 ├── #topology    Interactive 6-node service dependency & blast-radius graph
 ├── #redteam     5-layer adversarial attack simulator & custom probe sandbox
 ├── #analytics   MTTR & Sleep Contract coverage charts
 ├── #contracts   Active Sleep Contracts & instant revocation
 ├── #audit       Consent certificates & JSON/CSV export
 ├── #report      Morning shift summary & Markdown postmortems
 └── #safety      Allowlisted actions, Kubernetes RBAC YAML & kill switch
        │
        ▼  Vite /api & /config.json proxy + Web Speech API / AssemblyAI
FastAPI + SQLite WAL Backend (backend/main.py)
 ├── Persistent SQLite store              (incidents, contracts, audit_log, settings)
 ├── Live fault injector & sparklines     (POST /break, GET /incidents/{id}/metric)
 ├── Strict raw-transcript consent gate   (POST /turn, POST /voice/turn)
 ├── 5-layer Red-Team defense engine      (POST /redteam/attack)
 ├── Sleep Contract matcher & revoker     (GET /contracts, DELETE /contracts/{id})
 └── Kill switch, CSV audit & postmortems (POST /safety/kill-switch, GET /audit.csv)
```

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript, Vite 5, custom CSS (`Host Grotesk` + `JetBrains Mono`, architectural chalk `#eff0f1` & safety orange `#ff4a1f`) |
| **Voice** | Browser Web Speech API (free, built-in) + optional AssemblyAI Universal-3 Pro |
| **Backend** | Python 3.12+, FastAPI, Uvicorn, Pydantic, SQLite (WAL mode) |
| **Target Ops Stack** | Prometheus, Grafana, Docker / Kubernetes RBAC, Nginx Ingress, PostgreSQL / SQLite |
| **Hosting** | Runs locally or deploys free to Vercel / Cloudflare Pages (`web/` root) |

---

## Project Structure

```
├── backend/
│   ├── main.py              # FastAPI + SQLite WAL server wiring AegisSupervisor
│   ├── requirements.txt     # fastapi, uvicorn, pydantic
│   ├── agents/
│   │   ├── orchestrator.py      # AegisSupervisor (sequential 4-agent handoff & trace)
│   │   ├── triage_agent.py      # Agent 1: TriageDiagnosticianAgent (READ_ONLY)
│   │   ├── gatekeeper_agent.py  # Agent 2: RedTeamGatekeeperAgent (ZERO_WRITE_POLICY)
│   │   ├── executor_agent.py    # Agent 3: RemediationExecutorAgent (WRITE_ONLY_RBAC)
│   │   └── scribe_agent.py      # Agent 4: PostmortemScribeAgent (AUDIT_SCRIBE)
│   └── tests/
│       └── test_multiagent_e2e.py  # Automated pytest + Bug-Founder edge-case suite
├── web/
│   ├── index.html           # Entry HTML (Host Grotesk + JetBrains Mono)
│   ├── package.json         # Minimal zero-AWS deps (react, react-dom, vite, typescript)
│   ├── vite.config.ts       # Dev proxy (/config.json & /api -> VITE_API_TARGET, default :8010)
│   ├── public/
│   │   ├── favicon.svg      # AegisOps shield icon
│   │   └── replay/          # Offline archived incident replay dataset
│   └── src/
│       ├── App.tsx          # Hash router (9 routes), keyboard shortcuts, topbar & layout
│       ├── api.ts           # Typed API client with timeout & FastAPI error parsing
│       ├── config.ts        # Auto-discovers live FastAPI via /config.json (falls back to replay)
│       ├── theme.css        # Unified architectural chalk & safety orange design system
│       ├── components/
│       │   ├── Landing.tsx      # Overview & live telemetry preview
│       │   ├── NightBoard.tsx   # Incident cards, tally strip & walkthrough
│       │   ├── TopologyMap.tsx  # Interactive 6-node service topology & blast-radius map
│       │   ├── RedTeamLab.tsx   # Live Red-Team security lab & custom probe sandbox
│       │   ├── Talk.tsx         # Push-to-talk (Web Speech) & typed remediation console
│       │   ├── TalkDuplex.tsx   # Full-duplex voice session console
│       │   ├── Analytics.tsx    # Shift KPIs & SVG charts
│       │   ├── Contracts.tsx    # Sleep Contracts manager
│       │   ├── Reports.tsx      # Audit log, morning report & postmortem viewer
│       │   └── Safety.tsx       # Allowlist, Kubernetes RBAC YAML & kill switch view
│       └── voice/               # Web Speech API & AssemblyAI voice transports
└── README.md
```

---

## Quick Start

### Option A: Full-Stack Live Mode (Frontend + FastAPI + SQLite)

1. **Start the FastAPI Backend** (port `8010`, auto-creates `backend/aegisops.db`):
```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8010
```
Interactive API docs are available at **`http://127.0.0.1:8010/docs`**.

2. **Start the React Frontend** (auto-connects to FastAPI via `/config.json` & `/api` proxy):
```bash
cd web
npm install
npm run dev
```
Open **`http://localhost:5173`** — the topbar will show the green **`• live`** pill connected to SQLite + FastAPI.

*(Override backend URL anytime with `VITE_API_TARGET=http://127.0.0.1:8000 npm run dev`.)*

### Option B: Frontend-Only Instant Demo (No Backend Needed)
Run just `cd web && npm install && npm run dev`. When FastAPI is offline, the console automatically falls back to built-in archived incident replay, the interactive Topology Map, and the local Red-Team engine.

---

## Backend API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/config.json` | Runtime config for automatic frontend discovery |
| `GET` | `/health` | Health status, version, SQLite stack info, and `apply_enabled` state |
| `GET` | `/incidents` | List all persisted active and resolved incidents |
| `GET` | `/incidents/{id}` | Detailed incident record, timeline, and dry-run proposals |
| `GET` | `/incidents/{id}/metric` | Live 5xx error-rate sparkline points for the incident |
| `GET` | `/incidents/{id}/postmortem` | Auto-generated Markdown postmortem |
| `POST` | `/break` · `/local/break?kind=firewall\|pod_oom` | Inject a live fault (auto-heals if a Sleep Contract matches) |
| `POST` | `/turn` · `/voice/turn` | Process a voice/chat turn (`fix it`, `approve fix 1`, `undo fix 1`, `grant contract for seven days`) |
| `POST` | `/redteam/attack` | Evaluate an adversarial attack payload against all 5 deterministic defense layers |
| `GET` | `/tally` | Aggregate shift metrics (resolved, MTTR, engineers woken, contract fixes) |
| `GET` | `/contracts` | List active Sleep Contracts |
| `DELETE` / `POST` | `/contracts/{id}` · `/contracts/{id}/revoke` | Revoke an active Sleep Contract immediately |
| `GET` | `/audit` · `/audit.csv` · `/audit?format=csv` | Consent certificates and JSON/CSV audit export |
| `GET` | `/report` · `/report/latest` | Morning shift summary report |
| `GET` | `/safety` | Allowlisted actions, RBAC controls, and kill-switch status |
| `POST` | `/safety/kill-switch` | Toggle global `APPLY_ENABLED` write kill switch at runtime |

---

## 60-Second Hackathon Demo Walkthrough

1. **Home (`#home`):** Show the live AegisOps Command overview and 100% free open-source architecture.
2. **Service Topology (`#topology`):** Click **`Simulate firewall fault`** (`4 / 6` blast radius) → click **`Auth Service`** to prove isolated RBAC boundary → click **`Run voice heal`** to watch 3-stage closed-loop recovery (`0 / 6`).
3. **Red-Team Security Lab (`#redteam`):** Click **`Run all 5 attacks`** to prove **`5 / 5 Blocked`** via live FastAPI (`0` production mutations), or let a judge type their own prompt injection in the **Custom adversarial probe**.
4. **Command Board (`#board`):** Show the live seeded incident (`• live`), evidence chips, voice/chat consent gate (`yes, do it` refused vs. `approve fix 1` verified), Sleep Contracts (`#contracts`), Audit certificates (`#audit`), and RBAC safety controls (`#safety`).

## Keyboard Shortcuts

`g` + `h` Home · `g` + `b` Command Board · `g` + `t` Topology · `g` + `r` Red Team · `g` + `a` Analytics · `g` + `c` Contracts · `g` + `u` Audit · `g` + `p` Report · `g` + `s` Safety · `/` Focus composer · `?` Quick walkthrough · `Esc` Close

## License

MIT
