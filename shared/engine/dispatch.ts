import type {
  AgentLogEntry,
  DispatchOrder,
  DispatchRoute,
  HitlAlert,
  Shelter,
  Vehicle,
  Warehouse,
} from '../types.js';
import type { AgentEventBus } from './eventBus.js';
import { interpolateAlongRoute } from './geo.js';
import type { AllocationPlan } from './quartermaster.js';

export class DispatchAgent {
  private dispatchSeq = 100;

  constructor(private readonly bus: AgentEventBus) {}

  selectAvailableVehicle(
    vehicles: Vehicle[],
    requiredUnits: number,
    preferredWarehouseId: string,
    preferMedevac: boolean
  ): Vehicle | null {
    const candidates = vehicles.filter(
      (v) =>
        (v.status === 'IDLE' || v.status === 'DELIVERED') &&
        v.capacityUnits >= requiredUnits
    );
    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      const aHome = a.homeWarehouseId === preferredWarehouseId ? 0 : 1;
      const bHome = b.homeWarehouseId === preferredWarehouseId ? 0 : 1;
      if (aHome !== bHome) return aHome - bHome;

      if (preferMedevac) {
        const aMed = a.type === 'MEDEVAC_VAN' ? 0 : 1;
        const bMed = b.type === 'MEDEVAC_VAN' ? 0 : 1;
        if (aMed !== bMed) return aMed - bMed;
      }

      return a.capacityUnits - b.capacityUnits;
    });

    return candidates[0];
  }

  createDispatch(params: {
    plan: AllocationPlan;
    vehicle: Vehicle;
    route: DispatchRoute;
    hitlGateEnabled: boolean;
  }): { dispatch: DispatchOrder; log: AgentLogEntry; alert?: HitlAlert } {
    const { plan, vehicle, route, hitlGateEnabled } = params;
    this.dispatchSeq += 1;
    const id = `DSP-${this.dispatchSeq}`;
    const now = new Date().toISOString();

    const requiresHitl =
      hitlGateEnabled && plan.priority === 'LIFE_SAFETY';

    vehicle.status = requiresHitl ? 'AWAITING_HITL' : 'EN_ROUTE';
    vehicle.assignedDispatchId = id;
    vehicle.location = { ...route.waypoints[0] };
    vehicle.speedKmh = requiresHitl ? 0 : 64;
    vehicle.telemetryNote = requiresHitl
      ? `Staged for HITL Commander sign-off (${plan.shelter.name})`
      : `Dispatched to ${plan.shelter.name} via ${route.id}`;

    const dispatch: DispatchOrder = {
      id,
      vehicleId: vehicle.id,
      vehicleCallsign: vehicle.callsign,
      warehouseId: plan.warehouse.id,
      warehouseName: plan.warehouse.name,
      shelterId: plan.shelter.id,
      shelterName: plan.shelter.name,
      priority: plan.priority,
      cargo: { ...plan.cargo },
      totalUnits: plan.totalUnits,
      status: requiresHitl ? 'PENDING_APPROVAL' : 'ACTIVE',
      route,
      progressPct: 0,
      etaMinutes: route.etaMinutes,
      requiresHitl,
      hitlApproved: !requiresHitl,
      createdAt: now,
      updatedAt: now,
      auditTrail: [
        `${now} | Assigned ${vehicle.callsign} (${plan.totalUnits} units) -> ${plan.shelter.name} [${plan.priority}] via ${route.id}`,
      ],
    };

    const log = this.bus.createLog({
      agent: 'DISPATCH',
      targetAgent: 'ORCHESTRATOR',
      level: requiresHitl ? 'WARN' : 'ACTION',
      toolCall: `assign_fleet_unit(${vehicle.callsign}, ${id})`,
      message: requiresHitl
        ? `Assigned ${vehicle.callsign} to ${id} (${plan.shelter.name}); holding at depot awaiting Human-in-the-Loop authorization.`
        : `Dispatched ${vehicle.callsign} on ${id} carrying ${plan.totalUnits} units (${plan.priority}) to ${plan.shelter.name}, ETA ${route.etaMinutes}m.`,
      relatedEntityId: id,
    });

    let alert: HitlAlert | undefined;
    if (requiresHitl) {
      alert = {
        id: `ALT-HITL-${id}`,
        timestamp: now,
        severity: 'WARNING',
        title: `HITL Authorization Required — ${id}`,
        description: `High-priority LIFE_SAFETY dispatch (${vehicle.callsign}) carrying ${plan.cargo.trauma_kits} trauma kits & ${plan.cargo.water} water to ${plan.shelter.name}.`,
        recommendedAction: `Approve ${id} to release ${vehicle.callsign} along safe corridor ${route.id}.`,
        status: 'PENDING',
        relatedDispatchId: id,
        relatedShelterId: plan.shelter.id,
      };
    }

    this.bus.emitAgentEvent({
      type: 'DISPATCH_ASSIGNED',
      from: 'DISPATCH',
      to: 'ORCHESTRATOR',
      summary: `Dispatch ${id} assigned to ${vehicle.callsign}`,
    });

    return { dispatch, log, alert };
  }

  advanceTelemetry(
    dispatches: DispatchOrder[],
    vehicles: Vehicle[],
    shelters: Shelter[],
    warehouses: Warehouse[],
    speedMultiplier: number
  ): AgentLogEntry[] {
    const logs: AgentLogEntry[] = [];
    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
    const shelterMap = new Map(shelters.map((s) => [s.id, s]));

    for (const dispatch of dispatches) {
      if (dispatch.status !== 'ACTIVE' && dispatch.status !== 'REROUTED') {
        continue;
      }

      const vehicle = vehicleMap.get(dispatch.vehicleId);
      const shelter = shelterMap.get(dispatch.shelterId);
      if (!vehicle || !shelter) continue;

      const stepPct =
        Math.min(
          18,
          Math.max(3.5, (100 / Math.max(dispatch.route.etaMinutes, 4)) * 0.85)
        ) * speedMultiplier;

      dispatch.progressPct = Math.min(100, dispatch.progressPct + stepPct);
      dispatch.etaMinutes = Math.max(
        0,
        Math.round(
          dispatch.route.etaMinutes * ((100 - dispatch.progressPct) / 100)
        )
      );
      dispatch.updatedAt = new Date().toISOString();

      const interp = interpolateAlongRoute(
        dispatch.route.waypoints,
        dispatch.progressPct
      );
      vehicle.location = interp.location;
      vehicle.headingDeg = interp.headingDeg;
      vehicle.speedKmh = dispatch.progressPct >= 100 ? 0 : 62;
      vehicle.fuelPct = Math.max(15, Number((vehicle.fuelPct - 0.15).toFixed(1)));
      vehicle.status = 'EN_ROUTE';
      vehicle.telemetryNote = `En route to ${shelter.name} (${Math.round(
        dispatch.progressPct
      )}% complete, ETA ${dispatch.etaMinutes}m)`;

      if (dispatch.progressPct >= 100) {
        dispatch.status = 'COMPLETED';
        vehicle.status = 'IDLE';
        vehicle.assignedDispatchId = null;
        vehicle.speedKmh = 0;

        const wh = warehouses.find((w) => w.id === vehicle.homeWarehouseId);
        vehicle.telemetryNote = `Delivered ${dispatch.totalUnits} units to ${shelter.name}; ready for retasking`;

        shelter.inventory.water += dispatch.cargo.water;
        shelter.inventory.trauma_kits += dispatch.cargo.trauma_kits;
        shelter.inventory.rations += dispatch.cargo.rations;
        shelter.inventory.fuel_generators += dispatch.cargo.fuel_generators;

        shelter.demand.water = Math.max(0, shelter.demand.water - dispatch.cargo.water);
        shelter.demand.trauma_kits = Math.max(
          0,
          shelter.demand.trauma_kits - dispatch.cargo.trauma_kits
        );
        shelter.demand.rations = Math.max(
          0,
          shelter.demand.rations - dispatch.cargo.rations
        );
        shelter.demand.fuel_generators = Math.max(
          0,
          shelter.demand.fuel_generators - dispatch.cargo.fuel_generators
        );

        const remainingCritical =
          shelter.demand.water + shelter.demand.trauma_kits;
        if (remainingCritical === 0) {
          shelter.urgency = 'STABLE';
        } else if (remainingCritical < 150) {
          shelter.urgency = 'MODERATE';
        } else if (remainingCritical < 350) {
          shelter.urgency = 'HIGH';
        }

        const now = new Date().toISOString();
        dispatch.auditTrail.push(
          `${now} | Delivery confirmed at ${shelter.name}; shelter urgency updated to ${shelter.urgency}`
        );

        if (wh) {
          vehicle.homeWarehouseId = wh.id;
        }

        logs.push(
          this.bus.createLog({
            agent: 'DISPATCH',
            targetAgent: 'QUARTERMASTER',
            level: 'INFO',
            toolCall: `confirm_delivery(${dispatch.id})`,
            message: `${vehicle.callsign} completed ${dispatch.id} at ${shelter.name}. Delivered ${dispatch.totalUnits} units; shelter status -> ${shelter.urgency}.`,
            relatedEntityId: dispatch.id,
          })
        );
      }
    }

    return logs;
  }
}
