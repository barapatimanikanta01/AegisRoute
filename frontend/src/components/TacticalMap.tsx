'use client';

import React, { useEffect, useMemo } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import type {
  DispatchOrder,
  GeoJSONPolygon,
  LatLng,
  RoadEdge,
  RoadNode,
  Shelter,
  Vehicle,
  Warehouse,
} from '@shared/types';

interface TacticalMapProps {
  hazards: GeoJSONPolygon[];
  warehouses: Warehouse[];
  shelters: Shelter[];
  vehicles: Vehicle[];
  dispatches: DispatchOrder[];
  roadNodes: RoadNode[];
  roadEdges: RoadEdge[];
  focusLocation: LatLng | null;
}

function MapFlyController({ target }: { target: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.flyTo([target.lat, target.lng], 12, { duration: 0.8 });
    }
  }, [target, map]);
  return null;
}

function makeWarehouseIcon(wh: Warehouse): L.DivIcon {
  return L.divIcon({
    className: 'aegis-pin-icon',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;">
        <div style="width:26px;height:26px;border-radius:6px;background:rgba(14,116,144,0.92);border:2px solid #38bdf8;box-shadow:0 0 14px rgba(56,189,248,0.55);display:flex;align-items:center;justify-content:center;color:#e0f2fe;font-weight:700;font-size:10px;font-family:monospace;">
          WH
        </div>
      </div>
    `,
  });
}

function makeShelterIcon(shelter: Shelter): L.DivIcon {
  const colorMap = {
    CRITICAL: { bg: '#9f1239', border: '#fb7185', glow: 'rgba(244,63,94,0.75)', badge: 'CRIT' },
    HIGH: { bg: '#92400e', border: '#fbbf24', glow: 'rgba(245,158,11,0.6)', badge: 'HIGH' },
    MODERATE: { bg: '#1e3a8a', border: '#60a5fa', glow: 'rgba(96,165,250,0.45)', badge: 'MOD' },
    STABLE: { bg: '#065f46', border: '#34d399', glow: 'rgba(16,185,129,0.4)', badge: 'OK' },
  }[shelter.urgency];

  const pulseRing =
    shelter.urgency === 'CRITICAL'
      ? `<span style="position:absolute;inset:-4px;border-radius:9999px;border:2px solid #fb7185;opacity:0.7;animation:ping 1.6s cubic-bezier(0,0,0.2,1) infinite;"></span>`
      : '';

  return L.divIcon({
    className: 'aegis-pin-icon',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `
      <div style="position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;">
        ${pulseRing}
        <div style="width:26px;height:26px;border-radius:9999px;background:${colorMap.bg};border:2px solid ${colorMap.border};box-shadow:0 0 14px ${colorMap.glow};display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:800;">
          +
        </div>
        <span style="margin-top:2px;padding:0 4px;border-radius:3px;background:#050811;border:1px solid ${colorMap.border};color:${colorMap.border};font-size:8px;font-family:monospace;font-weight:700;line-height:12px;">
          ${colorMap.badge}
        </span>
      </div>
    `,
  });
}

function makeVehicleIcon(v: Vehicle): L.DivIcon {
  const statusStyle: Record<Vehicle['status'], { ring: string; bg: string }> = {
    EN_ROUTE: { ring: '#10b981', bg: '#064e3b' },
    REROUTING: { ring: '#22d3ee', bg: '#164e63' },
    HALTED: { ring: '#f59e0b', bg: '#78350f' },
    AWAITING_HITL: { ring: '#f59e0b', bg: '#78350f' },
    BREAKDOWN: { ring: '#ef4444', bg: '#7f1d1d' },
    IDLE: { ring: '#64748b', bg: '#1e293b' },
    DELIVERED: { ring: '#34d399', bg: '#064e3b' },
  };
  const st = statusStyle[v.status];

  return L.divIcon({
    className: 'aegis-truck-icon',
    iconSize: [68, 38],
    iconAnchor: [34, 19],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        <div style="width:26px;height:26px;border-radius:7px;background:${st.bg};border:2px solid ${st.ring};box-shadow:0 0 14px ${st.ring}88;display:flex;align-items:center;justify-content:center;color:#f8fafc;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
            <path d="M15 18H9"/>
            <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
            <circle cx="17" cy="18" r="2"/>
            <circle cx="7" cy="18" r="2"/>
          </svg>
        </div>
        <span style="margin-top:1px;padding:0 4px;border-radius:3px;background:rgba(5,8,17,0.92);border:1px solid ${st.ring};color:#f8fafc;font-size:8px;font-family:monospace;font-weight:700;white-space:nowrap;">
          ${v.callsign}
        </span>
      </div>
    `,
  });
}

