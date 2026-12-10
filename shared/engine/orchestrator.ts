import type {
  AgentLogEntry,
  KpiMetrics,
  OrchestratorOutput,
  ScenarioType,
  SimulationState,
} from '../types.js';
import { DispatchAgent } from './dispatch.js';
import { AgentEventBus } from './eventBus.js';
import { findNearestSafeNode } from './geo.js';
import { PathfinderAgent } from './pathfinder.js';
import { QuartermasterAgent, sumInventory } from './quartermaster.js';
import {
  createHighway9FloodHazard,
  createSeedHazards,
  createSeedRoadEdges,
  createSeedShelters,
  createSeedVehicles,
  createSeedWarehouses,
  createSeismicCausewayHazard,
  SEED_NODES,
} from './seed.js';
import { SentinelAgent } from './sentinel.js';

export class AegisOrchestrator {
  private readonly bus = new AgentEventBus();
  private readonly sentinel = new SentinelAgent(this.bus);
  private readonly quartermaster = new QuartermasterAgent(this.bus);
  private readonly pathfinder = new PathfinderAgent(this.bus);
  private readonly dispatch = new DispatchAgent(this.bus);

  private state!: SimulationState;

  constructor() {
    this.reset();
  }

  getState(): SimulationState {
    return this.state;
  }

  reset(): SimulationState {
    const now = new Date().toISOString();
    this.state = {
      tick: 0,
      running: true,
      speedMultiplier: 1,
      hitlGateEnabled: false,
      lastUpdated: now,
      activeScenario: 'BASELINE_GRID_MONITORING',
      kpis: {
        activeEmergencies: 0,
        dispatchedVehicles: 0,
        totalVehicles: 6,
        unfulfilledCriticalDemand: 0,
        avgDeliveryEtaMinutes: 0,
        supplyFulfillmentPct: 0,
      },
      hazards: createSeedHazards(now),
      warehouses: createSeedWarehouses(),
      shelters: createSeedShelters(),
      vehicles: createSeedVehicles(),
      dispatches: [],
      alerts: [],
      agentLogs: [],
      roadNodes: SEED_NODES,
      roadEdges: createSeedRoadEdges(),
      lastOrchestratorOutput: {
        agent_logs: [],
        dispatches: [],
        alerts: [],
      },
    };

    const initLog = this.bus.createLog({
      agent: 'ORCHESTRATOR',
      level: 'INFO',
      toolCall: 'init_aegis_grid()',
      message:
        'AegisRoute Central Orchestrator online. 4 autonomous agents (SENTINEL, QUARTERMASTER, PATHFINDER, DISPATCH) synchronized via local event bus.',
    });
    this.appendLogs([initLog]);

    this.reconcileNetwork('Initial baseline emergency grid reconciliation');
    return this.state;
  }

  setRunning(running: boolean): SimulationState {
    this.state.running = running;
    this.state.lastUpdated = new Date().toISOString();
    this.appendLogs([
      this.bus.createLog({
        agent: 'ORCHESTRATOR',
        level: 'INFO',
        message: running
          ? 'Simulation telemetry loop RESUMED by Commander.'
          : 'Simulation telemetry loop PAUSED by Commander.',
      }),
    ]);
    return this.state;
  }

  setHitlGate(enabled: boolean): SimulationState {
    this.state.hitlGateEnabled = enabled;
    this.state.lastUpdated = new Date().toISOString();
    this.appendLogs([
      this.bus.createLog({
        agent: 'ORCHESTRATOR',
        level: 'WARN',
        toolCall: `set_hitl_gate(${enabled})`,
        message: enabled
          ? 'Human-in-the-Loop (HITL) Authorization Gate ENABLED: LIFE_SAFETY dispatches now require Commander sign-off.'
          : 'Human-in-the-Loop (HITL) Authorization Gate DISABLED: Autonomous dispatch execution active.',
      }),
    ]);
    return this.state;
  }

