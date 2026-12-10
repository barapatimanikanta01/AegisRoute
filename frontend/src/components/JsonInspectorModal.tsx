'use client';

import React, { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { OrchestratorOutput } from '@shared/types';

interface JsonInspectorModalProps {
  open: boolean;
  output: OrchestratorOutput;
  onClose: () => void;
}

export function JsonInspectorModal({
  open,
  output,
  onClose,
}: JsonInspectorModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const formatted = JSON.stringify(output, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="fixed inset-0 z-[2000] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[85vh] bg-obsidian-900 border border-cyan-500/40 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-mono font-bold text-cyan-300 uppercase tracking-wider">
              AegisRoute Orchestrator Structured Output (Live JSON)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Contract: {'{ agent_logs, dispatches, alerts }'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 border border-slate-700"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? 'COPIED' : 'COPY JSON'}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <pre className="flex-1 overflow-auto p-4 text-xs font-mono text-emerald-200 bg-obsidian-950 leading-relaxed">
          {formatted}
        </pre>
      </div>
    </div>
  );
}
