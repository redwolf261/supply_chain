import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { EdgeDto, NetworkDto, NodeDto } from '../types/api';
import type { Highlight } from '../hooks/useApp';
import type { Selection } from './NetworkGraph';
import { NODE_TYPE_COLOR, NODE_TYPE_LETTER } from '../utils/colors';
import { percent, titleCase } from '../utils/format';
import { BOTTLENECK_UTILISATION } from './NetworkGraph';
import {
  curvedArcPoints,
  fetchOsrmRoute,
  getCachedOsrmRoute,
  getNodeGeo,
  haversineKm,
  routeCacheKey,
  traceNodeJourney,
  type GeoLocation,
  type TracedJourney,
} from '../utils/geo';

export { CANONICAL_HUBS, getNodeGeo, traceNodeJourney, type GeoLocation, type TracedJourney } from '../utils/geo';

function createCustomIcon(node: NodeDto, isSelected: boolean, isHighlighted: boolean, isTraced: boolean) {
  const color = NODE_TYPE_COLOR[node.type];
  const letter = NODE_TYPE_LETTER[node.type];
  const isFailed = !node.active;
  const isBackup = node.isBackup;
  const unmet = node.type === 'customer' ? Math.round(node.unmetDemand ?? 0) : 0;
  const size = isSelected || isHighlighted || isTraced ? 38 : 30;

  const html = `
    <div style="
      position: relative;
      width: ${size}px;
      height: ${size}px;
      border-radius: 50%;
      background: ${isFailed ? 'var(--bad, #dc2626)' : color};
      border: 3px solid ${isTraced ? '#fbbf24' : isSelected ? '#f59e0b' : isHighlighted ? '#38bdf8' : '#ffffff'};
      box-shadow: ${isTraced ? '0 0 14px rgba(251, 191, 36, 0.85)' : '0 4px 12px rgba(0,0,0,0.35)'};
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-weight: 700;
      font-size: ${size * 0.42}px;
      font-family: ui-sans-serif, system-ui, sans-serif;
      cursor: pointer;
      transition: transform 0.15s ease;
      ${isBackup && !node.active ? 'border-style: dashed; opacity: 0.75;' : ''}
    ">
      ${letter}
      ${isFailed ? `<div style="position: absolute; top: -4px; right: -4px; background: #991b1b; color: white; border-radius: 50%; width: 14px; height: 14px; font-size: 10px; display: grid; place-items: center;">✕</div>` : ''}
      ${unmet > 0 ? `<div style="position: absolute; top: -6px; left: -10px; background: #dc2626; color: white; border: 1.5px solid #fff; border-radius: 999px; padding: 0 5px; height: 15px; font-size: 9px; font-weight: 800; display: flex; align-items: center; white-space: nowrap; box-shadow: 0 2px 6px rgba(0,0,0,0.4);">!${unmet}</div>` : ''}
      <div style="
        position: absolute;
        bottom: ${node.meta ? '-28px' : '-18px'};
        left: 50%;
        transform: translateX(-50%);
        background: rgba(15, 23, 42, 0.88);
        color: #f8fafc;
        padding: 1px 6px;
        border-radius: 4px;
        font-size: 10px;
        white-space: nowrap;
        pointer-events: none;
        border: 1px solid rgba(255,255,255,0.15);
        text-align: center;
        line-height: 1.25;
      ">
        <div>${node.name}</div>
        ${node.meta ? `<div style="font-size: 9px; color: #93c5fd;">${node.meta}</div>` : ''}
      </div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-geo-node-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function MapAutoBounds({ nodes, fitKey }: { nodes: NodeDto[]; fitKey?: string }) {
  const map = useMap();
  const lastSigRef = useRef<string>('');
  const nodeIdsSig = useMemo(() => nodes.map((n) => n.id).sort((a, b) => a - b).join(','), [nodes]);
  const sig = fitKey ? `${fitKey}::${nodeIdsSig}` : nodeIdsSig;

  useEffect(() => {
    if (nodes.length === 0 || sig === lastSigRef.current) return;
    lastSigRef.current = sig;
    const bounds = L.latLngBounds(
      nodes.map((n) => {
        const geo = getNodeGeo(n, nodes);
        return [geo.lat, geo.lng];
      }),
    );
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 8 });
  }, [map, nodes, sig]);

  return null;
}

interface ParticleRoute {
  edge: EdgeDto;
  points: [number, number][];
  color: string;
  speed: number;
  count: number;
}

/** Smooth HTML5 Canvas overlay animating directional cargo particles along route polylines */
function CargoParticleLayer({ routes, enabled }: { routes: ParticleRoute[]; enabled: boolean }) {
  const map = useMap();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const routesRef = useRef(routes);
  routesRef.current = routes;

  useMapEvents({
    move: () => {
      // Canvas reads latLngToContainerPoint every frame, so pan/zoom stays synced automatically
    },
    zoom: () => {},
  });

  useEffect(() => {
    const container = map.getContainer();
    const canvas = document.createElement('canvas');
    canvas.style.position = 'absolute';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '450';
    container.appendChild(canvas);
    canvasRef.current = canvas;

    return () => {
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      canvasRef.current = null;
    };
  }, [map]);

  useEffect(() => {
    if (!enabled) {
      const c = canvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        ctx?.clearRect(0, 0, c.width, c.height);
      }
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const size = map.getSize();
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(size.x * dpr) || canvas.height !== Math.round(size.y * dpr)) {
        canvas.width = Math.round(size.x * dpr);
        canvas.height = Math.round(size.y * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);

      const elapsedSec = (now - start) / 1000;

      for (const route of routesRef.current) {
        if (route.points.length < 2 || route.count <= 0) continue;

        const screenPts = route.points.map(([lat, lng]) => map.latLngToContainerPoint([lat, lng]));
        const segLens: number[] = [];
        let totalLen = 0;
        for (let i = 0; i < screenPts.length - 1; i++) {
          const len = Math.hypot(screenPts[i + 1].x - screenPts[i].x, screenPts[i + 1].y - screenPts[i].y);
          segLens.push(len);
          totalLen += len;
        }
        if (totalLen < 4) continue;

        for (let p = 0; p < route.count; p++) {
          const t = (elapsedSec * route.speed + p / route.count) % 1;
          let targetDist = t * totalLen;
          let idx = 0;
          while (idx < segLens.length - 1 && targetDist > segLens[idx]) {
            targetDist -= segLens[idx];
            idx++;
          }
          const segLen = segLens[idx] || 1;
          const frac = targetDist / segLen;
          const x = screenPts[idx].x + (screenPts[idx + 1].x - screenPts[idx].x) * frac;
          const y = screenPts[idx].y + (screenPts[idx + 1].y - screenPts[idx].y) * frac;

          ctx.beginPath();
          ctx.arc(x, y, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = route.color;
          ctx.shadowColor = route.color;
          ctx.shadowBlur = 6;
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [map, enabled]);

  return null;
}

export function GeographicMap({
  network,
  selected,
  onSelect,
  highlight,
  onApplyEvent,
  busy = false,
  fitKey,
  height = 620,
}: {
  network: NetworkDto;
  selected?: Selection;
  onSelect?: (sel: Selection) => void;
  highlight?: Highlight;
  onApplyEvent?: (event: Record<string, unknown>) => void;
  busy?: boolean;
  fitKey?: string;
  height?: number | string;
}) {
  const nodeMap = useMemo(() => new Map(network.nodes.map((n) => [n.id, n])), [network.nodes]);
  const [tracedJourney, setTracedJourney] = useState<TracedJourney | null>(null);
  const [useRoadGeometry, setUseRoadGeometry] = useState(true);
  const [showParticles, setShowParticles] = useState(true);
  const [osrmVersion, setOsrmVersion] = useState(0);

  const geoCoordinates = useMemo(() => {
    const coords = new Map<number, GeoLocation>();
    network.nodes.forEach((n) => {
      coords.set(n.id, getNodeGeo(n, network.nodes));
    });
    return coords;
  }, [network.nodes]);

  // Fetch cached OSRM road geometry for manageable networks (<= 60 edges)
  useEffect(() => {
    if (!useRoadGeometry || network.edges.length > 60) return;
    let cancelled = false;
    const missing: { from: GeoLocation; to: GeoLocation }[] = [];

    for (const edge of network.edges) {
      const fromGeo = geoCoordinates.get(edge.from);
      const toGeo = geoCoordinates.get(edge.to);
      if (fromGeo && toGeo && !getCachedOsrmRoute(fromGeo, toGeo)) {
        missing.push({ from: fromGeo, to: toGeo });
      }
    }
    if (missing.length === 0) return;

    // Batch fetch with small concurrency
    (async () => {
      const batchSize = 6;
      for (let i = 0; i < missing.length; i += batchSize) {
        if (cancelled) return;
        await Promise.all(missing.slice(i, i + batchSize).map((m) => fetchOsrmRoute(m.from, m.to)));
        if (!cancelled) setOsrmVersion((v) => v + 1);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [useRoadGeometry, network.edges, geoCoordinates]);

  const edgeGeometries = useMemo(() => {
    const map = new Map<number, [number, number][]>();
    network.edges.forEach((edge, idx) => {
      const fromGeo = geoCoordinates.get(edge.from);
      const toGeo = geoCoordinates.get(edge.to);
      if (!fromGeo || !toGeo) return;

      const cached = useRoadGeometry ? getCachedOsrmRoute(fromGeo, toGeo) : undefined;
      if (cached) {
        map.set(edge.id, cached);
      } else {
        map.set(edge.id, curvedArcPoints(fromGeo, toGeo, 14, idx % 2 === 0 ? 1 : -1));
      }
    });
    // osrmVersion triggers recompute as road geometries arrive
    void osrmVersion;
    return map;
  }, [network.edges, geoCoordinates, useRoadGeometry, osrmVersion]);

  const maxFlow = useMemo(
    () => Math.max(1, ...network.edges.map((e) => e.flow ?? 0)),
    [network.edges],
  );

  const particleRoutes = useMemo<ParticleRoute[]>(() => {
    const routes: ParticleRoute[] = [];
    for (const edge of network.edges) {
      const flow = edge.flow ?? 0;
      if (!edge.usable || flow <= 0) continue;
      const points = edgeGeometries.get(edge.id);
      if (!points) continue;

      const util = edge.utilisation ?? 0;
      const isTraced = tracedJourney?.edgeIds.has(edge.id) ?? false;
      const isBottleneck = util >= BOTTLENECK_UTILISATION;
      const color = isTraced ? '#fbbf24' : isBottleneck ? '#f97316' : '#38bdf8';

      // Speed inversely proportional to transitTime; density proportional to flow
      const speed = Math.min(0.65, Math.max(0.14, 1.2 / Math.max(1, edge.transitTime)));
      const count = isTraced
        ? Math.max(3, Math.min(6, Math.ceil((flow / maxFlow) * 5)))
        : Math.max(1, Math.min(4, Math.ceil((flow / maxFlow) * 4)));

      routes.push({ edge, points, color, speed, count });
    }
    return routes;
  }, [network.edges, edgeGeometries, tracedJourney, maxFlow]);

  const handleTraceNode = (node: NodeDto) => {
    const journey = traceNodeJourney(node, network);
    setTracedJourney(journey);
    onSelect?.({ kind: 'node', id: node.id });
  };

  const handleClearJourney = () => {
    setTracedJourney(null);
  };

  const hlEdges = highlight?.edgeIds ?? [];
  const hlNodes = highlight?.nodeIds ?? [];
  const dimOthers = highlight?.dimOthers ?? false;

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', height, minHeight: 420, position: 'relative' }}>
      {/* Map Control Overlay Header */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          right: 12,
          zIndex: 1000,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'rgba(15, 23, 42, 0.90)',
          backdropFilter: 'blur(10px)',
          padding: '8px 14px',
          borderRadius: 8,
          border: '1px solid rgba(255,255,255,0.18)',
          color: 'white',
          fontSize: 12,
          boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontWeight: 700, color: '#38bdf8' }}>🗺️ Geographic Freight Corridor Map</span>
          <span className="pill" style={{ background: '#1e293b', color: '#94a3b8', fontSize: 11 }}>
            {useRoadGeometry && network.edges.length <= 60 ? 'OSRM Road Corridors' : 'OpenStreetMap Corridors'}
          </span>
          {tracedJourney && (
            <span className="pill warn" style={{ fontSize: 11 }}>
              Tracing: {tracedJourney.targetNode.name}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {tracedJourney && (
            <button className="btn small" onClick={handleClearJourney}>
              ✕ Reset Full View
            </button>
          )}
          <button
            className={`btn small ${showParticles ? 'primary' : ''}`}
            onClick={() => setShowParticles((v) => !v)}
            title="Toggle animated directional cargo particles"
          >
            {showParticles ? '✨ Particles On' : '✨ Particles Off'}
          </button>
          {network.edges.length <= 60 && (
            <button
              className={`btn small ${useRoadGeometry ? 'primary' : ''}`}
              onClick={() => setUseRoadGeometry((v) => !v)}
              title="Switch between real OSRM highway polylines and curved geodesic arcs"
            >
              {useRoadGeometry ? '🛣️ Highway Paths' : '⌒ Geodesic Arcs'}
            </button>
          )}
        </div>
      </div>

      <MapContainer
        center={[21.0, 78.0]}
        zoom={5}
        style={{ height: '100%', width: '100%', background: '#0b1120' }}
        scrollWheelZoom={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <MapAutoBounds nodes={network.nodes} fitKey={fitKey} />
        <CargoParticleLayer routes={particleRoutes} enabled={showParticles} />

        {/* Draw Routes (Edges) */}
        {network.edges.map((edge) => {
          const fromNode = nodeMap.get(edge.from);
          const toNode = nodeMap.get(edge.to);
          if (!fromNode || !toNode) return null;

          const fromGeo = geoCoordinates.get(fromNode.id);
          const toGeo = geoCoordinates.get(toNode.id);
          if (!fromGeo || !toGeo) return null;

          const positions = edgeGeometries.get(edge.id) ?? [
            [fromGeo.lat, fromGeo.lng],
            [toGeo.lat, toGeo.lng],
          ];
          const km = haversineKm(fromGeo, toGeo);

          const isSelected = selected?.kind === 'edge' && selected.id === edge.id;
          const isHl = hlEdges.includes(edge.id);
          const isTraced = tracedJourney?.edgeIds.has(edge.id);
          const isDim = (tracedJourney && !isTraced) || (hlEdges.length > 0 && !isHl && dimOthers);
          const util = edge.utilisation ?? 0;
          const flow = edge.flow ?? 0;
          const isBottleneck = edge.usable && flow > 0 && util >= BOTTLENECK_UTILISATION;

          let color = '#64748b';
          let weight = Math.max(2, Math.min(7, 2 + util * 5));
          let dashArray: string | undefined = undefined;
          let className = '';

          if (!edge.usable) {
            color = '#ef4444';
            dashArray = '6, 8';
            weight = 2.5;
          } else if (flow === 0) {
            color = '#94a3b8';
            dashArray = '3, 6';
          } else if (isTraced) {
            color = '#fbbf24';
            weight = Math.max(weight + 3, 6.5);
            className = 'cargo-flow-traced';
          } else if (isHl) {
            color = '#38bdf8';
            weight = Math.max(weight, 6);
            className = 'cargo-flow-active';
          } else if (isBottleneck) {
            color = '#f97316';
            className = 'cargo-flow-bottleneck';
          } else if (flow > 0) {
            color = '#3b82f6';
            className = 'cargo-flow-active';
          }

          if (isSelected) {
            weight += 2;
            color = '#e11d48';
          }

          return (
            <Polyline
              key={`${edge.id}-${routeCacheKey(fromGeo, toGeo)}`}
              positions={positions}
              pathOptions={{
                color,
                weight,
                dashArray,
                opacity: isDim ? 0.15 : 0.92,
                className,
              }}
              eventHandlers={{
                click: () => onSelect?.({ kind: 'edge', id: edge.id }),
              }}
            >
              <Tooltip sticky>
                <div>
                  <strong>{fromGeo.city} → {toGeo.city}</strong> (Route #{edge.id} · ~{km} km)<br />
                  Flow: <b>{flow} / {edge.capacity}</b> units ({percent(util)} utilised)<br />
                  {edge.inTransit !== undefined && <>In transit: <b>{edge.inTransit}</b> units<br /></>}
                  Transit: {edge.transitTime} hours · Cost: ${edge.costPerUnit}/unit<br />
                  Status: {edge.active ? (edge.usable ? 'Operating' : 'Blocked') : 'FAILED'}
                  {isBottleneck && <span style={{ color: '#f97316', fontWeight: 600 }}> ▲ Bottleneck</span>}
                </div>
              </Tooltip>

              <Popup>
                <div style={{ minWidth: 220, fontSize: 12 }}>
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>
                    Route #{edge.id}: {fromNode.name} → {toNode.name}
                  </div>
                  <div style={{ color: '#475569', marginBottom: 6 }}>
                    {fromGeo.city} to {toGeo.city} (~{km} km)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px', marginBottom: 10 }}>
                    <span>Flow:</span> <strong>{flow} / {edge.capacity}</strong>
                    <span>Transit:</span> <strong>{edge.transitTime} hrs</strong>
                    <span>Cost:</span> <strong>${edge.costPerUnit}/unit</strong>
                    <span>Status:</span> <strong>{edge.usable ? 'Active' : 'Severed'}</strong>
                  </div>

                  {onApplyEvent && (
                    <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {edge.usable ? (
                        <>
                          <button
                            className="btn danger small"
                            disabled={busy}
                            onClick={() => onApplyEvent({ type: 'route_failure', edge: edge.id })}
                          >
                            ✕ Sever Highway Corridor
                          </button>
                          <button
                            className="btn small"
                            disabled={busy}
                            onClick={() => onApplyEvent({ type: 'capacity_reduction', edge: edge.id, percentRemaining: 50 })}
                          >
                            ▼ Throttle Capacity 50%
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn primary small"
                          disabled={busy}
                          onClick={() => onApplyEvent({ type: 'restore_route', edge: edge.id })}
                        >
                          ✓ Reopen Corridor
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </Popup>
            </Polyline>
          );
        })}

        {/* Draw Facility Nodes */}
        {network.nodes.map((node) => {
          const geo = geoCoordinates.get(node.id);
          if (!geo) return null;

          const isSelected = selected?.kind === 'node' && selected.id === node.id;
          const isHl = hlNodes.includes(node.id);
          const isTraced = tracedJourney?.nodeIds.has(node.id) ?? false;
          const isDim = tracedJourney && !isTraced;

          return (
            <Marker
              key={node.id}
              position={[geo.lat, geo.lng]}
              opacity={isDim ? 0.2 : 1}
              icon={createCustomIcon(node, isSelected, isHl, isTraced)}
              eventHandlers={{
                click: () => onSelect?.({ kind: 'node', id: node.id }),
              }}
            >
              <Popup>
                <div style={{ minWidth: 215, fontSize: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 2 }}>
                    {node.name} · {geo.city}
                  </div>
                  <div style={{ color: '#64748b', marginBottom: 8 }}>
                    {titleCase(node.type)} {node.isBackup ? '(Backup Reserve)' : ''}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px', marginBottom: 10 }}>
                    <span>Status:</span> <strong>{node.active ? 'Active' : 'FAILED / IDLE'}</strong>
                    {node.type === 'customer' ? (
                      <>
                        <span>Demand:</span> <strong>{node.demand}</strong>
                        <span>Unmet:</span> <strong style={{ color: (node.unmetDemand ?? 0) > 0 ? '#dc2626' : 'inherit' }}>{node.unmetDemand ?? 0}</strong>
                      </>
                    ) : (
                      <>
                        <span>Supply Cap:</span> <strong>{node.supply}</strong>
                        <span>Stock:</span> <strong>{node.inventory}</strong>
                      </>
                    )}
                  </div>

                  <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <button
                      className="btn small"
                      style={{ background: '#0284c7', color: 'white' }}
                      onClick={() => handleTraceNode(node)}
                    >
                      🔍 Trace Delivery Corridors
                    </button>

                    {onApplyEvent && (
                      <>
                        {node.active && node.type !== 'customer' && (
                          <button
                            className="btn danger small"
                            disabled={busy}
                            onClick={() => onApplyEvent({ type: node.type === 'supplier' ? 'supplier_failure' : 'node_failure', node: node.name })}
                          >
                            ⚡ Shut Down Facility
                          </button>
                        )}
                        {!node.active && !node.isBackup && (
                          <button
                            className="btn primary small"
                            disabled={busy}
                            onClick={() => onApplyEvent({ type: 'restore_node', node: node.name })}
                          >
                            ✓ Restore Facility
                          </button>
                        )}
                        {node.type === 'customer' && (
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              className="btn small"
                              disabled={busy}
                              onClick={() => onApplyEvent({ type: 'demand_spike', node: node.name, percentIncrease: 50 })}
                            >
                              ▲ Spike +50%
                            </button>
                            <button
                              className="btn small"
                              disabled={busy}
                              onClick={() => onApplyEvent({ type: 'demand_spike', node: node.name, percentIncrease: 100 })}
                            >
                              ▲ Spike +100%
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* End-to-End Traced Journey HUD */}
      {tracedJourney && (
        <div className="journey-hud">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, color: '#fbbf24', fontSize: 13 }}>
              📍 Traced Delivery Journey for {tracedJourney.targetNode.name}
            </span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="pill good" style={{ fontSize: 11 }}>
                Transit Lead Time: {tracedJourney.totalTransitHours} hrs
              </span>
              <span className="pill" style={{ background: '#1e293b', color: '#f8fafc', fontSize: 11 }}>
                Freight Cost: ${tracedJourney.totalCostPerUnit}/unit
              </span>
              <button className="btn small" onClick={handleClearJourney} style={{ padding: '2px 8px', fontSize: 11 }}>
                ✕ Clear
              </button>
            </div>
          </div>

          <div className="journey-stages">
            {tracedJourney.stages.length === 0 ? (
              <span className="faint">No active incoming or outgoing flow connected to this facility currently.</span>
            ) : (
              tracedJourney.stages.map((st, i) => (
                <div key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span className="journey-stage-node" style={{ borderLeft: `3px solid ${NODE_TYPE_COLOR[st.from.type]}` }}>
                    {st.from.name}
                  </span>
                  <span className="journey-stage-arrow">
                    ──({st.edge.flow} units · {st.edge.transitTime}h)──▶
                  </span>
                  {i === tracedJourney.stages.length - 1 && (
                    <span className="journey-stage-node" style={{ borderLeft: `3px solid ${NODE_TYPE_COLOR[st.to.type]}` }}>
                      {st.to.name}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
