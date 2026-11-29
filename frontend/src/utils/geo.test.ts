import { describe, expect, it } from 'vitest';
import type { EdgeDto, NetworkDto, NodeDto } from '../types/api';
import { CANONICAL_HUBS, curvedArcPoints, getNodeGeo, haversineKm, traceNodeJourney } from './geo';

function makeNode(id: number, name: string, type: NodeDto['type']): NodeDto {
  return {
    id,
    name,
    type,
    supply: type === 'supplier' ? 100 : 0,
    demand: type === 'customer' ? 50 : 0,
    inventory: 0,
    isBackup: false,
    activationCost: 0,
    unitPurchaseCost: 1,
    shortagePenaltyPerUnit: 10,
    active: true,
  };
}

function makeEdge(id: number, from: number, to: number, flow: number, transitTime = 12, costPerUnit = 5): EdgeDto {
  return {
    id,
    from,
    to,
    fromName: `N${from}`,
    toName: `N${to}`,
    baseCapacity: 100,
    capacity: 100,
    costPerUnit,
    transitTime,
    reopenCost: 0,
    active: true,
    usable: true,
    flow,
    utilisation: flow / 100,
  };
}

describe('geo utilities', () => {
  it('resolves canonical hubs directly by name', () => {
    const s1 = makeNode(1, 'S1', 'supplier');
    const geo = getNodeGeo(s1, [s1]);
    expect(geo).toEqual(CANONICAL_HUBS['S1']);
    expect(geo.city).toBe('Jamnagar');
  });

  it('places fallback nodes strictly inside mainland India bounds even for large networks', () => {
    const nodes: NodeDto[] = Array.from({ length: 120 }, (_, i) =>
      makeNode(i + 1, `GEN_${i + 1}`, i % 2 === 0 ? 'customer' : 'warehouse'),
    );
    for (const node of nodes) {
      const geo = getNodeGeo(node, nodes);
      expect(geo.lat).toBeGreaterThanOrEqual(8.0);
      expect(geo.lat).toBeLessThanOrEqual(35.0);
      expect(geo.lng).toBeGreaterThanOrEqual(68.0);
      expect(geo.lng).toBeLessThanOrEqual(92.0);
    }
  });

  it('computes realistic haversine distance in km between Indian hubs', () => {
    const mumbai = CANONICAL_HUBS['D2'];
    const pune = CANONICAL_HUBS['S2'];
    const km = haversineKm(mumbai, pune);
    expect(km).toBeGreaterThan(100);
    expect(km).toBeLessThan(160);
  });

  it('generates smooth curved arc points between hubs', () => {
    const pts = curvedArcPoints(CANONICAL_HUBS['S1'], CANONICAL_HUBS['W1'], 10);
    expect(pts).toHaveLength(11);
    expect(pts[0]).toEqual([CANONICAL_HUBS['S1'].lat, CANONICAL_HUBS['S1'].lng]);
    expect(pts[10]).toEqual([CANONICAL_HUBS['W1'].lat, CANONICAL_HUBS['W1'].lng]);
  });

  it('traces active upstream and downstream flow while ignoring zero-flow edges', () => {
    const s1 = makeNode(1, 'S1', 'supplier');
    const s2 = makeNode(2, 'S2', 'supplier');
    const w1 = makeNode(3, 'W1', 'warehouse');
    const c1 = makeNode(4, 'C1', 'customer');

    const network: NetworkDto = {
      nodes: [s1, s2, w1, c1],
      edges: [
        makeEdge(10, 1, 3, 40, 14, 6), // active S1 -> W1
        makeEdge(11, 2, 3, 0, 10, 4),  // idle S2 -> W1 (must be ignored)
        makeEdge(12, 3, 4, 40, 8, 3),  // active W1 -> C1
      ],
    };

    const journey = traceNodeJourney(c1, network);
    expect(journey.nodeIds.has(1)).toBe(true);
    expect(journey.nodeIds.has(3)).toBe(true);
    expect(journey.nodeIds.has(4)).toBe(true);
    expect(journey.nodeIds.has(2)).toBe(false);
    expect(journey.edgeIds.has(10)).toBe(true);
    expect(journey.edgeIds.has(12)).toBe(true);
    expect(journey.edgeIds.has(11)).toBe(false);
    expect(journey.totalTransitHours).toBe(22);
    expect(journey.totalCostPerUnit).toBe(9);
  });
});
