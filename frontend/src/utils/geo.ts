import type { EdgeDto, NetworkDto, NodeDto } from '../types/api';

export interface GeoLocation {
  lat: number;
  lng: number;
  city: string;
}

// Canonical logistics hub coordinates across major Indian freight corridors
export const CANONICAL_HUBS: Record<string, GeoLocation> = {
  // Suppliers / Manufacturing
  'S1': { lat: 22.4707, lng: 70.0577, city: 'Jamnagar' },
  'S2': { lat: 18.5204, lng: 73.8567, city: 'Pune' },
  'S3-backup': { lat: 13.0827, lng: 80.2707, city: 'Chennai' },
  'S3': { lat: 13.0827, lng: 80.2707, city: 'Chennai' },
  'S4': { lat: 22.8046, lng: 86.2029, city: 'Jamshedpur' },
  'S5': { lat: 21.1702, lng: 72.8311, city: 'Surat' },
  'S6': { lat: 17.6868, lng: 83.2185, city: 'Visakhapatnam' },
  'S7': { lat: 23.0225, lng: 72.5714, city: 'Sanand (Ahmedabad)' },
  'S8': { lat: 28.4595, lng: 77.0266, city: 'Gurugram' },
  'S9': { lat: 12.7409, lng: 77.8253, city: 'Hosur' },
  'S10': { lat: 21.2514, lng: 81.6296, city: 'Raipur' },

  // Warehouses
  'W1': { lat: 21.1458, lng: 79.0882, city: 'Nagpur (Central Hub)' },
  'W2': { lat: 17.3850, lng: 78.4867, city: 'Hyderabad' },
  'W3': { lat: 22.7196, lng: 75.8577, city: 'Indore' },
  'W4': { lat: 23.2599, lng: 77.4126, city: 'Bhopal' },
  'W5': { lat: 25.4358, lng: 81.8463, city: 'Prayagraj' },
  'W6': { lat: 16.5062, lng: 80.6480, city: 'Vijayawada' },

  // Distribution Centers
  'D1': { lat: 12.9716, lng: 77.5946, city: 'Bangalore DC' },
  'D2': { lat: 19.0760, lng: 72.8777, city: 'Mumbai DC' },
  'D3': { lat: 28.7041, lng: 77.1025, city: 'Delhi NCR DC' },
  'D4': { lat: 22.5726, lng: 88.3639, city: 'Kolkata DC' },
  'D5': { lat: 26.9124, lng: 75.7873, city: 'Jaipur DC' },
  'D6': { lat: 20.2961, lng: 85.8245, city: 'Bhubaneswar DC' },

  // Customers
  'C1': { lat: 23.0225, lng: 72.5714, city: 'Ahmedabad' },
  'C2': { lat: 9.9312, lng: 76.2673, city: 'Kochi' },
  'C3': { lat: 11.0168, lng: 76.9558, city: 'Coimbatore' },
  'C4': { lat: 26.9124, lng: 75.7873, city: 'Jaipur' },
  'C5': { lat: 26.8467, lng: 80.9462, city: 'Lucknow' },
  'C6': { lat: 30.7333, lng: 76.7794, city: 'Chandigarh' },
  'C7': { lat: 25.5941, lng: 85.1376, city: 'Patna' },
  'C8': { lat: 19.8762, lng: 75.3433, city: 'Aurangabad' },
  'C9': { lat: 15.3647, lng: 75.1240, city: 'Hubli' },
  'C10': { lat: 12.2958, lng: 76.6394, city: 'Mysore' },
  'C11': { lat: 26.4499, lng: 80.3319, city: 'Kanpur' },
  'C12': { lat: 25.3176, lng: 82.9739, city: 'Varanasi' },
  'C13': { lat: 22.3072, lng: 73.1812, city: 'Vadodara' },
  'C14': { lat: 20.0063, lng: 73.7900, city: 'Nashik' },
  'C15': { lat: 9.9252, lng: 78.1198, city: 'Madurai' },
  'C16': { lat: 23.3441, lng: 85.3096, city: 'Ranchi' },
  'C17': { lat: 26.1445, lng: 91.7362, city: 'Guwahati' },
  'C18': { lat: 31.6340, lng: 74.8723, city: 'Amritsar' },
  'C19': { lat: 30.3165, lng: 78.0322, city: 'Dehradun' },
  'C20': { lat: 24.5854, lng: 73.7125, city: 'Udaipur' },
};

