# NexusBridge AI

A unified multi-AI bridge, smart role orchestrator, n8n-style visual workflow canvas, and animated AI collaboration office connecting **ChatGPT**, **Claude**, **Gemini**, **Antigravity**, **MCP servers**, and **websites**.

## Key Features

- **Unified Bridge & Account Vault**: Connect ChatGPT, Claude, Gemini, and Antigravity in one workspace. Paste real API keys for live execution or run in zero-cost Bridge Simulation mode.
- **Cross-App Command Delegation & Nexus Personal AI Assistant**: Give commands to `@team`, any specific agent, or any AI app. Nexus decomposes tasks, suggests optimal connectors per role (e.g. Gemini for photo generation, ChatGPT for deep research, Claude/Antigravity for code & security), and lets you customize assignments.
- **Live Usage Limits & Zero-Waste Failover**: Track remaining credits/tokens per app. If a connector reaches 100% usage or hits a rate limit, Nexus captures the partial work and hands it off seamlessly to the best backup connector—or lets you start fresh.
- **n8n-Style Visual Bridge Diagram**: Drag nodes, wire/disconnect connections, toggle nodes online/offline, and test live data flow pulses.
- **Animated AI Office Studio**: Watch Product, Design, Engineering, Marketing, and Security agents collaborate in real time, and hire/add or remove agents anytime.
- **MCP Servers & Websites**: Register stdio/SSE/HTTP MCP servers and web portals with live HTTP reachability checks.

## Running Locally

```bash
npm install
npm run dev
```

- Frontend UI: `http://localhost:5173`
- Backend API & SSE Server: `http://localhost:3001`
- Production single-port mode: `npm run build && npm start` (serves both UI and API at `http://localhost:3001`)