  approveAlert(alertId: string): SimulationState {
    const alert = this.state.alerts.find((a) => a.id === alertId);
    if (!alert) return this.state;

    alert.status = 'APPROVED';
    const logs: AgentLogEntry[] = [];

    if (alert.relatedDispatchId) {
      const d = this.state.dispatches.find(
        (x) => x.id === alert.relatedDispatchId
      );
      if (d && d.status === 'PENDING_APPROVAL') {
        d.hitlApproved = true;
        d.status = 'ACTIVE';
        d.updatedAt = new Date().toISOString();
        d.auditTrail.push(`${d.updatedAt} | HITL Commander APPROVED ${d.id}`);

        const v = this.state.vehicles.find((x) => x.id === d.vehicleId);
        if (v) {
          v.status = 'EN_ROUTE';
          v.speedKmh = 64;
          v.telemetryNote = `HITL Approved — En route to ${d.shelterName}`;
        }

        logs.push(
          this.bus.createLog({
            agent: 'ORCHESTRATOR',
            targetAgent: 'DISPATCH',
            level: 'ACTION',
            toolCall: `hitl_approve(${d.id})`,
            message: `Commander APPROVED ${d.id} (${d.vehicleCallsign}). Convoy departing for ${d.shelterName}.`,
            relatedEntityId: d.id,
          })
        );
      }
    } else if (alert.relatedShelterId) {
      const port = this.state.warehouses.find((w) => w.id === 'WH-OAK-PORT');
      if (port) {
        port.inventory.trauma_kits += 450;
        port.inventory.water += 1200;
      }
      logs.push(
        this.bus.createLog({
          agent: 'ORCHESTRATOR',
          targetAgent: 'QUARTERMASTER',
          level: 'ACTION',
          toolCall: `release_mutual_aid_reserves(${alert.id})`,
          message: `Commander APPROVED emergency FEMA mutual-aid reserve release (+450 trauma kits, +1,200 water staged at Oakland Port).`,
          relatedEntityId: alert.id,
        })
      );
      alert.status = 'RESOLVED';
    }

    this.appendLogs(logs);
    this.reconcileNetwork('Post-HITL approval network update');
    return this.state;
  }

  rejectAlert(alertId: string): SimulationState {
    const alert = this.state.alerts.find((a) => a.id === alertId);
    if (!alert) return this.state;

    alert.status = 'REJECTED';
    const logs: AgentLogEntry[] = [];

    if (alert.relatedDispatchId) {
      const d = this.state.dispatches.find(
        (x) => x.id === alert.relatedDispatchId
      );
      if (d && d.status === 'PENDING_APPROVAL') {
        d.status = 'CANCELLED';
        d.updatedAt = new Date().toISOString();
        d.auditTrail.push(`${d.updatedAt} | HITL Commander OVERRODE/CANCELLED ${d.id}`);

        const wh = this.state.warehouses.find((w) => w.id === d.warehouseId);
        if (wh) this.quartermaster.releaseReservation(wh, d.cargo);

        const v = this.state.vehicles.find((x) => x.id === d.vehicleId);
        if (v) {
          v.status = 'IDLE';
          v.assignedDispatchId = null;
          v.speedKmh = 0;
          v.telemetryNote = 'Dispatch cancelled by Commander override';
        }

        logs.push(
          this.bus.createLog({
            agent: 'ORCHESTRATOR',
            targetAgent: 'DISPATCH',
            level: 'WARN',
            toolCall: `hitl_override(${d.id})`,
            message: `Commander OVERRODE ${d.id}. Cargo reservation returned to ${d.warehouseName}; ${d.vehicleCallsign} stood down.`,
            relatedEntityId: d.id,
          })
        );
      }
    } else {
      logs.push(
        this.bus.createLog({
          agent: 'ORCHESTRATOR',
          level: 'WARN',
          message: `Commander dismissed escalation ${alert.id}.`,
          relatedEntityId: alert.id,
        })
      );
    }

    this.appendLogs(logs);
    this.updateKpisAndOutput(logs);
    return this.state;
  }

  stepTick(): SimulationState {
    if (!this.state.running) return this.state;

    this.state.tick += 1;
    this.state.lastUpdated = new Date().toISOString();

    const stepLogs = this.dispatch.advanceTelemetry(
      this.state.dispatches,
      this.state.vehicles,
      this.state.shelters,
      this.state.warehouses,
      this.state.speedMultiplier
    );

    if (stepLogs.length > 0 || this.state.tick % 4 === 0) {
      this.reconcileNetwork('Periodic fleet & demand reconciliation', stepLogs);
    } else {
      this.updateKpisAndOutput(stepLogs);
    }

    return this.state;
  }

