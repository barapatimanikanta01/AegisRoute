import type {
  AgentLogEntry,
  DispatchRoute,
  GeoJSONPolygon,
  LatLng,
  RoadEdge,
  RoadNode,
} from '../types.js';
import type { AgentEventBus } from './eventBus.js';
import {
  findNearestSafeNode,
  findShortestSafePath,
} from './geo.js';

export class PathfinderAgent {
  private routeSeq = 100;

  constructor(private readonly bus: AgentEventBus) {}

  computeSafeRoute(params: {
    originNodeId: string;
    destinationNodeId: string;
    nodes: RoadNode[];
    edges: RoadEdge[];
    hazards: GeoJSONPolygon[];
    currentLocation?: LatLng;
    contextLabel: string;
  }): { route: DispatchRoute | null; log: AgentLogEntry } {
    const {
      originNodeId,
      destinationNodeId,
      nodes,
      edges,
      hazards,
      currentLocation,
      contextLabel,
    } = params;

    const startNodeId = currentLocation
      ? findNearestSafeNode(currentLocation, nodes, hazards).id
      : originNodeId;

    const path = findShortestSafePath(
      startNodeId,
      destinationNodeId,
      nodes,
      edges,
      hazards,
      false
    );

    if (!path) {
      const log = this.bus.createLog({
        agent: 'PATHFINDER',
        targetAgent: 'DISPATCH',
        level: 'CRITICAL',
        toolCall: `dijkstra_safe_route(${startNodeId} -> ${destinationNodeId})`,
        message: `NO SAFE CORRIDOR FOUND for ${contextLabel} (${startNodeId} -> ${destinationNodeId}); all approaches blocked by active SENTINEL polygons.`,
      });
      return { route: null, log };
    }

    this.routeSeq += 1;
    const waypoints = currentLocation
      ? [currentLocation, ...path.waypoints.slice(1)]
      : path.waypoints;

    const route: DispatchRoute = {
      id: `RTE-${this.routeSeq}`,
      waypoints,
      nodeIds: path.nodeIds,
      distanceKm: path.distanceKm,
      etaMinutes: path.etaMinutes,
      status: 'SAFE_ACTIVE',
    };

    const log = this.bus.createLog({
      agent: 'PATHFINDER',
      targetAgent: 'DISPATCH',
      level: 'HANDOFF',
      toolCall: `compute_detour(${startNodeId} -> ${destinationNodeId})`,
      message: `Computed hazard-free route ${route.id} for ${contextLabel}: ${path.nodeIds.join(' -> ')} (${route.distanceKm} km, ETA ${route.etaMinutes}m). Zero hazard overlap verified.`,
      relatedEntityId: route.id,
    });

    this.bus.emitAgentEvent({
      type: 'DETOUR_COMPUTED',
      from: 'PATHFINDER',
      to: 'DISPATCH',
      summary: `Route ${route.id} computed (${route.distanceKm} km)`,
    });

    return { route, log };
  }
}