export default function TacticalMap({
  hazards,
  warehouses,
  shelters,
  vehicles,
  dispatches,
  roadNodes,
  roadEdges,
  focusLocation,
}: TacticalMapProps) {
  const nodeMap = useMemo(
    () => new Map(roadNodes.map((n) => [n.id, n])),
    [roadNodes]
  );

  const visibleDispatches = useMemo(
    () =>
      dispatches.filter(
        (d) =>
          d.status === 'ACTIVE' ||
          d.status === 'REROUTED' ||
          d.status === 'PENDING_APPROVAL' ||
          d.status === 'HALTED_HAZARD' ||
          d.status === 'FAILED_BREAKDOWN'
      ),
    [dispatches]
  );

  const gridLines = useMemo(() => {
    const lines: [number, number][][] = [];
    for (let lat = 37.50; lat <= 37.90; lat += 0.05) {
      lines.push([
        [lat, -122.38],
        [lat, -121.92],
      ]);
    }
    for (let lng = -122.35; lng <= -121.95; lng += 0.05) {
      lines.push([
        [37.50, lng],
        [37.90, lng],
      ]);
    }
    return lines;
  }, []);

  return (
    <div className="relative w-full h-full min-h-[420px] bg-obsidian-950 overflow-hidden">
      <MapContainer
        center={[37.705, -122.145]}
        zoom={11}
        scrollWheelZoom={true}
        className="w-full h-full z-0"
      >
        <MapFlyController target={focusLocation} />
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Built-in Offline Tactical Radar Grid */}
        {gridLines.map((coords, idx) => (
          <Polyline
            key={`grid-${idx}`}
            positions={coords}
            pathOptions={{
              color: '#0f2942',
              weight: 1,
              opacity: 0.45,
            }}
          />
        ))}

        {/* Road Network Junction Nodes */}
        {roadNodes.map((node) => (
          <CircleMarker
            key={node.id}
            center={[node.location.lat, node.location.lng]}
            radius={3}
            pathOptions={{
              color: '#38bdf8',
              weight: 1,
              fillColor: '#0ea5e9',
              fillOpacity: 0.55,
            }}
          />
        ))}

        {/* Road Network Base Corridors */}
        {roadEdges.map((edge) => {
          const a = nodeMap.get(edge.from);
          const b = nodeMap.get(edge.to);
          if (!a || !b) return null;
          return (
            <Polyline
              key={edge.id}
              positions={[
                [a.location.lat, a.location.lng],
                [b.location.lat, b.location.lng],
              ]}
              pathOptions={{
                color: edge.blocked ? '#ef4444' : '#334155',
                weight: edge.blocked ? 2.5 : 1.5,
                opacity: edge.blocked ? 0.65 : 0.45,
                dashArray: edge.blocked ? '4 6' : undefined,
              }}
            />
          );
        })}

        {/* GeoJSON Hazard / Flood Polygons */}
        {hazards
          .filter((h) => h.properties.active)
          .map((hazard) => {
            const ring = hazard.geometry.coordinates[0].map(
              ([lng, lat]) => [lat, lng] as [number, number]
            );
            const isFlood = hazard.properties.kind === 'FLASH_FLOOD';
            const fillColor = isFlood ? '#ef4444' : '#f59e0b';
            return (
              <Polygon
                key={hazard.properties.id}
                positions={ring}
                pathOptions={{
                  color: fillColor,
                  weight: 2,
                  fillColor,
                  fillOpacity: 0.28,
                }}
              >
                <Popup>
                  <div className="text-xs space-y-1 min-w-[200px]">
                    <div className="font-mono font-bold text-rose-400">
                      [{hazard.properties.kind}] {hazard.properties.name}
                    </div>
                    <div className="text-slate-300">
                      {hazard.properties.description}
                    </div>
                    <div className="font-mono text-[10px] text-amber-300">
                      Severity: {hazard.properties.severity} · {hazard.properties.sector}
                    </div>
                  </div>
                </Popup>
              </Polygon>
            );
          })}

        {/* Invalidated / Disrupted Routes (Dashed Red) */}
        {visibleDispatches.map((d) => {
          if (!d.invalidatedRoute) return null;
          return (
            <Polyline
              key={`${d.id}-invalid`}
              positions={d.invalidatedRoute.waypoints.map((w) => [w.lat, w.lng])}
              pathOptions={{
                color: '#ef4444',
                weight: 3.5,
                opacity: 0.85,
                dashArray: '8 8',
                className: 'aegis-route-blocked',
              }}
            >
              <Popup>
                <div className="text-xs font-mono space-y-1">
                  <div className="text-rose-400 font-bold">
                    INVALIDATED ROUTE ({d.invalidatedRoute.id})
                  </div>
                  <div className="text-slate-300">
                    Dispatch {d.id} ({d.vehicleCallsign}) blocked by{' '}
                    {d.invalidatedRoute.blockedByHazardId ?? 'ACTIVE HAZARD'}
                  </div>
                </div>
              </Popup>
            </Polyline>
          );
        })}

        {/* Active Safe Routes (Solid Green) */}
        {visibleDispatches.map((d) => {
          const isFailed = d.status === 'FAILED_BREAKDOWN' || d.status === 'HALTED_HAZARD';
          const isPending = d.status === 'PENDING_APPROVAL';
          return (
            <Polyline
              key={`${d.id}-active`}
              positions={d.route.waypoints.map((w) => [w.lat, w.lng])}
              pathOptions={{
                color: isFailed ? '#f97316' : isPending ? '#f59e0b' : '#10b981',
                weight: 4,
                opacity: isFailed ? 0.55 : 0.92,
                dashArray: isPending ? '6 6' : undefined,
              }}
            >
              <Popup>
                <div className="text-xs font-mono space-y-1 min-w-[200px]">
                  <div className="text-emerald-400 font-bold">
                    {d.id} · {d.route.id} ({d.status})
                  </div>
                  <div className="text-slate-200">
                    {d.vehicleCallsign}: {d.warehouseName} → {d.shelterName}
                  </div>
                  <div className="text-slate-400">
                    Distance: {d.route.distanceKm} km · ETA: {d.etaMinutes} min
                  </div>
                  <div className="text-cyan-300 text-[10px]">
                    Path: {d.route.nodeIds.join(' → ')}
                  </div>
                </div>
              </Popup>
            </Polyline>
          );
        })}

        {/* Regional Warehouses (Blue Pins) */}
        {warehouses.map((wh) => (
          <Marker
            key={wh.id}
            position={[wh.location.lat, wh.location.lng]}
            icon={makeWarehouseIcon(wh)}
          >
            <Popup>
              <div className="text-xs space-y-1.5 min-w-[210px]">
                <div className="font-mono font-bold text-cyan-300">
                  {wh.name}
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  {wh.kind} · {wh.id}
                </div>
                <div className="grid grid-cols-2 gap-1 pt-1 border-t border-slate-800 font-mono text-[11px]">
                  <span>Water: {wh.inventory.water}</span>
                  <span>Trauma: {wh.inventory.trauma_kits}</span>
                  <span>Rations: {wh.inventory.rations}</span>
                  <span>Gen/Fuel: {wh.inventory.fuel_generators}</span>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Relief Shelters (Red/Amber/Blue/Green Urgency Badges) */}
        {shelters.map((s) => (
          <Marker
            key={s.id}
            position={[s.location.lat, s.location.lng]}
            icon={makeShelterIcon(s)}
          >
            <Popup>
              <div className="text-xs space-y-1.5 min-w-[220px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-100">
                    {s.name}
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                    {s.urgency}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  Occupancy: {s.occupancy}/{s.capacity} · {s.sector}
                </div>
                <div className="pt-1 border-t border-slate-800 font-mono text-[11px] space-y-0.5">
                  <div className="text-amber-300 font-semibold">Remaining Deficit:</div>
                  <div>
                    Trauma Kits: {s.demand.trauma_kits} | Water: {s.demand.water}
                  </div>
                  <div>
                    Rations: {s.demand.rations} | Generators: {s.demand.fuel_generators}
                  </div>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Live Moving Delivery Vehicles */}
        {vehicles.map((v) => (
          <Marker
            key={v.id}
            position={[v.location.lat, v.location.lng]}
            icon={makeVehicleIcon(v)}
            zIndexOffset={500}
          >
            <Popup>
              <div className="text-xs space-y-1 min-w-[210px]">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-cyan-300">
                    {v.callsign} ({v.type})
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">
                    {v.status}
                  </span>
                </div>
                <div className="text-slate-300">{v.telemetryNote}</div>
                <div className="font-mono text-[10px] text-slate-400 pt-1 border-t border-slate-800">
                  Speed: {v.speedKmh} km/h · Fuel: {v.fuelPct}% · Cap: {v.capacityUnits}u
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* Tactical HUD Legend Overlay */}
      <div className="absolute bottom-3 left-3 z-[900] bg-obsidian-900/90 backdrop-blur border border-slate-700/80 rounded-lg px-3 py-2 text-[10px] font-mono text-slate-300 space-y-1.5 shadow-xl pointer-events-auto">
        <div className="text-[9px] uppercase tracking-widest text-slate-400 font-bold">
          Tactical Map Legend
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-cyan-700 border border-sky-400 inline-block" />
            <span>Warehouse / Hub</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-rose-700 border border-rose-400 inline-block" />
            <span>Critical Shelter</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-emerald-400 inline-block" />
            <span>Safe Active Route</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 border-t-2 border-dashed border-rose-500 inline-block" />
            <span>Blocked / Invalidated</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-rose-500/40 border border-rose-500 inline-block" />
            <span>Flood / Hazard Zone</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-900 border border-emerald-400 inline-block" />
            <span>Live Fleet Convoy</span>
          </div>
        </div>
      </div>
    </div>
  );
}