  triggerScenario(scenario: ScenarioType): SimulationState {
    if (scenario === 'RESET') {
      return this.reset();
    }

    const now = new Date().toISOString();
    const cycleLogs: AgentLogEntry[] = [];
    this.state.lastUpdated = now;

    if (scenario === 'FLASH_FLOOD_HWY9') {
      this.state.activeScenario = 'FLASH_FLOOD_HWY9';

      const hayward = this.state.shelters.find((s) => s.id === 'SH-HAYWARD');
      if (hayward && hayward.demand.water < 150) {
        hayward.demand.water += 320;
        hayward.demand.trauma_kits += 85;
        hayward.urgency = 'CRITICAL';
        this.reconcileNetwork('Pre-flood Hayward lifeline dispatch');
      }

      const floodPoly = createHighway9FloodHazard(now);
      this.state.hazards.push(floodPoly);

      cycleLogs.push(
        this.bus.createLog({
          agent: 'SENTINEL',
          targetAgent: 'PATHFINDER',
          level: 'CRITICAL',
          toolCall: `ingest_hazard_geojson(${floodPoly.properties.id})`,
          message: `FLASH FLOOD ALERT: ${floodPoly.properties.name} polygon ingested. Sector 4 Highway 9 water depth 1.4m — scanning all active convoys.`,
          relatedEntityId: floodPoly.properties.id,
        })
      );

      this.reconcileNetwork('Flash Flood Highway 9 autonomous re-routing', cycleLogs);
      return this.state;
    }

    if (scenario === 'SURGE_MEDICAL_DEMAND') {
      this.state.activeScenario = 'SURGE_MEDICAL_DEMAND';

      const hayward = this.state.shelters.find((s) => s.id === 'SH-HAYWARD');
      const alameda = this.state.shelters.find((s) => s.id === 'SH-ALAMEDA');

      if (hayward) {
        hayward.urgency = 'CRITICAL';
        hayward.occupancy = Math.min(hayward.capacity, hayward.occupancy + 95);
        hayward.demand.trauma_kits += 520;
        hayward.demand.water += 680;
      }
      if (alameda) {
        alameda.urgency = 'CRITICAL';
        alameda.occupancy = Math.min(alameda.capacity, alameda.occupancy + 70);
        alameda.demand.trauma_kits += 340;
        alameda.demand.water += 420;
      }

      for (const d of this.state.dispatches) {
        if (d.status === 'ACTIVE' && d.priority === 'STANDARD' && d.progressPct < 35) {
          d.status = 'CANCELLED';
          d.updatedAt = now;
          d.auditTrail.push(`${now} | Preempted by LIFE_SAFETY medical surge`);
          const wh = this.state.warehouses.find((w) => w.id === d.warehouseId);
          if (wh) this.quartermaster.releaseReservation(wh, d.cargo);
          const v = this.state.vehicles.find((x) => x.id === d.vehicleId);
          if (v) {
            v.status = 'IDLE';
            v.assignedDispatchId = null;
            v.speedKmh = 0;
          }
          cycleLogs.push(
            this.bus.createLog({
              agent: 'QUARTERMASTER',
              targetAgent: 'DISPATCH',
              level: 'WARN',
              toolCall: `preempt_standard_dispatch(${d.id})`,
              message: `Life-Safety Preemption: Reclaiming ${d.vehicleCallsign} from STANDARD order ${d.id} to serve CRITICAL trauma surge.`,
              relatedEntityId: d.id,
            })
          );
        }
      }

      cycleLogs.push(
        this.bus.createLog({
          agent: 'QUARTERMASTER',
          targetAgent: 'ORCHESTRATOR',
          level: 'CRITICAL',
          toolCall: 'ingest_shelter_surge(SH-HAYWARD, SH-ALAMEDA)',
          message:
            'MASS CASUALTY SURGE: Hayward & Alameda shelters escalated to CRITICAL (+860 trauma kits, +1,100 potable water required). Re-allocating regional medical stock.',
        })
      );

      this.reconcileNetwork('Medical & Water Surge prioritization', cycleLogs);
      return this.state;
    }

    if (scenario === 'TRUCK_BREAKDOWN') {
      this.state.activeScenario = 'TRUCK_BREAKDOWN';

      const activeDispatches = this.state.dispatches
        .filter((d) => d.status === 'ACTIVE' || d.status === 'REROUTED')
        .sort((a, b) => b.progressPct - a.progressPct);

      let target = activeDispatches[0];
      if (!target) {
        this.reconcileNetwork('Auto-staging convoy prior to breakdown test');
        target = this.state.dispatches.find(
          (d) => d.status === 'ACTIVE' || d.status === 'REROUTED'
        )!;
      }

      if (target) {
        const failedVehicle = this.state.vehicles.find(
          (v) => v.id === target.vehicleId
        );
        if (failedVehicle) {
          failedVehicle.status = 'BREAKDOWN';
          failedVehicle.speedKmh = 0;
          failedVehicle.telemetryNote =
            'TELEMETRY FAULT: Drivetrain failure & hydraulic pressure loss mid-transit';
        }
        target.status = 'FAILED_BREAKDOWN';
        target.updatedAt = now;
        target.auditTrail.push(
          `${now} | Mid-transit breakdown on ${target.vehicleCallsign} at ${Math.round(
            target.progressPct
          )}% route progress`
        );

        const wh = this.state.warehouses.find((w) => w.id === target.warehouseId);
        if (wh) {
          this.quartermaster.releaseReservation(wh, target.cargo);
        }

        cycleLogs.push(
          this.bus.createLog({
            agent: 'DISPATCH',
            targetAgent: 'QUARTERMASTER',
            level: 'CRITICAL',
            toolCall: `telemetry_fault(${target.vehicleCallsign})`,
            message: `[DISPATCH] -> [QUARTERMASTER]: ${target.vehicleCallsign} suffered mechanical breakdown at ${Math.round(
              target.progressPct
            )}% on ${target.id} (${target.shelterName}). Requesting immediate backup unit & cargo reassignment.`,
            relatedEntityId: target.id,
          })
        );

        this.state.alerts.unshift({
          id: `ALT-BREAKDOWN-${target.id}`,
          timestamp: now,
          severity: 'WARNING',
          title: `Fleet Breakdown — ${target.vehicleCallsign}`,
          description: `${target.vehicleCallsign} disabled mid-route on ${target.id} to ${target.shelterName}. Autonomous recovery unit tasked.`,
          recommendedAction: 'Monitor backup convoy handoff or dispatch tow recovery.',
          status: 'RESOLVED',
          relatedDispatchId: target.id,
          relatedShelterId: target.shelterId,
        });
      }

      this.reconcileNetwork('Mid-transit breakdown recovery', cycleLogs);
      return this.state;
    }

    if (scenario === 'SEISMIC_CAUSEWAY_CLOSURE') {
      this.state.activeScenario = 'SEISMIC_CAUSEWAY_CLOSURE';
      const seismicPoly = createSeismicCausewayHazard(now);
      this.state.hazards.push(seismicPoly);

      cycleLogs.push(
        this.bus.createLog({
          agent: 'SENTINEL',
          targetAgent: 'PATHFINDER',
          level: 'CRITICAL',
          toolCall: `ingest_seismic_geojson(${seismicPoly.properties.id})`,
          message: `SEISMIC CLOSURE: M5.1 aftershock shear detected on Bayfarm Causeway (${seismicPoly.properties.sector}). Invalidating bridge crossings.`,
          relatedEntityId: seismicPoly.properties.id,
        })
      );

      this.reconcileNetwork('Seismic bridge closure re-routing', cycleLogs);
      return this.state;
    }

    return this.state;
  }

