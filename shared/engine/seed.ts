import type {
  GeoJSONPolygon,
  RoadEdge,
  RoadNode,
  Shelter,
  Vehicle,
  Warehouse,
} from '../types.js';
import { haversineKm } from './geo.js';

export const SEED_NODES: RoadNode[] = [
  { id: 'N_PORT', name: 'Oakland Port Depot', location: { lat: 37.7955, lng: -122.2792 } },
  { id: 'N_DOWNTOWN', name: 'Uptown Civic Hub', location: { lat: 37.8065, lng: -122.2685 } },
  { id: 'N_BERKELEY', name: 'North Bay Medical Hub', location: { lat: 37.8415, lng: -122.2630 } },
  { id: 'N_ALAMEDA', name: 'Alameda Island Causeway', location: { lat: 37.7652, lng: -122.2446 } },
  { id: 'N_FRUITVALE', name: 'Fruitvale Interchange', location: { lat: 37.7749, lng: -122.2242 } },
  { id: 'N_SANLEANDRO', name: 'San Leandro Staging Park', location: { lat: 37.7249, lng: -122.1561 } },
  { id: 'N_FOOTHILL_N', name: 'Foothill Ridge Bypass North', location: { lat: 37.7520, lng: -122.1180 } },
  { id: 'N_CASTRO', name: 'Castro Valley Corridor', location: { lat: 37.6941, lng: -122.0815 } },
  { id: 'N_HAYWARD_N', name: 'Highway 9 - Sector 4', location: { lat: 37.6845, lng: -122.1185 } },
  { id: 'N_SHORELINE', name: 'Shoreline Levee West', location: { lat: 37.6520, lng: -122.1540 } },
  { id: 'N_HAYWARD_S', name: 'Hayward Mercy Field', location: { lat: 37.6688, lng: -122.0865 } },
  { id: 'N_FOOTHILL_S', name: 'Foothill Ridge Bypass South', location: { lat: 37.6305, lng: -122.0320 } },
  { id: 'N_UNION', name: 'Union City Civic Arena', location: { lat: 37.5965, lng: -122.0540 } },
  { id: 'N_FREMONT', name: 'Fremont South Depot', location: { lat: 37.5525, lng: -121.9945 } },
];

function makeEdge(
  id: string,
  name: string,
  from: string,
  to: string,
  speedKmh: number
): RoadEdge {
  const nodeMap = new Map(SEED_NODES.map((n) => [n.id, n]));
  const a = nodeMap.get(from)!;
  const b = nodeMap.get(to)!;
  return {
    id,
    name,
    from,
    to,
    distanceKm: Number(haversineKm(a.location, b.location).toFixed(2)),
    speedKmh,
    blocked: false,
  };
}

