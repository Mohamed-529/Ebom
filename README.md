# AegisOps Command

**Voice-verified autonomous on-call SRE — built on a 100% free and open-source stack.**

AegisOps is an AI-powered incident command center that correlates Prometheus alerts with cluster audit logs and golden network snapshots, dry-runs allowlisted remediations under a write-only RBAC worker, unlocks production **only** when the raw speech transcript matches your exact consent phrase, verifies recovery against Prometheus, and lets you grant scoped **Sleep Contracts** so repeat incidents auto-heal without waking an engineer.

---

## 100% Free & Open-Source Stack (Zero AWS Required)

| Layer | Free / Open-Source Technology |
|---|---|
| **Frontend Console** | React 18 + TypeScript + Vite (free hosting on Vercel / Cloudflare Pages) |
| **Voice & Transcripts** | Browser Web Speech API (free) + AssemblyAI Free Tier (Universal-3 Pro) |
| **LLM Triage** | Ollama (local, free) or Groq / Gemini Free Tier |
| **Metrics & Alerting** | Prometheus + Grafana (open source) |
| **Compute & Network** | Docker / Kubernetes + Nginx Ingress + RBAC Service Accounts |
| **Backend & Worker** | Python FastAPI + SQLite / PostgreSQL (Supabase free tier) |
| **Mobile & GitOps** | Telegram Bot API (free) + GitHub Actions / Pull Requests |

---

## Key Capabilities

- **Voice-Verified Consent Gate:** Production changes unlock only when the raw speech transcript matches `"approve fix <n>"` above the per-word confidence threshold.
- **Live Service Topology & Blast-Radius Map:** Interactive dependency graph (`Nginx Edge → Payments Pods → Firewall/NetPol → Postgres`) with fault injection and animated voice-heal verification.
- **Barge-In Safety:** Speaking over a blast-radius read-back immediately withdraws the pending proposal.
- **Two-Role RBAC Separation:** The conversational agent is strictly read-only. The FastAPI worker is write-only, label-scoped (`aegisops.io/remediable=true`), and dry-runs every action first.
- **Autonomous Sleep Contracts:** Grant scoped standing approvals by voice (`"grant contract for seven days"`) with resource locks, use budgets, and instant revocation.

---

## Quick Start (Zero Cloud Setup Required)

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:5173` — all 8 views (`Home`, `Command Board`, `Topology`, `Analytics`, `Contracts`, `Audit`, `Report`, `Safety`) run immediately with built-in archived incident replay and interactive topology simulation.

## License

MIT
