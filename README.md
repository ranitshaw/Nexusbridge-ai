<div align="center">
  <img src="public/logo.svg" alt="NexusBridge AI Logo" width="76" height="76" />
  <h1>NexusBridge AI</h1>
  <p>
    <strong>Multi-AI Connector Bridge, Smart Role Orchestrator, Zero-Waste Quota Failover &amp; Animated AI Office</strong>
  </p>
  <p>
    <a href="https://nexusbridge-ai.vercel.app"><strong>Live Demo (Vercel)</strong></a>
    &nbsp;•&nbsp;
    <a href="#key-features">Features</a>
    &nbsp;•&nbsp;
    <a href="#architecture">Architecture</a>
    &nbsp;•&nbsp;
    <a href="#security-model">Security</a>
    &nbsp;•&nbsp;
    <a href="#getting-started">Getting Started</a>
  </p>
</div>

---

## Overview

No single AI model excels at everything. **NexusBridge AI** connects **ChatGPT (OpenAI)**, **Claude (Anthropic)**, **Gemini (Google AI)**, and **Antigravity**, alongside **MCP servers** and **web portals**, into a single unified orchestration workspace.

Instead of manually copying prompts between tabs—or losing progress when one app hits its usage limit—NexusBridge lets you delegate tasks across models, override role assignments with a Personal AI Assistant (**Nexus**), wire pipelines visually like **n8n**, watch your AI team collaborate in an animated **AI Office Studio**, and automatically hand off partial work to a backup model when quotas run out.

---

## Key Features

- **Unified Connector Hub & Live Quota Tracking**
  - Monitor remaining credits, token budgets, latency, and reset windows across ChatGPT, Claude, Gemini, and Antigravity.
  - Works out of the box in zero-cost **Bridge Simulation Mode**, or switches per-provider to **Live API Mode** when you enter your own API key locally.
- **Cross-App Command Area & Nexus Personal AI Assistant**
  - Target `@team` (collaborative multi-agent pipeline), a specific specialist (`@Maya`, `@Leo`, `@Aria`, `@Zoe`, `@Kael`), or a direct connector (`@chatgpt`, `@claude`, `@gemini`, `@antigravity`).
  - **Co-Pilot Mode** decomposes your request, explains which model fits each role best (e.g., Gemini for visual/photo generation, ChatGPT for deep research, Claude/Antigravity for code & security), and lets you accept or swap assignments before running.
  - **Auto-Pilot Mode** plans and executes end-to-end automatically.
- **Zero-Waste Quota Failover (`Continue Prior Work` vs. `Start Fresh`)**
  - When any connector reaches 100% quota, disconnects, or returns HTTP `429`, Nexus captures its partial work as a structured handoff artifact and seamlessly transfers execution to the next best backup connector.
  - Built-in **Hit Limit** and **Simulate mid-task limit hit** controls let you test failover behavior anytime.
- **n8n-Style Visual Bridge Diagram**
  - 60fps GPU-accelerated draggable node canvas with zoom controls, click-to-wire output ports, inline wire disconnection (`×`), node enable/disable toggles, and animated SVG data-flow pulses.
- **Animated AI Office Studio**
  - Interactive floorplan where Product, Design, Engineering, Marketing, and Security agents collaborate with curved communication arcs, live task callout bubbles, and **Add / Remove Agent** management anytime.
- **Integrations Vault (API Keys, MCP Servers & Websites)**
  - Register `stdio`, `sse`, or `http` MCP servers and web accounts, and run server-side HTTP reachability probes.
- **Interactive New-User Guide**
  - Built-in 4-step walkthrough modal and dashboard quick-start launcher for first-time users.

---

## Architecture

