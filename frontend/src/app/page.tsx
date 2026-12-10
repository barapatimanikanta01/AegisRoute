'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AegisOrchestrator } from '@shared/engine/orchestrator';
import type { LatLng, ScenarioType, SimulationState } from '@shared/types';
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

function cloneState(state: SimulationState): SimulationState {
  return structuredClone(state);
}

export default function CommandCenterPage() {
  const orchestratorRef = useRef<AegisOrchestrator | null>(null);
  const [simState, setSimState] = useState<SimulationState | null>(null);
  const [busyScenario, setBusyScenario] = useState<string | null>(null);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [focusLocation, setFocusLocation] = useState<LatLng | null>(null);

  const syncFromEngine = useCallback(() => {
    if (!orchestratorRef.current) return;
    setSimState(cloneState(orchestratorRef.current.getState()));
  }, []);

  useEffect(() => {
    const orch = new AegisOrchestrator();
    orchestratorRef.current = orch;
    setSimState(cloneState(orch.getState()));

    const timer = setInterval(() => {
      if (orch.getState().running) {
        orch.stepTick();
        setSimState(cloneState(orch.getState()));
      }
    }, 1500);

    return () => clearInterval(timer);
  }, []);

  const handleTriggerScenario = (type: ScenarioType) => {
    const orch = orchestratorRef.current;
    if (!orch) return;
    setBusyScenario(type);
    try {
      orch.triggerScenario(type);
      syncFromEngine();
    } finally {
      setBusyScenario(null);
    }
  };

  const handleToggleRun = () => {
    const orch = orchestratorRef.current;
    if (!orch) return;
    orch.setRunning(!orch.getState().running);
    syncFromEngine();
  };

  const handleReconcile = () => {
    const orch = orchestratorRef.current;
    if (!orch) return;
    orch.reconcileNetwork('Manual Commander reconcile');
    syncFromEngine();
  };

  const handleToggleHitl = (enabled: boolean) => {
    const orch = orchestratorRef.current;
    if (!orch) return;
    orch.setHitlGate(enabled);
    syncFromEngine();
  };

  const handleApproveAlert = (alertId: string) => {
    const orch = orchestratorRef.current;
    if (!orch) return;
    orch.approveAlert(alertId);
    syncFromEngine();
  };

  const handleRejectAlert = (alertId: string) => {
    const orch = orchestratorRef.current;
    if (!orch) return;
    orch.rejectAlert(alertId);
    syncFromEngine();
  };

  if (!simState) {
    return (
      <div className="h-screen w-screen bg-obsidian-950 flex flex-col items-center justify-center font-mono text-xs text-cyan-400">
        BOOTING AEGISROUTE MULTI-AGENT COMMAND CORE...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-obsidian-950 overflow-hidden">
      <KpiBar
        kpis={simState.kpis}
        tick={simState.tick}
        running={simState.running}
        connected={simState.running}
        activeScenario={simState.activeScenario}
        onToggleRun={handleToggleRun}
        onReconcile={handleReconcile}
        onOpenJson={() => setJsonOpen(true)}
      />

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
