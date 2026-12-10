import type { AgentLogEntry, AgentName } from '../types.js';

export type BusEventType =
  | 'HAZARD_DETECTED'
  | 'ROUTE_INVALIDATED'
  | 'INVENTORY_MATCHED'
  | 'SHORTAGE_ESCALATED'
  | 'DETOUR_COMPUTED'
  | 'DISPATCH_ASSIGNED'
  | 'VEHICLE_BREAKDOWN'
  | 'HITL_APPROVAL_REQUIRED';

export interface BusEvent {
  type: BusEventType;
  from: AgentName;
  to: AgentName;
  summary: string;
  payload?: Record<string, unknown>;
}

type BusListener = (event: BusEvent) => void;

export class AgentEventBus {
  private logCounter = 0;
  private listeners = new Map<string, Set<BusListener>>();

  on(eventName: string, listener: BusListener): () => void {
    let set = this.listeners.get(eventName);
    if (!set) {
      set = new Set();
      this.listeners.set(eventName, set);
    }
    set.add(listener);
    return () => set?.delete(listener);
  }

  emitAgentEvent(event: BusEvent): void {
    this.listeners.get(event.type)?.forEach((fn) => fn(event));
    this.listeners.get('*')?.forEach((fn) => fn(event));
  }

  createLog(params: {
    agent: AgentName;
    targetAgent?: AgentName;
    level: AgentLogEntry['level'];
    toolCall?: string;
    message: string;
    relatedEntityId?: string;
  }): AgentLogEntry {
    this.logCounter += 1;
    return {
      id: `LOG-${Date.now().toString(36)}-${this.logCounter}`,
      timestamp: new Date().toISOString(),
      agent: params.agent,
      targetAgent: params.targetAgent,
      level: params.level,
      toolCall: params.toolCall,
      message: params.message,
      relatedEntityId: params.relatedEntityId,
    };
  }
}
