import { describe, expect, it } from 'vitest';
import { publicBrainIllustration as graph } from './public-illustration';

describe('public illustration privacy boundary', () => {
  it('contains no person identity or claimed citations', () => {
    expect(graph.name).toBe('');
    expect(graph.reportId).toBeUndefined();
    // The public stencil deliberately contains eight primary domains and 240
    // descriptive secondary concepts. Keep the dense brain without claims about
    // any real person.
    expect(graph.nodes.length).toBeGreaterThanOrEqual(248);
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