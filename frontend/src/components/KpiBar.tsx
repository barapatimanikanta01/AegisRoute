'use client';

import React from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Code2,
  PackageCheck,
  Pause,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import type { KpiMetrics } from '@shared/types';

interface KpiBarProps {
  kpis: KpiMetrics;
  tick: number;
  running: boolean;
  connected: boolean;
  activeScenario: string;
  onToggleRun: () => void;
  onReconcile: () => void;
  onOpenJson: () => void;
}

export function KpiBar({
  kpis,
  tick,
  running,
  connected,
  activeScenario,
  onToggleRun,
  onReconcile,
  onOpenJson,
}: KpiBarProps) {
  return (
    <header className="border-b border-slate-800/90 bg-obsidian-900/95 backdrop-blur px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
      {/* Brand & System Status */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shadow-[0_0_16px_rgba(6,182,212,0.2)]">
          <ShieldAlert className="w-5 h-5 text-cyan-400" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold tracking-wider uppercase text-slate-100">
              AegisRoute
            </h1>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              CMD-CENTER v2.4
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                connected
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              <Radio className={`w-3 h-3 ${connected ? 'animate-pulse' : ''}`} />
              {connected ? (running ? 'BACKEND LIVE' : 'CONNECTED · PAUSED') : 'RECONNECTING...'}
            </span>
          </div>
          <p className="text-[11px] font-mono text-slate-400">
            SCENARIO: <span className="text-amber-300">{activeScenario}</span> · TICK #{tick}
          </p>
        </div>
      </div>

      {/* 5 Core KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 flex-1 max-w-4xl">
        <KpiCard
          icon={<AlertTriangle className="w-4 h-4 text-rose-400" />}
          label="Emergencies"
          value={String(kpis.activeEmergencies)}
          accent="border-rose-500/30 bg-rose-950/20"
          valueColor="text-rose-300"
        />
        <KpiCard
          icon={<Truck className="w-4 h-4 text-cyan-400" />}
          label="Fleet Active"
          value={`${kpis.dispatchedVehicles} / ${kpis.totalVehicles}`}
          accent="border-cyan-500/30 bg-cyan-950/20"
          valueColor="text-cyan-300"
        />
        <KpiCard
          icon={<Activity className="w-4 h-4 text-amber-400" />}
          label="Critical Need"
          value={`${kpis.unfulfilledCriticalDemand} u`}
          accent="border-amber-500/30 bg-amber-950/20"
          valueColor={
            kpis.unfulfilledCriticalDemand > 0 ? 'text-amber-300' : 'text-emerald-300'
          }
        />
        <KpiCard
          icon={<Clock className="w-4 h-4 text-indigo-400" />}
          label="Avg. ETA"
          value={kpis.avgDeliveryEtaMinutes > 0 ? `${kpis.avgDeliveryEtaMinutes} min` : 'IDLE'}
          accent="border-indigo-500/30 bg-indigo-950/20"
          valueColor="text-indigo-200"
        />
        <KpiCard
          icon={<PackageCheck className="w-4 h-4 text-emerald-400" />}
          label="Fulfillment"
          value={`${kpis.supplyFulfillmentPct}%`}
          accent="border-emerald-500/30 bg-emerald-950/20"
          valueColor="text-emerald-300"
          progressPct={kpis.supplyFulfillmentPct}
        />
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <button
          onClick={onToggleRun}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono font-medium border transition ${
            running
              ? 'bg-amber-500/15 text-amber-200 border-amber-500/40 hover:bg-amber-500/25'
              : 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40 hover:bg-emerald-500/25'
          }`}
          title={running ? 'Pause Simulation Loop' : 'Resume Simulation Loop'}
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {running ? 'PAUSE' : 'RESUME'}
        </button>

        <button
          onClick={onReconcile}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono font-medium bg-slate-800/80 text-slate-200 border border-slate-700 hover:border-cyan-500/50 hover:text-cyan-200 transition"
          title="Force Multi-Agent Reconciliation Cycle"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          SYNC
        </button>

        <button
          onClick={onOpenJson}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono font-medium bg-cyan-500/15 text-cyan-200 border border-cyan-500/40 hover:bg-cyan-500/25 transition"
          title="Inspect Live Orchestrator Structured JSON Output"
        >
          <Code2 className="w-3.5 h-3.5" />
          JSON
        </button>
      </div>
    </header>
  );
}

function KpiCard({
  icon,
  label,
  value,
  accent,
  valueColor,
  progressPct,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent: string;
  valueColor: string;
  progressPct?: number;
}) {
  return (
    <div className={`rounded-lg border px-2.5 py-1.5 flex flex-col justify-between ${accent}`}>
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 truncate">
          {label}
        </span>
        {icon}
      </div>
      <div className="flex items-baseline justify-between gap-2 mt-0.5">
        <span className={`text-base font-mono font-bold ${valueColor}`}>{value}</span>
      </div>
      {typeof progressPct === 'number' && (
        <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden mt-1">
          <div
            className="h-full bg-emerald-400 transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
        </div>
      )}
    </div>
  );
}
