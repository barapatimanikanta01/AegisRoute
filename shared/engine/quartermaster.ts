import type {
  AgentLogEntry,
  DispatchOrder,
  DispatchPriority,
  HitlAlert,
  Shelter,
  SupplyInventory,
  SupplyType,
  Warehouse,
} from '../types.js';
import type { AgentEventBus } from './eventBus.js';
import { haversineKm } from './geo.js';

export interface AllocationPlan {
  shelter: Shelter;
  warehouse: Warehouse;
  priority: DispatchPriority;
  cargo: SupplyInventory;
  totalUnits: number;
}

export interface QuartermasterResult {
  plans: AllocationPlan[];
  logs: AgentLogEntry[];
  alerts: HitlAlert[];
}

const URGENCY_RANK: Record<Shelter['urgency'], number> = {
  CRITICAL: 0,
  HIGH: 1,
  MODERATE: 2,
  STABLE: 3,
};

const SUPPLY_KEYS: SupplyType[] = [
  'trauma_kits',
  'water',
  'rations',
  'fuel_generators',
];

export function sumInventory(inv: SupplyInventory): number {
  return SUPPLY_KEYS.reduce((acc, k) => acc + Math.max(0, inv[k]), 0);
}

export class QuartermasterAgent {
  constructor(private readonly bus: AgentEventBus) {}

