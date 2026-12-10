import type {
  AgentLogEntry,
  DispatchOrder,
  GeoJSONPolygon,
  RoadEdge,
  RoadNode,
} from '../types.js';
import type { AgentEventBus } from './eventBus.js';
import {
  routeIntersectsHazards,
  segmentIntersectsPolygon,
} from './geo.js';

export interface SentinelScanResult {
  logs: AgentLogEntry[];
  invalidatedDispatchIds: string[];
  newlyBlockedEdgeIds: string[];
}

export class SentinelAgent {
  constructor(private readonly bus: AgentEventBus) {}

  /**
   * Evaluates all active GeoJSON hazard polygons against the road graph
   * and all in-flight dispatches. Zero-hazard tolerance: any intersecting
   * route is immediately flagged for halt and detour.
   */
  scanHazards(
    hazards: GeoJSONPolygon[],
    nodes: RoadNode[],
    edges: RoadEdge[],
    dispatches: DispatchOrder[]
  ): SentinelScanResult {
    const logs: AgentLogEntry[] = [];
    const invalidatedDispatchIds: string[] = [];
    const newlyBlockedEdgeIds: string[] = [];
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    for (const edge of edges) {
      const fromNode = nodeMap.get(edge.from);
      const toNode = nodeMap.get(edge.to);
      if (!fromNode || !toNode) continue;

      const blockingHazard = hazards.find(
        (h) =>
          h.properties.active &&
          segmentIntersectsPolygon(fromNode.location, toNode.location, h)
      );

      if (blockingHazard) {
        if (!edge.blocked) {
          edge.blocked = true;
          edge.blockedByHazardId = blockingHazard.properties.id;
          newlyBlockedEdgeIds.push(edge.id);
          logs.push(
            this.bus.createLog({
              agent: 'SENTINEL',
              targetAgent: 'PATHFINDER',
              level: 'WARN',
              toolCall: `eval_geojson_intersection(${edge.id})`,
              message: `${blockingHazard.properties.name} intersects ${edge.name} (${edge.id}); segment locked as impassable.`,
              relatedEntityId: blockingHazard.properties.id,
            })
          );
        }
      } else {
        edge.blocked = false;
        edge.blockedByHazardId = undefined;
      }
    }

    for (const dispatch of dispatches) {
      if (
        dispatch.status !== 'ACTIVE' &&
        dispatch.status !== 'REROUTED' &&
        dispatch.status !== 'PENDING_APPROVAL'
      ) {
        continue;
      }

      const hazard = routeIntersectsHazards(dispatch.route.waypoints, hazards);
      if (hazard) {
        invalidatedDispatchIds.push(dispatch.id);
        const log = this.bus.createLog({
          agent: 'SENTINEL',
          targetAgent: 'PATHFINDER',
          level: 'CRITICAL',
          toolCall: `polygon_intersect_check(${dispatch.id})`,
          message: `[SENTINEL] -> [PATHFINDER]: ${hazard.properties.kind} detected in ${hazard.properties.sector}; invalidating ${dispatch.id} (${dispatch.vehicleCallsign} route). Halting vehicle immediately.`,
          relatedEntityId: dispatch.id,
        });
        logs.push(log);

        this.bus.emitAgentEvent({
          type: 'ROUTE_INVALIDATED',
          from: 'SENTINEL',
          to: 'PATHFINDER',
          summary: `Route invalidated for ${dispatch.id} due to ${hazard.properties.id}`,
          payload: { dispatchId: dispatch.id, hazardId: hazard.properties.id },
        });
      }
    }

    return { logs, invalidatedDispatchIds, newlyBlockedEdgeIds };
  }
}
