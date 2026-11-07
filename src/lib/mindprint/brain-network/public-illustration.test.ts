import { describe, expect, it } from 'vitest';
import { publicBrainIllustration as graph } from './public-illustration';

describe('public illustration privacy boundary', () => {
  it('contains no person identity or claimed citations', () => {
    expect(graph.name).toBe('');
    expect(graph.reportId).toBeUndefined();
    expect(graph.nodes.length).toBe(8);
    expect(graph.nodes.every(n => n.citations === 0)).toBe(true);
  });
  it('connects only authored public nodes with symmetric references', () => {
    for (const node of graph.nodes) for (const id of node.connections) {
      const target = graph.nodes.find(n => n.id === id);
      expect(target).toBeDefined();
      expect(target?.connections).toContain(node.id);
    }
  });
});