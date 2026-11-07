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

// Authored illustration only: no store, report, subject or evidence inputs.
export const publicBrainIllustration: MindprintProfile = {
  id: 'public-illustration', name: '', role: '', title: 'Pattern connections',
  subtitle: 'Illustrative network — not a person’s profile or a brain measurement.',
  coreOverview: '', unlockedQuestions: [],
  nodes: lenses.map((lens, i) => ({
    id: lens.id, label: lens.label, category: lens.category,
    x: Math.cos(i * Math.PI / 4), y: Math.sin(i * Math.PI / 4) * .7, z: i % 2 ? .4 : -.4,
    significance: lens.id === 'context' ? 'Core' : 'Medium', description: 'Illustrative connections: ' + lens.links.map(id => lenses.find(l => l.id === id)?.label ?? id).join(', ') + '.',
    citations: 0, connections: lens.links,
  })),
};