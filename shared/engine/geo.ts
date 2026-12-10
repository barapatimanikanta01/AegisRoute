import type {
  GeoJSONPolygon,
  LatLng,
  RoadEdge,
  RoadNode,
} from '../types.js';

const EARTH_RADIUS_KM = 6371;

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDeg(from: LatLng, to: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Ray-casting point-in-polygon check against GeoJSON [lng, lat] ring.
 */
export function pointInPolygon(point: LatLng, polygon: GeoJSONPolygon): boolean {
  const ring = polygon.geometry.coordinates[0];
  if (!ring || ring.length < 3) return false;

  let inside = false;
  const px = point.lng;
  const py = point.lat;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }

  return inside;
}

function orientation(
  p: { x: number; y: number },
  q: { x: number; y: number },
  r: { x: number; y: number }
): number {
  const val = (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
  if (Math.abs(val) < 1e-11) return 0;
  return val > 0 ? 1 : 2;
}

function onSegment(
  p: { x: number; y: number },
  q: { x: number; y: number },
  r: { x: number; y: number }
): boolean {
  return (
    q.x <= Math.max(p.x, r.x) + 1e-11 &&
    q.x >= Math.min(p.x, r.x) - 1e-11 &&
    q.y <= Math.max(p.y, r.y) + 1e-11 &&
    q.y >= Math.min(p.y, r.y) - 1e-11
  );
}

function segmentsIntersect(
  a1: LatLng,
  a2: LatLng,
  b1: LatLng,
  b2: LatLng
): boolean {
  const p1 = { x: a1.lng, y: a1.lat };
  const q1 = { x: a2.lng, y: a2.lat };
  const p2 = { x: b1.lng, y: b1.lat };
  const q2 = { x: b2.lng, y: b2.lat };

  const o1 = orientation(p1, q1, p2);
  const o2 = orientation(p1, q1, q2);
  const o3 = orientation(p2, q2, p1);
  const o4 = orientation(p2, q2, q1);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(p1, p2, q1)) return true;
  if (o2 === 0 && onSegment(p1, q2, q1)) return true;
  if (o3 === 0 && onSegment(p2, p1, q2)) return true;
  if (o4 === 0 && onSegment(p2, q1, q2)) return true;
  return false;
}

/**
 * Checks whether a segment [a, b] enters or crosses an active hazard polygon.
 */
export function segmentIntersectsPolygon(
  a: LatLng,
  b: LatLng,
  polygon: GeoJSONPolygon
): boolean {
  if (!polygon.properties.active) return false;
  if (pointInPolygon(a, polygon) || pointInPolygon(b, polygon)) return true;

  const mid: LatLng = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
  if (pointInPolygon(mid, polygon)) return true;

  const ring = polygon.geometry.coordinates[0];
  for (let i = 0; i < ring.length - 1; i++) {
    const p1: LatLng = { lat: ring[i][1], lng: ring[i][0] };
    const p2: LatLng = { lat: ring[i + 1][1], lng: ring[i + 1][0] };
    if (segmentsIntersect(a, b, p1, p2)) return true;
  }
  return false;
}

export function routeIntersectsHazards(
  waypoints: LatLng[],
  hazards: GeoJSONPolygon[]
): GeoJSONPolygon | null {
  for (const hazard of hazards) {
    if (!hazard.properties.active) continue;
    for (let i = 0; i < waypoints.length - 1; i++) {
      if (segmentIntersectsPolygon(waypoints[i], waypoints[i + 1], hazard)) {
        return hazard;
      }
    }
    if (waypoints.length === 1 && pointInPolygon(waypoints[0], hazard)) {
      return hazard;
    }
  }
  return null;
}

