'use client';

import React from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Flame,
  Navigation,
  RotateCcw,
  ShieldCheck,
  Siren,
  Truck,
  Waves,
  Wrench,
  XCircle,
} from 'lucide-react';
import type {
  DispatchOrder,
  HitlAlert,
  LatLng,
  ScenarioType,
  Vehicle,
} from '@shared/types';

interface ScenarioDrawerProps {
  hitlGateEnabled: boolean;
  alerts: HitlAlert[];
  dispatches: DispatchOrder[];
  vehicles: Vehicle[];
  busyScenario: string | null;
  onTriggerScenario: (type: ScenarioType) => void;
  onToggleHitl: (enabled: boolean) => void;
  onApproveAlert: (alertId: string) => void;
  onRejectAlert: (alertId: string) => void;
  onFocusLocation: (loc: LatLng) => void;
}

export function ScenarioDrawer({
  hitlGateEnabled,
  alerts,
  dispatches,
  vehicles,
  busyScenario,
  onTriggerScenario,
  onToggleHitl,
  onApproveAlert,
  onRejectAlert,
  onFocusLocation,
}: ScenarioDrawerProps) {
  const pendingAlerts = alerts.filter((a) => a.status === 'PENDING');
  const activeDispatches = dispatches.filter(
    (d) => d.status !== 'COMPLETED' && d.status !== 'CANCELLED'
  );

  return (
    <aside className="flex flex-col h-full bg-obsidian-900 border-r border-slate-800/90 overflow-hidden">
      {/* Disaster Simulator Controls */}
      <div className="p-3 border-b border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Siren className="w-4 h-4 text-rose-400" />
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-100">
              Disaster Simulator
            </h2>
          </div>
          <button
            onClick={() => onTriggerScenario('RESET')}
            disabled={busyScenario !== null}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            title="Reset Simulation Grid"
          >
            <RotateCcw className="w-3 h-3" />
            RESET
          </button>
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          <ScenarioButton
            icon={<Waves className="w-3.5 h-3.5 text-rose-300" />}
            label="Trigger Flash Flood on Highway 9"
            sub="Spawns Sector 4 polygon & forces live detour"
            tone="rose"
            disabled={busyScenario !== null}
            onClick={() => onTriggerScenario('FLASH_FLOOD_HWY9')}
          />
          <ScenarioButton
            icon={<Flame className="w-3.5 h-3.5 text-amber-300" />}
            label="Surge Shelter Medical Demand"
            sub="Spikes Trauma Kits + Water & triggers preemption"
            tone="amber"
            disabled={busyScenario !== null}
            onClick={() => onTriggerScenario('SURGE_MEDICAL_DEMAND')}
          />
          <ScenarioButton
            icon={<Wrench className="w-3.5 h-3.5 text-orange-300" />}
            label="Simulate Truck Breakdown"
            sub="Disables en-route convoy & tasks backup unit"
            tone="orange"
            disabled={busyScenario !== null}
            onClick={() => onTriggerScenario('TRUCK_BREAKDOWN')}
          />
          <ScenarioButton
            icon={<AlertOctagon className="w-3.5 h-3.5 text-cyan-300" />}
            label="Seismic Causeway Closure"
            sub="Blocks Bayfarm Bridge & reroutes via Posey Tube"
            tone="cyan"
            disabled={busyScenario !== null}
            onClick={() => onTriggerScenario('SEISMIC_CAUSEWAY_CLOSURE')}
          />
        </div>
      </div>

      {/* Human-in-the-Loop Governance */}
      <div className="p-3 border-b border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-100">
              HITL Approval Gate
            </span>
          </div>
          <button
            onClick={() => onToggleHitl(!hitlGateEnabled)}
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border transition ${
              hitlGateEnabled
                ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            {hitlGateEnabled ? 'MANUAL GATE ON' : 'AUTONOMOUS'}
          </button>
        </div>
        <p className="text-[10px] text-slate-400 leading-snug">
          When enabled, LIFE_SAFETY dispatches pause for Commander sign-off before departure.
        </p>

        {pendingAlerts.length > 0 && (
          <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
            {pendingAlerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-md border border-amber-500/40 bg-amber-950/20 p-2 space-y-1.5"
              >
                <div className="text-[11px] font-mono font-bold text-amber-300">
                  {alert.title}
                </div>
                <p className="text-[10px] text-slate-300 leading-snug">
                  {alert.description}
                </p>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    onClick={() => onApproveAlert(alert.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 text-[10px] font-mono font-bold"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    APPROVE
                  </button>
                  <button
                    onClick={() => onRejectAlert(alert.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 text-[10px] font-mono font-bold"
                  >
                    <XCircle className="w-3 h-3" />
                    OVERRIDE
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Fleet & Dispatches */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-100">
              Active Fleet & Convoys
            </h3>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            {activeDispatches.length} active
          </span>
        </div>

        <div className="space-y-2">
          {activeDispatches.map((d) => {
            const veh = vehicles.find((v) => v.id === d.vehicleId);
            const badgeColor =
              d.status === 'REROUTED'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : d.status === 'FAILED_BREAKDOWN' || d.status === 'HALTED_HAZARD'
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                : d.status === 'PENDING_APPROVAL'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

            return (
              <button
                key={d.id}
                onClick={() => veh && onFocusLocation(veh.location)}
                className="w-full text-left rounded-lg border border-slate-800 bg-obsidian-950/70 hover:border-cyan-500/40 p-2.5 transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-slate-100 flex items-center gap-1.5">
                    <Navigation className="w-3 h-3 text-cyan-400" />
                    {d.vehicleCallsign} · {d.id}
                  </span>
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${badgeColor}`}
                  >
                    {d.status}
                  </span>
                </div>

                <div className="text-[11px] text-slate-300 truncate">
                  {d.warehouseName} → <span className="text-slate-100 font-medium">{d.shelterName}</span>
                </div>

                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>
                    {d.priority} · {d.totalUnits}u
                  </span>
                  <span>
                    {Math.round(d.progressPct)}% · ETA {d.etaMinutes}m
                  </span>
                </div>

                <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      d.status === 'FAILED_BREAKDOWN'
                        ? 'bg-rose-500'
                        : d.status === 'REROUTED'
                        ? 'bg-cyan-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.min(100, d.progressPct)}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

function ScenarioButton({
  icon,
  label,
  sub,
  tone,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  sub: string;
  tone: 'rose' | 'amber' | 'orange' | 'cyan';
  disabled: boolean;
  onClick: () => void;
}) {
  const styles = {
    rose: 'border-rose-500/35 bg-rose-950/20 hover:bg-rose-950/40 hover:border-rose-400/60',
    amber: 'border-amber-500/35 bg-amber-950/20 hover:bg-amber-950/40 hover:border-amber-400/60',
    orange: 'border-orange-500/35 bg-orange-950/20 hover:bg-orange-950/40 hover:border-orange-400/60',
    cyan: 'border-cyan-500/35 bg-cyan-950/20 hover:bg-cyan-950/40 hover:border-cyan-400/60',
  }[tone];

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full text-left rounded-lg border px-2.5 py-2 transition disabled:opacity-50 ${styles}`}
    >
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-[11px] font-semibold text-slate-100">{label}</span>
      </div>
      <div className="text-[10px] text-slate-400 mt-0.5 pl-5">{sub}</div>
    </button>
  );
}