// Land-bounded Indian city pool so generated large networks (50-500 nodes) never land in the ocean
const INLAND_FALLBACK_CITIES: GeoLocation[] = [
  { lat: 28.6139, lng: 77.2090, city: 'New Delhi' },
  { lat: 26.9124, lng: 75.7873, city: 'Jaipur' },
  { lat: 26.8467, lng: 80.9462, city: 'Lucknow' },
  { lat: 25.5941, lng: 85.1376, city: 'Patna' },
  { lat: 23.2599, lng: 77.4126, city: 'Bhopal' },
  { lat: 22.7196, lng: 75.8577, city: 'Indore' },
  { lat: 21.1458, lng: 79.0882, city: 'Nagpur' },
  { lat: 21.2514, lng: 81.6296, city: 'Raipur' },
  { lat: 23.3441, lng: 85.3096, city: 'Ranchi' },
  { lat: 17.3850, lng: 78.4867, city: 'Hyderabad' },
  { lat: 12.9716, lng: 77.5946, city: 'Bengaluru' },
  { lat: 18.5204, lng: 73.8567, city: 'Pune' },
  { lat: 23.0225, lng: 72.5714, city: 'Ahmedabad' },
  { lat: 22.3072, lng: 73.1812, city: 'Vadodara' },
  { lat: 19.8762, lng: 75.3433, city: 'Aurangabad' },
  { lat: 15.3647, lng: 75.1240, city: 'Hubli' },
  { lat: 11.0168, lng: 76.9558, city: 'Coimbatore' },
  { lat: 12.2958, lng: 76.6394, city: 'Mysore' },
  { lat: 26.4499, lng: 80.3319, city: 'Kanpur' },
  { lat: 25.3176, lng: 82.9739, city: 'Varanasi' },
  { lat: 30.7333, lng: 76.7794, city: 'Chandigarh' },
  { lat: 27.1767, lng: 78.0081, city: 'Agra' },
  { lat: 26.2183, lng: 78.1828, city: 'Gwalior' },
  { lat: 23.1815, lng: 79.9864, city: 'Jabalpur' },
  { lat: 24.5854, lng: 73.7125, city: 'Udaipur' },
  { lat: 26.2389, lng: 73.0243, city: 'Jodhpur' },
  { lat: 22.8046, lng: 86.2029, city: 'Jamshedpur' },
  { lat: 20.2961, lng: 85.8245, city: 'Bhubaneswar' },
  { lat: 16.5062, lng: 80.6480, city: 'Vijayawada' },
  { lat: 17.6868, lng: 75.9064, city: 'Solapur' },
];

function getFallbackCoordinates(node: NodeDto, index: number): GeoLocation {
  const seed = (node.id * 17 + index * 31) % 1000;
  // Small inland jitter (~0.2 deg) keeps clustered nodes distinguishable without drifting into the ocean
  const jitterLat = ((seed % 40) - 20) * 0.012;
  const jitterLng = (((seed * 7) % 40) - 20) * 0.012;

  const base = INLAND_FALLBACK_CITIES[(node.id + index * 3) % INLAND_FALLBACK_CITIES.length];
  const roleLabel =
    node.type === 'supplier' || node.type === 'factory'
      ? 'Industrial Hub'
      : node.type === 'warehouse'
        ? 'Logistics Hub'
        : node.type === 'distribution_center'
          ? 'Fulfillment Hub'
          : 'Demand Center';

  return {
    lat: base.lat + jitterLat,
    lng: base.lng + jitterLng,
    city: `${node.name} (${base.city} · ${roleLabel})`,
  };
}

export function getNodeGeo(node: NodeDto, allNodes: NodeDto[]): GeoLocation {
  if (CANONICAL_HUBS[node.name]) {
    return CANONICAL_HUBS[node.name];
  }
  const sameType = allNodes.filter((n) => n.type === node.type);
  const index = sameType.findIndex((n) => n.id === node.id);
  return getFallbackCoordinates(node, Math.max(0, index));
}

/** Great-circle distance in kilometers between two coordinates */
export function haversineKm(a: GeoLocation, b: GeoLocation): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** Smooth curved geodesic arc points as an immediate offline/large-graph fallback */
export function curvedArcPoints(
  from: GeoLocation,
  to: GeoLocation,
  segments = 16,
  curveSign = 1,
): [number, number][] {
  const midLat = (from.lat + to.lat) / 2;
  const midLng = (from.lng + to.lng) / 2;
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  const dist = Math.hypot(dLat, dLng);
  if (dist < 1e-5) return [[from.lat, from.lng], [to.lat, to.lng]];

  // Slight perpendicular offset (~8% of chord length)
  const offset = dist * 0.08 * curveSign;
  const ctrlLat = midLat - (dLng / dist) * offset;
  const ctrlLng = midLng + (dLat / dist) * offset;

  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    const lat = inv * inv * from.lat + 2 * inv * t * ctrlLat + t * t * to.lat;
    const lng = inv * inv * from.lng + 2 * inv * t * ctrlLng + t * t * to.lng;
    pts.push([lat, lng]);
  }
  return pts;
}