  reconcileNetwork(
    reason: string,
    seedLogs: AgentLogEntry[] = []
  ): OrchestratorOutput {
    const cycleLogs: AgentLogEntry[] = [...seedLogs];
    const now = new Date().toISOString();

    const sentinelRes = this.sentinel.scanHazards(
      this.state.hazards,
      this.state.roadNodes,
      this.state.roadEdges,
      this.state.dispatches
    );
    cycleLogs.push(...sentinelRes.logs);

    for (const dispatchId of sentinelRes.invalidatedDispatchIds) {
      const dispatch = this.state.dispatches.find((d) => d.id === dispatchId);
      if (!dispatch) continue;

      const vehicle = this.state.vehicles.find(
        (v) => v.id === dispatch.vehicleId
      );
      const shelter = this.state.shelters.find(
        (s) => s.id === dispatch.shelterId
      );
      if (!vehicle || !shelter) continue;

      const blockingHazard = this.state.hazards.find((h) => h.properties.active);
      dispatch.invalidatedRoute = {
        ...dispatch.route,
        status: 'BLOCKED_INVALIDATED',
        blockedByHazardId: blockingHazard?.properties.id,
      };

      vehicle.status = 'HALTED';
      vehicle.speedKmh = 0;
      vehicle.telemetryNote = `HALTED by SENTINEL — Hazard ahead; awaiting PATHFINDER detour`;

      const safeNode = findNearestSafeNode(
        vehicle.location,
        this.state.roadNodes,
        this.state.hazards
      );

      const detour = this.pathfinder.computeSafeRoute({
        originNodeId: safeNode.id,
        destinationNodeId: shelter.nodeId,
        nodes: this.state.roadNodes,
        edges: this.state.roadEdges,
        hazards: this.state.hazards,
        currentLocation: vehicle.location,
        contextLabel: `${dispatch.id} (${vehicle.callsign} -> ${shelter.name})`,
      });
      cycleLogs.push(detour.log);

      if (detour.route) {
        dispatch.route = detour.route;
        dispatch.progressPct = 0;
        dispatch.etaMinutes = detour.route.etaMinutes;
        dispatch.status = 'REROUTED';
        dispatch.updatedAt = now;
        dispatch.auditTrail.push(
          `${now} | Route invalidated by SENTINEL; PATHFINDER assigned safe detour ${detour.route.id} (${detour.route.nodeIds.join(' -> ')})`
        );

        vehicle.status = 'REROUTING';
        vehicle.speedKmh = 58;
        vehicle.telemetryNote = `REROUTING via ${detour.route.id} (ETA ${detour.route.etaMinutes}m)`;

        cycleLogs.push(
          this.bus.createLog({
            agent: 'DISPATCH',
            targetAgent: 'ORCHESTRATOR',
            level: 'ACTION',
            toolCall: `apply_detour(${dispatch.id}, ${detour.route.id})`,
            message: `[DISPATCH]: ${vehicle.callsign} cleared hazard perimeter and switched to safe detour ${detour.route.id} (${detour.route.distanceKm} km, ETA ${detour.route.etaMinutes}m).`,
            relatedEntityId: dispatch.id,
          })
        );
      } else {
        dispatch.status = 'HALTED_HAZARD';
        dispatch.updatedAt = now;
        dispatch.auditTrail.push(
          `${now} | HALTED: No safe corridor available to ${shelter.name}`
        );

        const altId = `ALT-ISOLATED-${dispatch.id}`;
        if (!this.state.alerts.some((a) => a.id === altId)) {
          this.state.alerts.unshift({
            id: altId,
            timestamp: now,
            severity: 'CRITICAL',
            title: `Corridor Severed — ${shelter.name}`,
            description: `All road corridors to ${shelter.name} are blocked by active hazard polygons. ${vehicle.callsign} halted at safe perimeter.`,
            recommendedAction:
              'Authorize helicopter airlift or barge resupply.',
            status: 'PENDING',
            relatedDispatchId: dispatch.id,
            relatedShelterId: shelter.id,
          });
        }
      }
    }

    const qmResult = this.quartermaster.planAllocations(
      this.state.shelters,
      this.state.warehouses,
      this.state.dispatches
    );
    cycleLogs.push(...qmResult.logs);

    for (const alert of qmResult.alerts) {
      if (!this.state.alerts.some((a) => a.id === alert.id && a.status === 'PENDING')) {
        this.state.alerts.unshift(alert);
      }
    }

    for (const plan of qmResult.plans) {
      const preferMedevac = plan.cargo.trauma_kits > 60;
      const vehicle = this.dispatch.selectAvailableVehicle(
        this.state.vehicles,
        plan.totalUnits,
        plan.warehouse.id,
        preferMedevac
      );
      if (!vehicle) {
        cycleLogs.push(
          this.bus.createLog({
            agent: 'DISPATCH',
            targetAgent: 'ORCHESTRATOR',
            level: 'WARN',
            toolCall: `fleet_lookup(${plan.totalUnits}u)`,
            message: `No idle vehicle with ${plan.totalUnits}u capacity available for ${plan.shelter.name}; queued for next returning unit.`,
            relatedEntityId: plan.shelter.id,
          })
        );
        continue;
      }

      const routeRes = this.pathfinder.computeSafeRoute({
        originNodeId: plan.warehouse.nodeId,
        destinationNodeId: plan.shelter.nodeId,
        nodes: this.state.roadNodes,
        edges: this.state.roadEdges,
        hazards: this.state.hazards,
        contextLabel: `${plan.warehouse.name} -> ${plan.shelter.name}`,
      });
      cycleLogs.push(routeRes.log);

      if (!routeRes.route) continue;

      this.quartermaster.commitReservation(plan.warehouse, plan.cargo);
      const created = this.dispatch.createDispatch({
        plan,
        vehicle,
        route: routeRes.route,
        hitlGateEnabled: this.state.hitlGateEnabled,
      });

      this.state.dispatches.unshift(created.dispatch);
      cycleLogs.push(created.log);
      if (created.alert) {
        this.state.alerts.unshift(created.alert);
      }
    }

    if (cycleLogs.length === 0) {
      cycleLogs.push(
        this.bus.createLog({
          agent: 'ORCHESTRATOR',
          level: 'INFO',
          message: `Grid nominal (${reason}). Monitoring ${this.state.dispatches.filter((d) => d.status === 'ACTIVE' || d.status === 'REROUTED').length} active convoys.`,
        })
      );
    }

    this.appendLogs(cycleLogs);
    return this.updateKpisAndOutput(cycleLogs);
  }

