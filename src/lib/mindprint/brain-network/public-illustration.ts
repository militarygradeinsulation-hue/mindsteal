import type { MindprintProfile, CategoryType } from './types';

const lenses: { id: string; label: string; category: CategoryType; links: string[] }[] = [
  { id: 'communication', label: 'Communication', category: 'Communication', links: ['framing', 'trust'] },
  { id: 'framing', label: 'Framing', category: 'How they think', links: ['communication', 'decisions'] },
  { id: 'decisions', label: 'Decisions', category: 'Decisions', links: ['framing', 'proof', 'change'] },
  { id: 'proof', label: 'Evidence', category: 'Proof preferences', links: ['decisions', 'context'] },
  { id: 'trust', label: 'Trust', category: 'Trust', links: ['communication', 'context'] },
  { id: 'context', label: 'Context', category: 'How they think', links: ['proof', 'trust', 'priorities'] },
  { id: 'change', label: 'Change', category: 'Risk & change', links: ['decisions', 'priorities'] },
  { id: 'priorities', label: 'Priorities', category: 'Expressed drivers', links: ['context', 'change'] },
];

const EXTRA_NODE_COUNT = 240;
const extraIds = Array.from({ length: EXTRA_NODE_COUNT }, (_, i) => `signal-${i}`);

// Deterministic, anonymous visual structure. These points and edges are illustrative,
// not extracted from Joseph Toney's report or anyone else's personal evidence.
const extraNodes = extraIds.map((id, i) => {
  const lens = lenses[i % lenses.length];
  const angle = i * Math.PI * (3 - Math.sqrt(5));
  const height = 1 - 2 * (i + .5) / EXTRA_NODE_COUNT;
  const radius = Math.sqrt(1 - height * height);
  const hemisphere = i % 2 === 0 ? -1 : 1;
  const fold = 1 + .09 * Math.sin(angle * 7 + height * 12);
  const x = Math.cos(angle) * radius * 1.55 * fold;
  const y = height * 1.1 * fold;
  const z = hemisphere * (.35 + Math.abs(Math.sin(angle)) * radius * .65);
  const neighbors = [
    extraIds[(i + 1) % EXTRA_NODE_COUNT],
    extraIds[(i + 5) % EXTRA_NODE_COUNT],
    extraIds[(i + 13) % EXTRA_NODE_COUNT],
    extraIds[(i + 29) % EXTRA_NODE_COUNT],
    lenses[i % lenses.length].id,
  ];
  return {
    id, label: `Signal ${i + 1}`, category: lens.category,
    x, y, z, significance: 'Low' as const,
    description: 'Illustrative network connection, not a personal finding.',
    citations: 0, connections: neighbors,
  };
});

export const publicBrainIllustration: MindprintProfile = {
  id: 'public-illustration', name: '', role: '', title: 'Pattern connections',
  subtitle: 'Interactive illustrative neural network — not a person’s profile or a brain measurement.',
  coreOverview: '', unlockedQuestions: [],
  nodes: [
    ...lenses.map((lens, i) => ({
      id: lens.id, label: lens.label, category: lens.category,
      x: Math.cos(i * Math.PI / 4) * .7,
      y: Math.sin(i * Math.PI / 4) * .6,
      z: i % 2 ? .4 : -.4,
      significance: lens.id === 'context' ? 'Core' : 'Medium',
      description: 'Illustrative connections: ' + lens.links.map(id => lenses.find(l => l.id === id)?.label ?? id).join(', ') + '.',
      citations: 0, connections: [...lens.links, ...extraIds.filter((_, j) => j % lenses.length === i)],
    })),
    ...extraNodes,
  ],
};