export function createSeedRoadEdges(): RoadEdge[] {
  return [
    makeEdge('E_PORT_DOWNTOWN', 'I-980 Port Link', 'N_PORT', 'N_DOWNTOWN', 65),
    makeEdge('E_DOWNTOWN_BERK', 'I-580 North Corridor', 'N_DOWNTOWN', 'N_BERKELEY', 70),
    makeEdge('E_PORT_FRUIT', 'I-880 Nimitz North', 'N_PORT', 'N_FRUITVALE', 75),
    makeEdge('E_DOWNTOWN_FRUIT', 'MacArthur Arterial', 'N_DOWNTOWN', 'N_FRUITVALE', 55),
    makeEdge('E_PORT_ALAMEDA', 'Posey Tube Causeway', 'N_PORT', 'N_ALAMEDA', 50),
    makeEdge('E_ALAMEDA_FRUIT', 'Park St Bridge', 'N_ALAMEDA', 'N_FRUITVALE', 48),
    makeEdge('E_ALAMEDA_SL', 'Bayfarm Bridge Link', 'N_ALAMEDA', 'N_SANLEANDRO', 55),
    makeEdge('E_FRUIT_SL', 'I-880 Central', 'N_FRUITVALE', 'N_SANLEANDRO', 80),
    makeEdge('E_FRUIT_FOOTHILL', 'I-580 East Foothill', 'N_FRUITVALE', 'N_FOOTHILL_N', 75),
    makeEdge('E_BERK_FOOTHILL', 'Grizzly Ridge Connector', 'N_BERKELEY', 'N_FOOTHILL_N', 65),
    makeEdge('E_SL_FOOTHILL', 'Bancroft Bypass', 'N_SANLEANDRO', 'N_FOOTHILL_N', 60),
    makeEdge('E_FOOTHILL_CASTRO', 'I-580 Ridge Bypass', 'N_FOOTHILL_N', 'N_CASTRO', 80),
    makeEdge('E_SL_HWY9', 'Highway 9 North (Sector 4)', 'N_SANLEANDRO', 'N_HAYWARD_N', 78),
    makeEdge('E_HWY9_HAYWARD', 'Highway 9 South (Sector 4)', 'N_HAYWARD_N', 'N_HAYWARD_S', 75),
    makeEdge('E_SL_SHORE', 'Shoreline Levee Rd', 'N_SANLEANDRO', 'N_SHORELINE', 55),
    makeEdge('E_SHORE_HAYWARD', 'West Winton Causeway', 'N_SHORELINE', 'N_HAYWARD_S', 55),
    makeEdge('E_CASTRO_HAYWARD', 'Castro Valley Blvd', 'N_CASTRO', 'N_HAYWARD_S', 65),
    makeEdge('E_CASTRO_FOOTHILLS', 'Palomares Ridge Bypass', 'N_CASTRO', 'N_FOOTHILL_S', 68),
    makeEdge('E_HAYWARD_UNION', 'Mission Blvd Arterial', 'N_HAYWARD_S', 'N_UNION', 60),
    makeEdge('E_SHORE_UNION', 'I-880 South Bayshore', 'N_SHORELINE', 'N_UNION', 78),
    makeEdge('E_FOOTHILLS_UNION', 'Decoto Bypass', 'N_FOOTHILL_S', 'N_UNION', 65),
    makeEdge('E_UNION_FREMONT', 'I-880 Fremont Corridor', 'N_UNION', 'N_FREMONT', 80),
    makeEdge('E_FOOTHILLS_FREMONT', 'Mission Peak Foothill Rd', 'N_FOOTHILL_S', 'N_FREMONT', 68),
  ];
}

export function createSeedWarehouses(): Warehouse[] {
  return [
    {
      id: 'WH-OAK-PORT',
      name: 'Oakland Port Logistics Depot',
      kind: 'REGIONAL_DEPOT',
      location: { lat: 37.7955, lng: -122.2792 },
      nodeId: 'N_PORT',
      inventory: { water: 2400, trauma_kits: 420, rations: 1800, fuel_generators: 65 },
      status: 'OPERATIONAL',
    },
    {
      id: 'WH-BERK-MED',
      name: 'North Bay Medical Hub',
      kind: 'STAGING_HUB',
      location: { lat: 37.8415, lng: -122.2630 },
      nodeId: 'N_BERKELEY',
      inventory: { water: 900, trauma_kits: 780, rations: 600, fuel_generators: 24 },
      status: 'OPERATIONAL',
    },
    {
      id: 'WH-SL-HUB',
      name: 'San Leandro Staging Hub',
      kind: 'STAGING_HUB',
      location: { lat: 37.7249, lng: -122.1561 },
      nodeId: 'N_SANLEANDRO',
      inventory: { water: 1100, trauma_kits: 210, rations: 950, fuel_generators: 32 },
      status: 'OPERATIONAL',
    },
    {
      id: 'WH-FREMONT',
      name: 'Fremont South Supply Depot',
      kind: 'REGIONAL_DEPOT',
      location: { lat: 37.5525, lng: -121.9945 },
      nodeId: 'N_FREMONT',
      inventory: { water: 2100, trauma_kits: 360, rations: 1650, fuel_generators: 58 },
      status: 'OPERATIONAL',
    },
  ];
}

