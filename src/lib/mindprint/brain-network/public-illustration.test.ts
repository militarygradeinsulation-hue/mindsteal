import { describe, expect, it } from 'vitest';
import { publicBrainIllustration as graph } from './public-illustration';

describe('public illustration privacy boundary', () => {
  it('contains no person identity or claimed citations', () => {
    expect(graph.name).toBe('');
    expect(graph.reportId).toBeUndefined();
    // Keep a readable 48-node public graph, not 248 overlapping labels.
    expect(graph.nodes).toHaveLength(48);
    expect(new Set(graph.nodes.map(n => n.label.toLowerCase())) .size).toBe(graph.nodes.length);
    expect(graph.nodes.filter(n => n.significance === 'Core' || n.significance === 'High')).toHaveLength(8);
    expect(graph.nodes.every(n => n.citations === 0)).toBe(true);
  });
  it('connects only authored public nodes with meaningful, valid references', () => {
    const ids = new Set(graph.nodes.map(n => n.id));
    expect(ids.size).toBe(graph.nodes.length);
    for (const node of graph.nodes) {
      expect(node.connections.length).toBeGreaterThanOrEqual(5);
      for (const id of node.connections) {
        expect(ids.has(id)).toBe(true);
        expect(id).not.toBe(node.id);
      }
    }
  });
});