const osrmCache = new Map<string, [number, number][]>();
const osrmInFlight = new Map<string, Promise<[number, number][] | null>>();

export function routeCacheKey(from: GeoLocation, to: GeoLocation): string {
  return `${from.lat.toFixed(3)},${from.lng.toFixed(3)}->${to.lat.toFixed(3)},${to.lng.toFixed(3)}`;
}

export function getCachedOsrmRoute(from: GeoLocation, to: GeoLocation): [number, number][] | undefined {
  return osrmCache.get(routeCacheKey(from, to));
}

/** Fetch real driving geometry from public OSRM API with caching and safe timeout fallback */
export async function fetchOsrmRoute(from: GeoLocation, to: GeoLocation): Promise<[number, number][] | null> {
  const key = routeCacheKey(from, to);
  const cached = osrmCache.get(key);
  if (cached) return cached;

  const existing = osrmInFlight.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=geojson`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const data = await res.json();
      const coords = data?.routes?.[0]?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return null;
      const latLngs: [number, number][] = coords.map((c: [number, number]) => [c[1], c[0]]);
      osrmCache.set(key, latLngs);
      return latLngs;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      osrmInFlight.delete(key);
    }
  })();

  osrmInFlight.set(key, promise);
  return promise;
}

export interface TracedJourney {
  targetNode: NodeDto;
  nodeIds: Set<number>;
  edgeIds: Set<number>;
  stages: { from: NodeDto; to: NodeDto; edge: EdgeDto }[];
  totalTransitHours: number;
  totalCostPerUnit: number;
}

/** Recursively backtraces or forward-traces all active shipments (flow > 0) passing through a given node */
export function traceNodeJourney(startNode: NodeDto, network: NetworkDto): TracedJourney {
  const nodeMap = new Map(network.nodes.map((n) => [n.id, n]));
  const nodeIds = new Set<number>([startNode.id]);
  const edgeIds = new Set<number>();
  const stages: { from: NodeDto; to: NodeDto; edge: EdgeDto }[] = [];
  let totalTransitHours = 0;
  let totalCostPerUnit = 0;

  // 1. Backward trace (incoming flow for customers and intermediaries)
  const backQueue = [startNode.id];
  const visitedBack = new Set<number>([startNode.id]);

  while (backQueue.length > 0) {
    const currId = backQueue.shift()!;
    const incomingEdges = network.edges.filter((e) => e.to === currId && (e.flow ?? 0) > 0);
    for (const e of incomingEdges) {
      if (!edgeIds.has(e.id)) {
        edgeIds.add(e.id);
        const fromNode = nodeMap.get(e.from);
        const toNode = nodeMap.get(e.to);
        if (fromNode && toNode) {
          stages.unshift({ from: fromNode, to: toNode, edge: e });
          totalTransitHours += e.transitTime;
          totalCostPerUnit += e.costPerUnit;
        }
      }
      if (!visitedBack.has(e.from)) {
        visitedBack.add(e.from);
        nodeIds.add(e.from);
        backQueue.push(e.from);
      }
    }
  }

  // 2. Forward trace (outgoing flow if starting at a supplier / warehouse)
  const forwardQueue = [startNode.id];
  const visitedFwd = new Set<number>([startNode.id]);

  while (forwardQueue.length > 0) {
    const currId = forwardQueue.shift()!;
    const outgoingEdges = network.edges.filter((e) => e.from === currId && (e.flow ?? 0) > 0);
    for (const e of outgoingEdges) {
      if (!edgeIds.has(e.id)) {
        edgeIds.add(e.id);
        const fromNode = nodeMap.get(e.from);
        const toNode = nodeMap.get(e.to);
        if (fromNode && toNode) {
          stages.push({ from: fromNode, to: toNode, edge: e });
          totalTransitHours += e.transitTime;
          totalCostPerUnit += e.costPerUnit;
        }
      }
      if (!visitedFwd.has(e.to)) {
        visitedFwd.add(e.to);
        nodeIds.add(e.to);
        forwardQueue.push(e.to);
      }
    }
  }

  return {
    targetNode: startNode,
    nodeIds,
    edgeIds,
    stages,
    totalTransitHours,
    totalCostPerUnit,
  };
}