export function createSeedShelters(): Shelter[] {
  return [
    {
      id: 'SH-HAYWARD',
      name: 'Hayward Mercy Field Shelter',
      sector: 'Sector 4',
      location: { lat: 37.6688, lng: -122.0865 },
      nodeId: 'N_HAYWARD_S',
      occupancy: 640,
      capacity: 750,
      urgency: 'CRITICAL',
      inventory: { water: 140, trauma_kits: 28, rations: 220, fuel_generators: 3 },
      demand: { water: 520, trauma_kits: 160, rations: 400, fuel_generators: 12 },
    },
    {
      id: 'SH-ALAMEDA',
      name: 'Alameda Island Evacuation Center',
      sector: 'Sector 2',
      location: { lat: 37.7652, lng: -122.2446 },
      nodeId: 'N_ALAMEDA',
      occupancy: 410,
      capacity: 500,
      urgency: 'HIGH',
      inventory: { water: 210, trauma_kits: 45, rations: 180, fuel_generators: 4 },
      demand: { water: 350, trauma_kits: 90, rations: 280, fuel_generators: 8 },
    },
    {
      id: 'SH-UNION',
      name: 'Union City Civic Arena',
      sector: 'Sector 5',
      location: { lat: 37.5965, lng: -122.0540 },
      nodeId: 'N_UNION',
      occupancy: 320,
      capacity: 600,
      urgency: 'MODERATE',
      inventory: { water: 360, trauma_kits: 70, rations: 310, fuel_generators: 6 },
      demand: { water: 240, trauma_kits: 40, rations: 200, fuel_generators: 4 },
    },
    {
      id: 'SH-UPTOWN',
      name: 'Uptown Civic Shelter',
      sector: 'Sector 1',
      location: { lat: 37.8065, lng: -122.2685 },
      nodeId: 'N_DOWNTOWN',
      occupancy: 190,
      capacity: 450,
      urgency: 'STABLE',
      inventory: { water: 480, trauma_kits: 95, rations: 410, fuel_generators: 9 },
      demand: { water: 80, trauma_kits: 10, rations: 100, fuel_generators: 0 },
    },
  ];
}

export function createSeedVehicles(): Vehicle[] {
  return [
    {
      id: 'VEH-01',
      callsign: 'AEGIS-01',
      type: 'HEAVY_CARGO',
      capacityUnits: 900,
      status: 'IDLE',
      location: { lat: 37.7955, lng: -122.2792 },
      headingDeg: 135,
      speedKmh: 0,
      fuelPct: 96,
      homeWarehouseId: 'WH-OAK-PORT',
      assignedDispatchId: null,
      telemetryNote: 'Staged at Oakland Port Depot — Ready for priority tasking',
    },
    {
      id: 'VEH-02',
      callsign: 'MED-02',
      type: 'MEDEVAC_VAN',
      capacityUnits: 450,
      status: 'IDLE',
      location: { lat: 37.8415, lng: -122.2630 },
      headingDeg: 170,
      speedKmh: 0,
      fuelPct: 91,
      homeWarehouseId: 'WH-BERK-MED',
      assignedDispatchId: null,
      telemetryNote: 'Cold-chain trauma unit armed at North Bay Medical Hub',
    },
    {
      id: 'VEH-03',
      callsign: 'AEGIS-03',
      type: 'HEAVY_CARGO',
      capacityUnits: 850,
      status: 'IDLE',
      location: { lat: 37.7249, lng: -122.1561 },
      headingDeg: 150,
      speedKmh: 0,
      fuelPct: 88,
      homeWarehouseId: 'WH-SL-HUB',
      assignedDispatchId: null,
      telemetryNote: 'Staged at San Leandro Hub — Rapid response standby',
    },
    {
      id: 'VEH-04',
      callsign: 'UTIL-04',
      type: 'UTILITY_4X4',
      capacityUnits: 500,
      status: 'IDLE',
      location: { lat: 37.5525, lng: -121.9945 },
      headingDeg: 320,
      speedKmh: 0,
      fuelPct: 94,
      homeWarehouseId: 'WH-FREMONT',
      assignedDispatchId: null,
      telemetryNote: 'High-clearance 4x4 ready at Fremont South Depot',
    },
    {
      id: 'VEH-05',
      callsign: 'MED-05',
      type: 'MEDEVAC_VAN',
      capacityUnits: 450,
      status: 'IDLE',
      location: { lat: 37.7955, lng: -122.2792 },
      headingDeg: 160,
      speedKmh: 0,
      fuelPct: 89,
      homeWarehouseId: 'WH-OAK-PORT',
      assignedDispatchId: null,
      telemetryNote: 'Backup trauma/water courier at Oakland Port',
    },
    {
      id: 'VEH-06',
      callsign: 'AEGIS-06',
      type: 'HEAVY_CARGO',
      capacityUnits: 950,
      status: 'IDLE',
      location: { lat: 37.5525, lng: -121.9945 },
      headingDeg: 315,
      speedKmh: 0,
      fuelPct: 93,
      homeWarehouseId: 'WH-FREMONT',
      assignedDispatchId: null,
      telemetryNote: 'Heavy logistics carrier staged at Fremont South Depot',
    },
  ];
}

