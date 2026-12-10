'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import type { LatLng, ScenarioType, SimulationState } from '@shared/types';
import {
  API_BASE_URL,
  connectSimulationStream,
  fetchInitialState,
  reconcileNetwork,
  resolveDispatchAlert,
  toggleHitlGate,
  toggleSimulation,
  triggerScenario,
  type ConnectionStatus,
} from '@/lib/aegisClient';
import { AgentFeed } from '@/components/AgentFeed';
import { JsonInspectorModal } from '@/components/JsonInspectorModal';
import { KpiBar } from '@/components/KpiBar';
import { ScenarioDrawer } from '@/components/ScenarioDrawer';

const TacticalMap = dynamic(() => import('@/components/TacticalMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-obsidian-950 font-mono text-xs text-cyan-400">
      INITIALIZING TACTICAL GEOSPATIAL GRID...
    </div>
  ),
});

export default function CommandCenterPage() {
  const [simState, setSimState] = useState<SimulationState | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyScenario, setBusyScenario] = useState<string | null>(null);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [focusLocation, setFocusLocation] = useState<LatLng | null>(null);

  const loadSnapshot = useCallback(async () => {
    try {
      const initial = await fetchInitialState();
      setSimState(initial);
      setErrorMsg(null);
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Unable to reach backend';
      setErrorMsg(`Backend unreachable at ${API_BASE_URL} (${detail})`);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();

    const disconnect = connectSimulationStream({
      onState: (nextState) => {
        setSimState(nextState);
        setErrorMsg(null);
      },
      onStatusChange: (status) => {
        setConnectionStatus(status);
      },
      onError: (msg) => {
        setErrorMsg(msg);
      },
    });

    return () => {
      disconnect();
    };
  }, [loadSnapshot]);

  const runAction = async (fn: () => Promise<void>) => {
    try {
      setErrorMsg(null);
      await fn();
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Command failed';
      setErrorMsg(`Command error: ${detail}`);
    }
  };

  const handleTriggerScenario = async (type: ScenarioType) => {
    setBusyScenario(type);
    try {
      await runAction(async () => {
        const next = await triggerScenario(type);
        setSimState(next);
      });
    } finally {
      setBusyScenario(null);
    }
  };

  const handleToggleRun = () => {
    void runAction(async () => {
      const next = await toggleSimulation();
      setSimState(next);
    });
  };

  const handleReconcile = () => {
    void runAction(async () => {
      await reconcileNetwork();
      await loadSnapshot();
    });
  };

  const handleToggleHitl = (enabled: boolean) => {
    void runAction(async () => {
      const next = await toggleHitlGate(enabled);
      setSimState(next);
    });
  };

  const handleApproveAlert = (alertId: string) => {
    void runAction(async () => {
      const next = await resolveDispatchAlert(alertId, true);
      setSimState(next);
    });
  };

  const handleRejectAlert = (alertId: string) => {
    void runAction(async () => {
      const next = await resolveDispatchAlert(alertId, false);
      setSimState(next);
    });
  };

  if (!simState) {
    return (
      <div className="h-screen w-screen bg-obsidian-950 flex flex-col items-center justify-center gap-3 font-mono text-xs text-cyan-400 px-6 text-center">
        <div>CONNECTING TO AEGISROUTE COMMAND BACKEND ({API_BASE_URL})...</div>
        {errorMsg && (
          <div className="max-w-md rounded-md border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-rose-300 space-y-2">
            <div>{errorMsg}</div>
            <button
              onClick={() => void loadSnapshot()}
              className="px-2.5 py-1 rounded bg-rose-500/20 border border-rose-400/50 text-rose-100 hover:bg-rose-500/30 transition"
            >
              RETRY CONNECTION
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-obsidian-950 overflow-hidden">
      <KpiBar
        kpis={simState.kpis}
        tick={simState.tick}
        running={simState.running}
        connected={connectionStatus === 'connected'}
        activeScenario={simState.activeScenario}
        onToggleRun={handleToggleRun}
        onReconcile={handleReconcile}
        onOpenJson={() => setJsonOpen(true)}
      />

      {errorMsg && (
        <div className="bg-amber-950/60 border-b border-amber-500/40 px-4 py-1.5 flex items-center justify-between text-[11px] font-mono text-amber-200">
          <span>
            {errorMsg} — attempting automatic WebSocket reconnection...
          </span>
          <button
            onClick={() => void loadSnapshot()}
            className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 hover:bg-amber-500/30 transition"
          >
            SYNC NOW
          </button>
        </div>
      )}

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[310px_1fr_360px] min-h-0 overflow-hidden">
        <ScenarioDrawer
          hitlGateEnabled={simState.hitlGateEnabled}
          alerts={simState.alerts}
          dispatches={simState.dispatches}
          vehicles={simState.vehicles}
          busyScenario={busyScenario}
          onTriggerScenario={handleTriggerScenario}
          onToggleHitl={handleToggleHitl}
          onApproveAlert={handleApproveAlert}
          onRejectAlert={handleRejectAlert}
          onFocusLocation={(loc) => setFocusLocation({ ...loc })}
        />

        <section className="relative min-h-[380px] h-full overflow-hidden">
          <TacticalMap
            hazards={simState.hazards}
            warehouses={simState.warehouses}
            shelters={simState.shelters}
            vehicles={simState.vehicles}
            dispatches={simState.dispatches}
            roadNodes={simState.roadNodes}
            roadEdges={simState.roadEdges}
            focusLocation={focusLocation}
          />
        </section>

        <AgentFeed logs={simState.agentLogs} />
      </main>

      <JsonInspectorModal
        open={jsonOpen}
        output={simState.lastOrchestratorOutput}
        onClose={() => setJsonOpen(false)}
      />
    </div>
  );
}