  planAllocations(
    shelters: Shelter[],
    warehouses: Warehouse[],
    existingDispatches: DispatchOrder[],
    maxCapacityPerOrder = 850
  ): QuartermasterResult {
    const logs: AgentLogEntry[] = [];
    const alerts: HitlAlert[] = [];
    const plans: AllocationPlan[] = [];

    const inflightByShelter = new Map<string, SupplyInventory>();
    for (const d of existingDispatches) {
      if (
        d.status === 'ACTIVE' ||
        d.status === 'REROUTED' ||
        d.status === 'PENDING_APPROVAL' ||
        d.status === 'HALTED_HAZARD'
      ) {
        const cur = inflightByShelter.get(d.shelterId) ?? {
          water: 0,
          trauma_kits: 0,
          rations: 0,
          fuel_generators: 0,
        };
        for (const k of SUPPLY_KEYS) {
          cur[k] += d.cargo[k];
        }
        inflightByShelter.set(d.shelterId, cur);
      }
    }

    const prioritizedShelters = [...shelters].sort((a, b) => {
      const rankDiff = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
      if (rankDiff !== 0) return rankDiff;
      const aLife = a.demand.trauma_kits * 4 + a.demand.water;
      const bLife = b.demand.trauma_kits * 4 + b.demand.water;
      return bLife - aLife;
    });

    for (const shelter of prioritizedShelters) {
      const inflight = inflightByShelter.get(shelter.id) ?? {
        water: 0,
        trauma_kits: 0,
        rations: 0,
        fuel_generators: 0,
      };

      const netDemand: SupplyInventory = {
        trauma_kits: Math.max(0, shelter.demand.trauma_kits - inflight.trauma_kits),
        water: Math.max(0, shelter.demand.water - inflight.water),
        rations: Math.max(0, shelter.demand.rations - inflight.rations),
        fuel_generators: Math.max(
          0,
          shelter.demand.fuel_generators - inflight.fuel_generators
        ),
      };

      const totalNetDemand = sumInventory(netDemand);
      if (totalNetDemand < 25) continue;

      const sortedWarehouses = [...warehouses]
        .filter((w) => sumInventory(w.inventory) > 0)
        .sort(
          (a, b) =>
            haversineKm(a.location, shelter.location) -
            haversineKm(b.location, shelter.location)
        );

      let remainingBudget = maxCapacityPerOrder;
      let allocated = false;

      for (const wh of sortedWarehouses) {
        const cargo: SupplyInventory = {
          water: 0,
          trauma_kits: 0,
          rations: 0,
          fuel_generators: 0,
        };

        for (const key of SUPPLY_KEYS) {
          if (remainingBudget <= 0) break;
          const want = netDemand[key];
          const avail = wh.inventory[key];
          if (want > 0 && avail > 0) {
            const take = Math.min(want, avail, remainingBudget);
            cargo[key] = take;
            remainingBudget -= take;
          }
        }

        const totalUnits = sumInventory(cargo);
        if (totalUnits >= 20) {
          const priority: DispatchPriority =
            shelter.urgency === 'CRITICAL'
              ? 'LIFE_SAFETY'
              : shelter.urgency === 'HIGH'
              ? 'HIGH'
              : 'STANDARD';

          plans.push({
            shelter,
            warehouse: wh,
            priority,
            cargo,
            totalUnits,
          });

          logs.push(
            this.bus.createLog({
              agent: 'QUARTERMASTER',
              targetAgent: 'PATHFINDER',
              level: priority === 'LIFE_SAFETY' ? 'ACTION' : 'INFO',
              toolCall: `match_inventory(${wh.id} -> ${shelter.id})`,
              message: `Matched ${wh.name} stock for ${shelter.name} [${priority}]: ${cargo.trauma_kits} trauma kits, ${cargo.water} water, ${cargo.rations} rations, ${cargo.fuel_generators} generators.`,
              relatedEntityId: shelter.id,
            })
          );

          this.bus.emitAgentEvent({
            type: 'INVENTORY_MATCHED',
            from: 'QUARTERMASTER',
            to: 'PATHFINDER',
            summary: `Allocated ${totalUnits} units from ${wh.id} to ${shelter.id}`,
          });

          allocated = true;
          break;
        }
      }

      const regionalStock: SupplyInventory = {
        water: warehouses.reduce((s, w) => s + w.inventory.water, 0),
        trauma_kits: warehouses.reduce((s, w) => s + w.inventory.trauma_kits, 0),
        rations: warehouses.reduce((s, w) => s + w.inventory.rations, 0),
        fuel_generators: warehouses.reduce(
          (s, w) => s + w.inventory.fuel_generators,
          0
        ),
      };

      const traumaDeficit =
        netDemand.trauma_kits > regionalStock.trauma_kits;
      const waterDeficit = netDemand.water > regionalStock.water;

      if (!allocated || traumaDeficit || waterDeficit) {
        const deficitItems: string[] = [];
        if (traumaDeficit) {
          deficitItems.push(
            `Trauma Kits (need ${netDemand.trauma_kits}, regional stock ${regionalStock.trauma_kits})`
          );
        }
        if (waterDeficit) {
          deficitItems.push(
            `Potable Water (need ${netDemand.water}, regional stock ${regionalStock.water})`
          );
        }

        if (deficitItems.length > 0) {
          const alertId = `ALT-DEFICIT-${shelter.id}`;
          alerts.push({
            id: alertId,
            timestamp: new Date().toISOString(),
            severity: 'CRITICAL',
            title: `Regional Supply Deficit — ${shelter.name}`,
            description: `Demand exceeds regional warehouse reserves: ${deficitItems.join('; ')}.`,
            recommendedAction:
              'Approve emergency FEMA mutual-aid airlift & reserve stock release.',
            status: 'PENDING',
            relatedShelterId: shelter.id,
          });

          logs.push(
            this.bus.createLog({
              agent: 'QUARTERMASTER',
              targetAgent: 'ORCHESTRATOR',
              level: 'CRITICAL',
              toolCall: `audit_regional_reserve(${shelter.id})`,
              message: `ESCALATION: Regional stock exhausted for ${shelter.name} (${deficitItems.join(', ')}). Raising HITL mutual-aid alert.`,
              relatedEntityId: alertId,
            })
          );
        }
      }
    }

    return { plans, logs, alerts };
  }

  commitReservation(warehouse: Warehouse, cargo: SupplyInventory): void {
    for (const key of SUPPLY_KEYS) {
      warehouse.inventory[key] = Math.max(
        0,
        warehouse.inventory[key] - cargo[key]
      );
    }
  }

  releaseReservation(warehouse: Warehouse, cargo: SupplyInventory): void {
    for (const key of SUPPLY_KEYS) {
      warehouse.inventory[key] += cargo[key];
    }
  }
}
