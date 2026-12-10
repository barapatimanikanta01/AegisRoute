'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Cpu, Terminal } from 'lucide-react';
import type { AgentLogEntry, AgentName } from '@shared/types';

interface AgentFeedProps {
  logs: AgentLogEntry[];
}

const AGENT_BADGE: Record<AgentName, string> = {
  SENTINEL: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  QUARTERMASTER: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  PATHFINDER: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  DISPATCH: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
  ORCHESTRATOR: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
};

const LEVEL_BORDER: Record<AgentLogEntry['level'], string> = {
  CRITICAL: 'border-l-rose-500 bg-rose-950/15',
  WARN: 'border-l-amber-400 bg-amber-950/10',
  HANDOFF: 'border-l-emerald-400 bg-emerald-950/10',
  ACTION: 'border-l-cyan-400 bg-cyan-950/10',
  INFO: 'border-l-slate-600 bg-slate-900/40',
};

const FILTERS: ('ALL' | AgentName)[] = [
  'ALL',
  'SENTINEL',
  'QUARTERMASTER',
  'PATHFINDER',
  'DISPATCH',
];

export function AgentFeed({ logs }: AgentFeedProps) {
  const [filter, setFilter] = useState<'ALL' | AgentName>('ALL');
  const feedRef = useRef<HTMLDivElement | null>(null);
  const newestLogId = logs[0]?.id ?? '';

  const visibleLogs = useMemo(() => {
    if (filter === 'ALL') return logs;
    return logs.filter((l) => l.agent === filter || l.targetAgent === filter);
  }, [logs, filter]);

  useEffect(() => {
    const el = feedRef.current;
    if (!el || !newestLogId) return;
    if (el.scrollTop < 60) {
      el.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [newestLogId, filter]);

  return (
    <aside className="flex flex-col h-full bg-obsidian-900 border-l border-slate-800/90 overflow-hidden">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-cyan-400" />
          <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-100">
            Agent Collaboration Feed
          </h2>
        </div>
        <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
          <Cpu className="w-3 h-3" />4 AGENTS ONLINE
        </span>
      </div>

      {/* Filter Pills */}
      <div className="px-2.5 py-2 border-b border-slate-800/80 flex items-center gap-1 overflow-x-auto">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono border shrink-0 transition ${
              filter === f
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Terminal Stream */}
      <div ref={feedRef} className="flex-1 overflow-y-auto p-2.5 space-y-2 font-mono text-[11px]">
        {visibleLogs.length === 0 && (
          <div className="text-slate-500 text-center py-8">
            Awaiting multi-agent telemetry events...
          </div>
        )}
        {visibleLogs.map((entry) => {
          const timeStr = new Date(entry.timestamp).toLocaleTimeString('en-US', {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          return (
            <div
              key={entry.id}
              className={`rounded-md border border-slate-800/80 border-l-2 p-2 transition ${
                LEVEL_BORDER[entry.level]
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1">
                <div className="flex items-center gap-1 flex-wrap">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                      AGENT_BADGE[entry.agent]
                    }`}
                  >
                    [{entry.agent}]
                  </span>
                  {entry.targetAgent && (
                    <>
                      <ArrowRight className="w-3 h-3 text-slate-500" />
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                          AGENT_BADGE[entry.targetAgent]
                        }`}
                      >
                        [{entry.targetAgent}]
                      </span>
                    </>
                  )}
                </div>
                <span className="text-[9px] text-slate-500 shrink-0">{timeStr}</span>
              </div>

              {entry.toolCall && (
                <div className="text-[10px] text-cyan-300/90 bg-obsidian-950/70 px-1.5 py-0.5 rounded border border-slate-800/80 mb-1 truncate">
                  $ {entry.toolCall}
                </div>
              )}

              <p className="text-slate-200 leading-relaxed break-words">
                {entry.message}
              </p>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