export function createSeedHazards(nowIso: string): GeoJSONPolygon[] {
  return [
    {
      type: 'Feature',
      properties: {
        id: 'HAZ-SHORELINE-01',
        name: 'Shoreline Levee Tidal Breach',
        kind: 'FLASH_FLOOD',
        severity: 'HIGH',
        sector: 'Sector 3 (West Bayshore)',
        description:
          'King-tide levee overtopping submerging Shoreline Levee Rd & West Winton approaches.',
        active: true,
        createdAt: nowIso,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-122.176, 37.668],
            [-122.132, 37.668],
            [-122.132, 37.635],
            [-122.176, 37.635],
            [-122.176, 37.668],
          ],
        ],
      },
    },
  ];
}

export function createHighway9FloodHazard(nowIso: string): GeoJSONPolygon {
  return {
    type: 'Feature',
    properties: {
      id: `HAZ-HWY9-${Date.now().toString().slice(-4)}`,
      name: 'Highway 9 Flash Flood (Sector 4)',
      kind: 'FLASH_FLOOD',
      severity: 'SEVERE',
      sector: 'Sector 4 (Highway 9 Corridor)',
      description:
        'Catastrophic flash flood inundation across Highway 9 & Sector 4 arterial — 1.4m standing water, zero vehicle clearance.',
      active: true,
      createdAt: nowIso,
    },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [-122.142, 37.702],
          [-122.096, 37.702],
          [-122.096, 37.668],
          [-122.142, 37.668],
          [-122.142, 37.702],
        ],
      ],
    },
  };
}

export function createSeismicCausewayHazard(nowIso: string): GeoJSONPolygon {
  return {
    type: 'Feature',
    properties: {
      id: `HAZ-SEISMIC-${Date.now().toString().slice(-4)}`,
      name: 'Bayfarm Causeway Seismic Closure',
      kind: 'SEISMIC_CLOSURE',
      severity: 'SEVERE',
      sector: 'Sector 2 (Alameda Bridge Span)',
      description:
        'M5.1 aftershock structural shear detected on Bayfarm Bridge & South Causeway approaches.',
      active: true,
      createdAt: nowIso,
    },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [-122.238, 37.762],
          [-122.185, 37.762],
          [-122.185, 37.734],
          [-122.238, 37.734],
          [-122.238, 37.762],
        ],
      ],
    },
  };
}
