export type SupplyType = 'water' | 'trauma_kits' | 'rations' | 'fuel_generators';

export type SupplyInventory = Record<SupplyType, number>;

export type UrgencyLevel = 'CRITICAL' | 'HIGH' | 'MODERATE' | 'STABLE';

export type HazardSeverity = 'SEVERE' | 'HIGH' | 'MODERATE';

export type HazardKind = 'FLASH_FLOOD' | 'ROAD_WASHOUT' | 'SEISMIC_CLOSURE' | 'WILDFIRE_SMOKE';

export type AgentName =
  | 'ORCHESTRATOR'
  | 'SENTINEL'
  | 'QUARTERMASTER'
  | 'PATHFINDER'
  | 'DISPATCH';

export type VehicleStatus =
  | 'IDLE'
  | 'EN_ROUTE'
  | 'HALTED'
  | 'REROUTING'
  | 'BREAKDOWN'
  | 'AWAITING_HITL'
  | 'DELIVERED';

export type DispatchPriority = 'LIFE_SAFETY' | 'HIGH' | 'STANDARD';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GeoJSONPolygon {
  type: 'Feature';
  properties: {
    id: string;
    name: string;
    kind: HazardKind;
    severity: HazardSeverity;
    sector: string;
    description: string;
    active: boolean;
    createdAt: string;
  };
  geometry: {
    type: 'Polygon';
    // GeoJSON coordinate order is [lng, lat]
    coordinates: [number, number][][];
  };
}

export interface Warehouse {
  id: string;
  name: string;
  kind: 'REGIONAL_DEPOT' | 'STAGING_HUB';
  location: LatLng;
  nodeId: string;
  inventory: SupplyInventory;
  status: 'OPERATIONAL' | 'CONSTRAINED';
}

export interface Shelter {
  id: string;
  name: string;
  sector: string;
  location: LatLng;
  nodeId: string;
  occupancy: number;
  capacity: number;
  urgency: UrgencyLevel;
  inventory: SupplyInventory;
  demand: SupplyInventory;
}

export interface Vehicle {
  id: string;
  callsign: string;
  type: 'HEAVY_CARGO' | 'MEDEVAC_VAN' | 'UTILITY_4X4';
  capacityUnits: number;
  status: VehicleStatus;
  location: LatLng;
  headingDeg: number;
  speedKmh: number;
  fuelPct: number;
  homeWarehouseId: string;
  assignedDispatchId: string | null;
  telemetryNote: string;
}

export interface DispatchRoute {
  id: string;
  waypoints: LatLng[];
  nodeIds: string[];
  distanceKm: number;
  etaMinutes: number;
  status: 'SAFE_ACTIVE' | 'BLOCKED_INVALIDATED';
  blockedByHazardId?: string;
}

export interface DispatchOrder {
  id: string;
  vehicleId: string;
  vehicleCallsign: string;
  warehouseId: string;
  warehouseName: string;
  shelterId: string;
  shelterName: string;
  priority: DispatchPriority;
  cargo: SupplyInventory;
  totalUnits: number;
  status:
    | 'PENDING_APPROVAL'
    | 'ACTIVE'
    | 'REROUTED'
    | 'HALTED_HAZARD'
    | 'FAILED_BREAKDOWN'
    | 'COMPLETED'
    | 'CANCELLED';
  route: DispatchRoute;
  invalidatedRoute?: DispatchRoute;
  progressPct: number;
  etaMinutes: number;
  requiresHitl: boolean;
  hitlApproved: boolean;
  createdAt: string;
  updatedAt: string;
  auditTrail: string[];
}

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  agent: AgentName;
  targetAgent?: AgentName;
  level: 'INFO' | 'WARN' | 'CRITICAL' | 'HANDOFF' | 'ACTION';
  toolCall?: string;
  message: string;
  relatedEntityId?: string;
}

export interface HitlAlert {
  id: string;
  timestamp: string;
  severity: 'CRITICAL' | 'WARNING';
  title: string;
  description: string;
  recommendedAction: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'RESOLVED';
  relatedDispatchId?: string;
  relatedShelterId?: string;
}

export interface RoadNode {
  id: string;
  name: string;
  location: LatLng;
}

export interface RoadEdge {
  id: string;
  name: string;
  from: string;
  to: string;
  distanceKm: number;
  speedKmh: number;
  blocked: boolean;
  blockedByHazardId?: string;
}

export interface KpiMetrics {
  activeEmergencies: number;
  dispatchedVehicles: number;
  totalVehicles: number;
  unfulfilledCriticalDemand: number;
  avgDeliveryEtaMinutes: number;
  supplyFulfillmentPct: number;
}

export interface OrchestratorOutput {
  agent_logs: AgentLogEntry[];
  dispatches: DispatchOrder[];
  alerts: HitlAlert[];
}

export type ScenarioType =
  | 'FLASH_FLOOD_HWY9'
  | 'SURGE_MEDICAL_DEMAND'
  | 'TRUCK_BREAKDOWN'
  | 'SEISMIC_CAUSEWAY_CLOSURE'
  | 'RESET';

export interface SimulationState {
  tick: number;
  running: boolean;
  speedMultiplier: number;
  hitlGateEnabled: boolean;
  lastUpdated: string;
  activeScenario: string;
  kpis: KpiMetrics;
  hazards: GeoJSONPolygon[];
  warehouses: Warehouse[];
  shelters: Shelter[];
  vehicles: Vehicle[];
  dispatches: DispatchOrder[];
  alerts: HitlAlert[];
  agentLogs: AgentLogEntry[];
  roadNodes: RoadNode[];
  roadEdges: RoadEdge[];
  lastOrchestratorOutput: OrchestratorOutput;
}