export function findNearestSafeNode(
  point: LatLng,
  nodes: RoadNode[],
  hazards: GeoJSONPolygon[]
): RoadNode {
  const safeNodes = nodes.filter(
    (node) => !hazards.some((h) => h.properties.active && pointInPolygon(node.location, h))
  );
  const candidates = safeNodes.length > 0 ? safeNodes : nodes;
  let best = candidates[0];
  let bestDist = Infinity;
  for (const node of candidates) {
    const d = haversineKm(point, node.location);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

export interface ComputedPath {
  nodeIds: string[];
  waypoints: LatLng[];
  distanceKm: number;
  etaMinutes: number;
}

/**
 * Dijkstra shortest-time pathfinder over the road network avoiding all blocked edges
 * and all segments intersecting active hazard polygons.
 */
export function findShortestSafePath(
  startNodeId: string,
  endNodeId: string,
  nodes: RoadNode[],
  edges: RoadEdge[],
  hazards: GeoJSONPolygon[],
  ignoreHazards = false
): ComputedPath | null {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(startNodeId) || !nodeMap.has(endNodeId)) return null;

  const adj = new Map<string, { to: string; edge: RoadEdge; costMin: number }[]>();
  for (const node of nodes) {
    adj.set(node.id, []);
  }

  for (const edge of edges) {
    if (!ignoreHazards && edge.blocked) continue;
    const fromNode = nodeMap.get(edge.from);
    const toNode = nodeMap.get(edge.to);
    if (!fromNode || !toNode) continue;

    if (!ignoreHazards) {
      const blockedByPoly = hazards.some(
        (h) =>
          h.properties.active &&
          segmentIntersectsPolygon(fromNode.location, toNode.location, h)
      );
      if (blockedByPoly) continue;
    }

    const costMin = (edge.distanceKm / Math.max(edge.speedKmh, 15)) * 60;
    adj.get(edge.from)?.push({ to: edge.to, edge, costMin });
    adj.get(edge.to)?.push({ to: edge.from, edge, costMin });
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const unvisited = new Set<string>();

  for (const node of nodes) {
    dist.set(node.id, Infinity);
    prev.set(node.id, null);
    unvisited.add(node.id);
  }
  dist.set(startNodeId, 0);

  while (unvisited.size > 0) {
    let u: string | null = null;
    let best = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id) ?? Infinity;
      if (d < best) {
        best = d;
        u = id;
      }
    }
    if (!u || best === Infinity) break;
    unvisited.delete(u);
    if (u === endNodeId) break;

    for (const neighbor of adj.get(u) ?? []) {
      if (!unvisited.has(neighbor.to)) continue;
      const alt = best + neighbor.costMin;
      if (alt < (dist.get(neighbor.to) ?? Infinity)) {
        dist.set(neighbor.to, alt);
        prev.set(neighbor.to, u);
      }
    }
  }

  const totalMin = dist.get(endNodeId);
  if (totalMin === undefined || totalMin === Infinity) return null;

  const nodeIds: string[] = [];
  let curr: string | null = endNodeId;
  while (curr) {
    nodeIds.unshift(curr);
    curr = prev.get(curr) ?? null;
  }

  const waypoints = nodeIds
    .map((id) => nodeMap.get(id)?.location)
    .filter((loc): loc is LatLng => Boolean(loc));

  let distanceKm = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    distanceKm += haversineKm(waypoints[i], waypoints[i + 1]);
  }

  return {
    nodeIds,
    waypoints,
    distanceKm: Number(distanceKm.toFixed(2)),
    etaMinutes: Math.max(2, Math.round(totalMin)),
  };
}

/**
 * Interpolates a position along a polyline based on progressPct in [0, 100].
 */
export function interpolateAlongRoute(
  waypoints: LatLng[],
  progressPct: number
): { location: LatLng; headingDeg: number } {
  if (waypoints.length === 0) {
    return { location: { lat: 37.75, lng: -122.15 }, headingDeg: 0 };
  }
  if (waypoints.length === 1 || progressPct <= 0) {
    const heading =
      waypoints.length > 1 ? bearingDeg(waypoints[0], waypoints[1]) : 0;
    return { location: { ...waypoints[0] }, headingDeg: heading };
  }
  if (progressPct >= 100) {
    const last = waypoints[waypoints.length - 1];
    const prev = waypoints[waypoints.length - 2];
    return { location: { ...last }, headingDeg: bearingDeg(prev, last) };
  }

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const len = haversineKm(waypoints[i], waypoints[i + 1]);
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen <= 0.0001) {
    return { location: { ...waypoints[0] }, headingDeg: 0 };
  }

  const targetDist = (progressPct / 100) * totalLen;
  let accumulated = 0;

  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (accumulated + segLen >= targetDist) {
      const ratio = segLen > 0 ? (targetDist - accumulated) / segLen : 0;
      const a = waypoints[i];
      const b = waypoints[i + 1];
      return {
        location: {
          lat: a.lat + (b.lat - a.lat) * ratio,
          lng: a.lng + (b.lng - a.lng) * ratio,
        },
        headingDeg: bearingDeg(a, b),
      };
    }
    accumulated += segLen;
  }

  const last = waypoints[waypoints.length - 1];
  const prev = waypoints[waypoints.length - 2];
  return { location: { ...last }, headingDeg: bearingDeg(prev, last) };
}
