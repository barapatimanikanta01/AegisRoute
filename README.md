# AegisRoute — Autonomous Emergency Response & Supply Chain Coordination Platform

AegisRoute is an **AI-Powered Emergency Response & Supply Chain Coordination Platform** featuring an autonomous 4-agent system (`SENTINEL`, `QUARTERMASTER`, `PATHFINDER`, `DISPATCH`) and a dark-mode tactical Command Center UI.

**Zero API Requirements:** The isomorphic multi-agent engine (`shared/engine/`) runs directly inside the Next.js Command Center in the browser with no external API keys, no LLM tokens, and no separate backend server required.

## Running Standalone Command Center (Zero APIs)

```bash
npm run dev:frontend
# Opens at http://localhost:3000
```

## Optional Multi-Agent WebSocket Server

```bash
npm run dev:backend
```

## Verification Tests & Builds

```bash
npm run test:backend
npm run build:backend
npm run build:frontend
```
