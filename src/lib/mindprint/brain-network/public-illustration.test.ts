import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { countBrainLinks, publicBrainIllustration as graph } from './public-illustration';
import { BRAIN_MAX_NODES, BRAIN_NODES_PER_LAYER } from './layer-layout';

describe('public illustration privacy boundary', () => {
  it('contains no person identity or claimed citations', () => {
    expect(graph.name).toBe('');
    expect(graph.reportId).toBeUndefined();
    expect(graph.nodes.every(n => n.citations === 0)).toBe(true);
    expect(JSON.stringify(graph)).not.toMatch(/Joseph|Toney|%/);
  });
  it('imports no store, report or evidence modules', () => {
    const src = readFileSync('src/lib/mindprint/brain-network/public-illustration.ts', 'utf8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map(m => m[1]);
    expect(imports.every(i => ['./types', '../thinking-graph', './layer-layout'].includes(i))).toBe(true);
    expect(src).toMatch(/import type \{ ThinkingLayer \}/);
  });
  it('connects only authored public nodes with symmetric references', () => {
    for (const node of graph.nodes) for (const id of node.connections) {
      const target = graph.nodes.find(n => n.id === id);
      expect(target).toBeDefined();
      expect(target?.connections).toContain(node.id);
    }
  });
});

describe('public illustration density matches the report brain', () => {
  it('fills the report caps: 88 patterns + thinking core, 8 per domain', () => {
    expect(graph.nodes.length).toBe(BRAIN_MAX_NODES + 1);
    const perCategory = new Map<string, number>();
    for (const n of graph.nodes.slice(1)) perCategory.set(n.category, (perCategory.get(n.category) ?? 0) + 1);
    expect(perCategory.size).toBe(11);
    expect([...perCategory.values()].every(c => c === BRAIN_NODES_PER_LAYER)).toBe(true);
  });
  it('draws 500+ pattern connections, contextual paths capped at 4/node and 100 total', () => {
    expect(countBrainLinks(graph)).toBeGreaterThanOrEqual(500);
    const dashed = new Set<string>();
    for (const n of graph.nodes) {
      const ctx = Object.entries(n.connectionKinds ?? {}).filter(([, k]) => k === 'same_source');
      expect(ctx.length).toBeLessThanOrEqual(4);
      for (const [id] of ctx) dashed.add([n.id, id].sort().join('|'));
    }
    expect(dashed.size).toBeLessThanOrEqual(100);
  });
});
