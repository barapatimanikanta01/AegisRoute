import type {
  OrchestratorOutput,
  ScenarioType,
  SimulationState,
} from '@shared/types';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'
).replace(/\/+$/, '');

export const WS_BASE_URL = (
  process.env.NEXT_PUBLIC_WS_URL ??
  `${API_BASE_URL.replace(/^http/i, 'ws')}/ws`
);

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface WsServerMessage {
  type?: string;
  state?: SimulationState;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody?.error) detail = errBody.error;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export async function fetchInitialState(): Promise<SimulationState> {
  return requestJson<SimulationState>('/api/state');
}

export async function triggerScenario(type: ScenarioType): Promise<SimulationState> {
  const res = await requestJson<{ ok: boolean; state: SimulationState }>(
    '/api/scenarios/trigger',
    {
      method: 'POST',
      body: JSON.stringify({ type }),
    }
  );
  return res.state;
}

export async function toggleSimulation(): Promise<SimulationState> {
  const res = await requestJson<{ ok: boolean; state: SimulationState }>(
    '/api/simulation/toggle',
    { method: 'POST' }
  );
  return res.state;
}

export async function reconcileNetwork(): Promise<OrchestratorOutput> {
  return requestJson<OrchestratorOutput>('/api/orchestrate/reconcile', {
    method: 'POST',
  });
}

export async function toggleHitlGate(enabled: boolean): Promise<SimulationState> {
  const res = await requestJson<{ ok: boolean; state: SimulationState }>(
    '/api/hitl/toggle',
    {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }
  );
  return res.state;
}

export async function resolveDispatchAlert(
  alertId: string,
  approved: boolean
): Promise<SimulationState> {
  const res = await requestJson<{ ok: boolean; state: SimulationState }>(
    '/api/dispatch/approve',
    {
      method: 'POST',
      body: JSON.stringify({
        alertId,
        approved,
        action: approved ? 'APPROVE' : 'REJECT',
      }),
    }
  );
  return res.state;
}

export interface StreamHandlers {
  onState: (state: SimulationState, eventType: string) => void;
  onStatusChange: (status: ConnectionStatus) => void;
  onError?: (message: string) => void;
}

export function connectSimulationStream(handlers: StreamHandlers): () => void {
  let ws: WebSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let closedByCaller = false;
  let attempt = 0;

  const connect = () => {
    if (closedByCaller) return;
    handlers.onStatusChange(attempt === 0 ? 'connecting' : 'reconnecting');

    try {
      ws = new WebSocket(WS_BASE_URL);
    } catch (err) {
      handlers.onError?.(
        err instanceof Error ? err.message : 'Failed to open WebSocket connection'
      );
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      attempt = 0;
      handlers.onStatusChange('connected');
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as WsServerMessage;
        if (msg.state) {
          handlers.onState(msg.state, msg.type ?? 'STATE_UPDATE');
        }
      } catch {
        // Ignore malformed WS payloads
      }
    };

    ws.onerror = () => {
      handlers.onError?.(`WebSocket connection interrupted (${WS_BASE_URL})`);
    };

    ws.onclose = () => {
      ws = null;
      if (closedByCaller) {
        handlers.onStatusChange('disconnected');
        return;
      }
      scheduleReconnect();
    };
  };

  const scheduleReconnect = () => {
    if (closedByCaller) return;
    handlers.onStatusChange('reconnecting');
    const delayMs = Math.min(8000, 1000 * 2 ** Math.min(attempt, 3));
    attempt += 1;
    retryTimer = setTimeout(connect, delayMs);
  };

  connect();

  return () => {
    closedByCaller = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (ws) {
      ws.close();
      ws = null;
    }
  };
}