```text
nexus-ai-bridge/
├── api/
│   └── index.mjs                # Vercel serverless entry point wrapping Express app
├── public/
│   └── logo.svg                 # Custom SVG emblem & favicon
├── scripts/
│   └── build-vercel-prebuilt.mjs
├── server/
│   ├── defaultState.mjs         # Seeded connectors, office agents, graph & integrations
│   ├── index.mjs                # Express REST API + SSE event stream + static dist server
│   ├── orchestrator.mjs         # Role planner, cross-app router & zero-waste failover engine
│   ├── providers.mjs            # OpenAI / Anthropic / Gemini live adapters + bridge simulator
│   ├── security.mjs             # CSP/security headers, CORS, rate limiter & SSRF guard
│   └── store.mjs                # Local JSON store (or /tmp fallback on serverless) + key masking
├── src/
│   ├── components/
│   │   ├── CommandCenter.tsx    # Designated command input, Nexus suggestions & SSE logs
│   │   ├── DashboardView.tsx    # Radial quota gauges, handoff ledger & quick-start cards
│   │   ├── GuideModal.tsx       # 4-step interactive onboarding walkthrough
│   │   ├── IntegrationsVault.tsx# Masked API keys, MCP servers & website probing
│   │   ├── NexusLogo.tsx        # Brand emblem component
│   │   ├── OfficeStudio.tsx     # Animated multi-agent office studio & agent manager
│   │   └── WorkflowCanvas.tsx   # n8n-style draggable node & wire editor
│   ├── App.tsx
│   ├── api.ts
│   └── types.ts
├── tests/
│   └── app.test.mjs             # Automated security & functional test suite (node:test)
└── vercel.json                  # Vercel SPA + /api rewrite configuration
```

---

## Security Model

This repository contains **zero hardcoded secrets or API keys**. Runtime secrets entered in the UI are protected by:

- **AES-256-GCM Encryption at Rest & Secret Masking:** API keys entered at runtime are encrypted on disk (`enc:v1:...` via `AES-256-GCM` with `server/data/.master.key` or `NEXUS_MASTER_KEY`, excluded via `.gitignore`), decrypted only in-memory before provider calls, sent to Gemini via `x-goog-api-key` header (never URL query strings), and stripped by `sanitizeStateForClient()` so raw keys are never returned to clients.
- **SSRF & Command Injection Protection:** Website URLs and HTTP/SSE MCP endpoints pass `assertSafePublicHttpUrl()` (blocks `localhost`, `.local`/`.internal`, RFC1918, CGNAT `100.64.0.0/10`, cloud metadata `169.254.169.254`, embedded credentials, non-HTTP schemes, and DNS-resolved private IPs). `stdio` MCP commands block shell metacharacters.
- **HTTP & CORS Hardening:** Enforces strict `Content-Security-Policy` (`object-src 'none'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `COOP`/`CORP`, `Cache-Control: no-store` on `/api/*`, disables `X-Powered-By`, rejects untrusted origins (no wildcard `*.vercel.app`), applies bounded per-IP rate limiting, and returns sanitized JSON error responses without stack traces.
- **Input, Schema & Concurrency Safety:** Every `POST`/`PATCH`/`PUT` route enforces strict `pickFields()` allowlists, workflow node/edge schema checks, connector referential integrity, `25s` upstream provider timeouts, and serialized atomic store writes.

---

## Getting Started

### Prerequisites
- **Node.js** `22+` (tested on `v24.20.0`) and **npm** `10+`

### Local Development
```bash
git clone https://github.com/ranitshaw/Nexusbridge-ai.git
cd Nexusbridge-ai
npm install
npm run dev
```
- Frontend (Vite): `http://localhost:5173`
- Backend API & SSE Server: `http://localhost:3001`

### Production Build (Single-Port Local Server)
```bash
npm run build
npm start
```
Serves both the compiled React UI and `/api/*` endpoints on `http://localhost:3001`.

### Run Automated Security & Functional Tests
```bash
npm test
```

### Environment Variables (Optional)
See [`.env.example`](.env.example) for optional `PORT` and `ALLOWED_ORIGINS` settings.

---

## License

Released under the [MIT License](LICENSE).