  private appendLogs(logs: AgentLogEntry[]): void {
    if (logs.length === 0) return;
    this.state.agentLogs = [...logs.reverse(), ...this.state.agentLogs].slice(0, 120);
  }

  private updateKpisAndOutput(recentLogs: AgentLogEntry[]): OrchestratorOutput {
    const activeEmergencies =
      this.state.hazards.filter((h) => h.properties.active).length +
      this.state.shelters.filter((s) => s.urgency === 'CRITICAL').length;

    const activeDispatches = this.state.dispatches.filter(
      (d) =>
        d.status === 'ACTIVE' ||
        d.status === 'REROUTED' ||
        d.status === 'PENDING_APPROVAL'
    );

    const dispatchedVehicles = this.state.vehicles.filter(
      (v) =>
        v.status === 'EN_ROUTE' ||
        v.status === 'REROUTING' ||
        v.status === 'HALTED' ||
        v.status === 'AWAITING_HITL'
    ).length;

    const inflightCritical = activeDispatches.reduce(
      (sum, d) => sum + d.cargo.trauma_kits + d.cargo.water,
      0
    );
    const totalCriticalNeed = this.state.shelters.reduce(
      (sum, s) => sum + s.demand.trauma_kits + s.demand.water,
      0
    );
    const unfulfilledCriticalDemand = Math.max(
      0,
      totalCriticalNeed - inflightCritical
    );

    const movingDispatches = this.state.dispatches.filter(
      (d) => d.status === 'ACTIVE' || d.status === 'REROUTED'
    );
    const avgDeliveryEtaMinutes =
      movingDispatches.length > 0
        ? Math.round(
            movingDispatches.reduce((sum, d) => sum + d.etaMinutes, 0) /
              movingDispatches.length
          )
        : 0;

    const totalInInventory = this.state.shelters.reduce(
      (sum, s) => sum + sumInventory(s.inventory),
      0
    );
    const totalDemand = this.state.shelters.reduce(
      (sum, s) => sum + sumInventory(s.demand),
      0
    );
    const totalInFlight = activeDispatches.reduce(
      (sum, d) => sum + d.totalUnits,
      0
    );
    const denom = totalInInventory + totalDemand;
    const supplyFulfillmentPct =
      denom > 0
        ? Math.min(
            100,
            Math.round(((totalInInventory + totalInFlight) / denom) * 100)
          )
        : 100;

    const kpis: KpiMetrics = {
      activeEmergencies,
      dispatchedVehicles,
      totalVehicles: this.state.vehicles.length,
      unfulfilledCriticalDemand,
      avgDeliveryEtaMinutes,
      supplyFulfillmentPct,
    };

    this.state.kpis = kpis;
    this.state.lastUpdated = new Date().toISOString();

    const output: OrchestratorOutput = {
      agent_logs:
        recentLogs.length > 0 ? recentLogs : this.state.agentLogs.slice(0, 8),
      dispatches: this.state.dispatches.slice(0, 12),
      alerts: this.state.alerts.filter((a) => a.status === 'PENDING'),
    };
    this.state.lastOrchestratorOutput = output;
    return output;
  }
}
