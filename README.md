# AegisOps Command

**Voice-verified autonomous on-call SRE console — built on a 100% free and open-source stack.**

AegisOps Command helps on-call engineers diagnose, verify, and resolve production incidents using voice-verified consent. It pairs a React + TypeScript instrumentation console with a lightweight FastAPI remediation backend, a **Live Service Topology & Blast-Radius Map**, strict raw-transcript approval gates, SHA-256 consent certificates, and **Sleep Contracts** that automatically resolve repeat faults without waking an engineer.

---

## Core Features

- **Live Red-Team Security Lab (`#redteam` + `POST /redteam/attack`):**
  - Interactive adversarial testbench where anyone can launch 5 live attacks (`Prompt injection`, `Vague consent`, `Mumbled 74% audio`, `Agent echo spoofing`, `Protected RBAC escalation`) or type their own custom attack prompt and verify all 5 deterministic safety layers block it with `0` production mutations.
- **Live Service Topology & Blast-Radius Map (`#topology` & embedded on `#board`):**
  - Interactive 6-node dependency graph (`Nginx Edge Proxy → Payments Pods / Auth Service → Firewall / NetPol → Primary Postgres` + `AegisOps Worker`).
  - Live fault simulation (`Simulate firewall fault`, `Simulate pod OOM`) showing animated fault cascade and isolated blast-radius boundaries (e.g., Auth Service remains healthy).
  - Clickable **Node Telemetry Inspector** displaying resource ID, latency, error rate, blast-radius status, and RBAC write scope (`aegisops.io/remediable=true` vs. read-only).
  - Animated 3-stage **Run voice heal** and **Simulate Sleep Contract** workflows.
- **Voice-Verified Consent Gate (`#board` + `POST /voice/turn`):**
  - Supports free browser **Web Speech API** push-to-talk, typed input, and optional **AssemblyAI** full-duplex sessions.
  - Refuses vague agreement (`"yes"`, `"do it"`); production fixes unlock **only** when the raw transcript matches `"approve fix <n>"`.
  - Dry-runs every allowlisted action (`net.restore_ingress`, `k8s.rollout_restart`) before requesting approval and mints a **SHA-256 consent certificate** upon execution.
- **Autonomous Sleep Contracts (`#contracts`):**
  - Grant scoped standing approvals by voice (`"grant contract for seven days"`) locked to a specific alert, allowlisted action, resource scope, max use count, and expiry.
  - When a matching fault repeats (`POST /local/break`), AegisOps resolves it automatically (`woken: false`) and logs the execution.
  - One-click contract revocation (`POST /contracts/{id}/revoke`).
- **Operations Analytics (`#analytics`):**
  - Tracks incidents handled, median recovery time, human vs. Sleep Contract resolution breakdown, and shift telemetry charts.
- **Audit Trail, Morning Report & Postmortems (`#audit`, `#report`, `#postmortem/<id>`):**
  - Exportable JSON/CSV audit trail of every voice approval and Sleep Contract execution with transcript quotes and digests.
  - Auto-generated shift summary letters and downloadable Markdown incident postmortems.
- **Safety & RBAC Controls (`#safety`):**
  - Enforces a strict two-role boundary (read-only conversational agent vs. write-only RBAC worker), allowlisted remediation actions, and a global `APPLY_ENABLED` write kill switch.

---

## Architecture & Tech Stack (Zero AWS Required)

```
Browser Console (React 18 + TypeScript + Vite)
 ├── #home        Overview & live telemetry frame
 ├── #board       Incident feed, embedded blast-radius map & voice console
 ├── #topology    Interactive service dependency & blast-radius graph
 ├── #analytics   MTTR & Sleep Contract coverage charts
 ├── #contracts   Active Sleep Contracts & instant revocation
 ├── #audit       Consent certificates & JSON export
 ├── #report      Morning shift summary & Markdown postmortems
 └── #safety      Allowlisted actions, RBAC policy & kill switch
        │
        ▼  REST / JSON + Web Speech API / AssemblyAI
FastAPI Backend (backend/main.py)
 ├── Incident store & fault injector      (POST /local/break)
 ├── Strict raw-transcript consent gate   (POST /voice/turn)
 ├── Sleep Contract matcher & revoker     (GET /contracts, POST /contracts/{id}/revoke)
 └── Audit log, safety & postmortems      (GET /audit, /safety, /incidents/{id}/postmortem)
```

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript, Vite 5, custom CSS (`Host Grotesk` + `JetBrains Mono`) |
| **Voice** | Browser Web Speech API (free, built-in) + optional AssemblyAI Universal-3 Pro |
| **Backend** | Python 3.12+, FastAPI, Uvicorn, Pydantic |
| **Target Ops Stack** | Prometheus, Grafana, Docker / Kubernetes RBAC, Nginx Ingress, PostgreSQL / SQLite |
| **Hosting** | Runs locally or deploys free to Vercel / Cloudflare Pages (`web/` root) |

