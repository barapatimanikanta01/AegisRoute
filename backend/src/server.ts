import http from 'node:http';
import cors from 'cors';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type { ScenarioType, SimulationState } from '../../shared/types.js';
import { AegisOrchestrator } from '../../shared/engine/orchestrator.js';

try {
  process.loadEnvFile();
} catch {
  // .env is optional; defaults below apply when absent
}

const PORT = Number(process.env.PORT ?? 4000);
const TICK_MS = Number(process.env.TICK_MS ?? 1500);
const RAW_CORS_ORIGIN =
  process.env.CORS_ORIGIN ?? 'http://localhost:3000,http://127.0.0.1:3000';
const ALLOWED_ORIGINS = RAW_CORS_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const app = express();
app.use(
  cors({
    origin: ALLOWED_ORIGINS.includes('*') ? true : ALLOWED_ORIGINS,
    credentials: true,
  })
);
app.use(express.json());

const orchestrator = new AegisOrchestrator();
const server = http.createServer(app);
const wss = new WebSocketServer({
  server,
  path: '/ws',
  verifyClient: ({ origin }, done) => {
    if (!origin || ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(origin)) {
      done(true);
      return;
    }
    done(false, 403, 'Origin not allowed');
  },
});

function broadcastState(state: SimulationState, eventName = 'STATE_UPDATE'): void {
  const payload = JSON.stringify({
    type: eventName,
    state,
  });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

wss.on('connection', (ws) => {
  ws.send(
    JSON.stringify({
      type: 'STATE_SNAPSHOT',
      state: orchestrator.getState(),
    })
  );

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as {
        type?: string;
        scenario?: ScenarioType;
        enabled?: boolean;
        alertId?: string;
      };
      if (msg.type === 'TRIGGER_SCENARIO' && msg.scenario) {
        const next = orchestrator.triggerScenario(msg.scenario);
        broadcastState(next, 'SCENARIO_APPLIED');
      } else if (msg.type === 'TOGGLE_RUNNING') {
        const cur = orchestrator.getState().running;
        const next = orchestrator.setRunning(!cur);
        broadcastState(next);
      } else if (msg.type === 'SET_HITL' && typeof msg.enabled === 'boolean') {
        const next = orchestrator.setHitlGate(msg.enabled);
        broadcastState(next);
      }
    } catch {
      // Ignore malformed client WS messages
    }
  });
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'aegis-route-backend',
    tick: orchestrator.getState().tick,
    connectedClients: wss.clients.size,
  });
});

app.get('/api/state', (_req, res) => {
  res.json(orchestrator.getState());
});

app.get('/api/orchestrate/latest', (_req, res) => {
  res.json(orchestrator.getState().lastOrchestratorOutput);
});

app.post('/api/orchestrate/reconcile', (_req, res) => {
  const output = orchestrator.reconcileNetwork('Manual Commander reconcile');
  broadcastState(orchestrator.getState(), 'ORCHESTRATION_CYCLE');
  res.json(output);
});

const ALLOWED_SCENARIOS: ScenarioType[] = [
  'FLASH_FLOOD_HWY9',
  'SURGE_MEDICAL_DEMAND',
  'TRUCK_BREAKDOWN',
  'SEISMIC_CAUSEWAY_CLOSURE',
  'RESET',
];

function handleScenarioTrigger(rawInput: string | undefined, res: express.Response): void {
  const rawType = (rawInput ?? '').toUpperCase() as ScenarioType;
  if (!ALLOWED_SCENARIOS.includes(rawType)) {
    res.status(400).json({ error: `Unknown scenario: ${rawInput ?? ''}` });
    return;
  }
  const state = orchestrator.triggerScenario(rawType);
  broadcastState(state, 'SCENARIO_APPLIED');
  res.json({
    ok: true,
    scenario: rawType,
    orchestratorOutput: state.lastOrchestratorOutput,
    state,
  });
}

app.post('/api/scenarios/trigger', (req, res) => {
  const body = req.body as { type?: string; scenario?: string } | undefined;
  handleScenarioTrigger(body?.type ?? body?.scenario, res);
});

app.post('/api/scenarios/:type', (req, res) => {
  handleScenarioTrigger(req.params.type, res);
});

app.post('/api/simulation/toggle', (_req, res) => {
  const running = !orchestrator.getState().running;
  const state = orchestrator.setRunning(running);
  broadcastState(state);
  res.json({ ok: true, running: state.running, state });
});

app.post('/api/hitl/toggle', (req, res) => {
  const enabled =
    typeof req.body?.enabled === 'boolean'
      ? req.body.enabled
      : !orchestrator.getState().hitlGateEnabled;
  const state = orchestrator.setHitlGate(enabled);
  broadcastState(state);
  res.json({ ok: true, hitlGateEnabled: state.hitlGateEnabled, state });
});

app.post('/api/dispatch/approve', (req, res) => {
  const body = req.body as
    | { alertId?: string; action?: 'APPROVE' | 'REJECT'; approved?: boolean }
    | undefined;
  const alertId = body?.alertId?.trim();
  if (!alertId) {
    res.status(400).json({ error: 'alertId is required' });
    return;
  }
  const reject = body?.action === 'REJECT' || body?.approved === false;
  const state = reject
    ? orchestrator.rejectAlert(alertId)
    : orchestrator.approveAlert(alertId);
  broadcastState(state, 'HITL_RESOLVED');
  res.json({ ok: true, state });
});

app.post('/api/hitl/approve/:alertId', (req, res) => {
  const state = orchestrator.approveAlert(req.params.alertId);
  broadcastState(state, 'HITL_RESOLVED');
  res.json({ ok: true, state });
});

app.post('/api/hitl/reject/:alertId', (req, res) => {
  const state = orchestrator.rejectAlert(req.params.alertId);
  broadcastState(state, 'HITL_RESOLVED');
  res.json({ ok: true, state });
});

app.post('/api/reset', (_req, res) => {
  const state = orchestrator.reset();
  broadcastState(state, 'SIMULATION_RESET');
  res.json({ ok: true, state });
});

const timer = setInterval(() => {
  const state = orchestrator.stepTick();
  if (state.running) {
    broadcastState(state, 'TELEMETRY_TICK');
  }
}, TICK_MS);

server.listen(PORT, () => {
  console.log(
    `[AegisRoute] Multi-Agent Command Backend listening on http://localhost:${PORT} (WS: /ws)`
  );
});

process.on('SIGINT', () => {
  clearInterval(timer);
  wss.close();
  server.close(() => process.exit(0));
});