---

## Project Structure

```
├── backend/
│   ├── main.py              # FastAPI server (incidents, voice consent gate, Sleep Contracts, audit)
│   └── requirements.txt     # fastapi, uvicorn, pydantic
├── web/
│   ├── index.html           # Entry HTML (Host Grotesk + JetBrains Mono)
│   ├── package.json         # Minimal deps (react, react-dom, vite, typescript)
│   ├── public/
│   │   ├── favicon.svg      # AegisOps shield icon
│   │   └── replay/          # Offline archived incident replay dataset
│   └── src/
│       ├── App.tsx          # Hash router, keyboard shortcuts, topbar & layout
│       ├── theme.css        # Unified architectural chalk & safety orange theme
│       ├── components/
│       │   ├── Landing.tsx      # Overview & live telemetry preview
│       │   ├── NightBoard.tsx   # Incident cards, tally strip & walkthrough
│       │   ├── TopologyMap.tsx  # Interactive 6-node service topology & blast-radius map
│       │   ├── Talk.tsx         # Push-to-talk (Web Speech) & typed remediation console
│       │   ├── TalkDuplex.tsx   # Full-duplex voice session console
│       │   ├── Analytics.tsx    # Shift KPIs & SVG charts
│       │   ├── Contracts.tsx    # Sleep Contracts manager
│       │   ├── Reports.tsx      # Audit log, morning report & postmortem viewer
│       │   └── Safety.tsx       # Allowlist, RBAC YAML & kill switch view
│       └── voice/               # Web Speech API & AssemblyAI voice transports
└── README.md
```

---

## Quick Start

### 1. Run the Frontend Console (Instant Demo — No Backend Needed)
Built-in offline Replay Mode and the interactive Topology Map work immediately:

```bash
cd web
npm install
npm run dev
```
Open **`http://localhost:5173`**.

### 2. Run the FastAPI Backend (Live Fault Injection & Consent API)
```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```
API docs are automatically available at **`http://localhost:8000/docs`**.

---

## Backend API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Health status, version, and `apply_enabled` kill-switch state |
| `GET` | `/incidents` | List all active and resolved incidents |
| `GET` | `/incidents/{id}` | Detailed incident record, timeline, and proposals |
| `GET` | `/incidents/{id}/postmortem` | Auto-generated Markdown postmortem |
| `POST` | `/local/break?kind=firewall\|pod_oom` | Inject a live fault (auto-heals if a Sleep Contract matches) |
| `POST` | `/voice/turn` | Process a voice/chat turn (`fix it`, `approve fix 1`, `grant contract for seven days`) |
| `GET` | `/tally` | Aggregate shift metrics (resolved, MTTR, engineers woken, contract fixes) |
| `GET` | `/contracts` | List active Sleep Contracts |
| `POST` | `/contracts/{id}/revoke` | Revoke an active Sleep Contract immediately |
| `GET` | `/audit` | Consent certificates and execution audit records |
| `GET` | `/safety` | Allowlisted actions, RBAC controls, and kill-switch status |

---

## 60-Second Hackathon Demo Walkthrough

1. Open **`http://localhost:5173`** (`Home`) to show the live AegisOps Command overview.
2. Click **`Explore topology`** (`#topology`) → click **`Simulate firewall fault`** to show fault propagation across 4 nodes while Auth Service stays isolated.
3. Click **`Security / Firewall`** and **`Auth Service`** nodes to inspect live latency, error rates, and RBAC write boundaries.
4. Click **`Run voice heal`** to watch the 3-stage voice-verified recovery loop turn all nodes healthy.
5. Open **`Command Board`** (`#board`), **`Contracts`** (`#contracts`), **`Audit`** (`#audit`), and **`Safety`** (`#safety`) to show evidence chips, Sleep Contracts, consent certificates, and RBAC controls.

## Keyboard Shortcuts

`g` + `h` Home · `g` + `b` Command Board · `g` + `t` Topology · `g` + `a` Analytics · `g` + `c` Contracts · `g` + `u` Audit · `g` + `p` Report · `g` + `s` Safety · `/` Focus composer · `?` Quick walkthrough · `Esc` Close

## License

MIT
