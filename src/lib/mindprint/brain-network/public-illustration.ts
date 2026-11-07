import type { MindprintProfile, MindprintNode, CategoryType } from './types';

/**
 * Public demonstration of the SAME anatomical renderer used in full Mindprint reports.
 * The content here is an illustrative pattern vocabulary, not an individual's assessment.
 * No Joseph Toney report evidence, confidence percentages or personal details are exposed.
 */
const domains: { id: string; label: string; category: CategoryType; description: string }[] = [
  { id: 'thinking', label: 'Thinking core', category: 'How they think', description: 'How information is organized, interpreted, and evaluated.' },
  { id: 'communication', label: 'Communication', category: 'Communication', description: 'How meaning, context, and expectations are exchanged.' },
  { id: 'decisions', label: 'Decision making', category: 'Decisions', description: 'How options, tradeoffs, and outcomes are evaluated.' },
  { id: 'trust', label: 'Trust building', category: 'Trust', description: 'How credibility, consistency, and reliability shape relationships.' },
  { id: 'evidence', label: 'Proof preferences', category: 'Proof preferences', description: 'How evidence, detail, and verification influence confidence.' },
  { id: 'leadership', label: 'Leadership', category: 'Leadership', description: 'How direction, responsibility, and collaboration are established.' },
  { id: 'priorities', label: 'Priorities', category: 'Expressed drivers', description: 'How goals, urgency, and resource tradeoffs shape action.' },
  { id: 'change', label: 'Risk and change', category: 'Risk & change', description: 'How uncertainty, disruption, and adaptation are approached.' },
];

const themes = [
  'Clear expectations', 'Evidence quality', 'Need for context', 'Attention to detail',
  'Outcome orientation', 'Time sensitivity', 'Systems thinking', 'Practical application',
  'Strategic framing', 'Analytical depth', 'Consensus building', 'Independent judgment',
  'Risk awareness', 'Technical proof', 'Decision clarity', 'Information gaps',
  'Learning approach', 'Consistency', 'Accountability', 'Constructive feedback',
  'Problem solving', 'Cross-team alignment', 'Uncertainty tolerance', 'Customer impact',
  'Long-term thinking', 'Execution discipline', 'Response to pressure',
  'Opportunity assessment', 'Communication style', 'Adaptability',
] as const;

// Eight domains with five distinct concepts each: 48 meaningful nodes total.
// The anatomical stencil supplies visual density without 240 overlapping labels.
const featuredThemes = themes.slice(0, 5);
const extraIds = domains.flatMap(domain => featuredThemes.map((_, index) => `${domain.id}-${index}`));
const extraNodes: MindprintNode[] = domains.flatMap((domain, domainIndex) =>
  featuredThemes.map((theme, themeIndex) => {
    const index = domainIndex * featuredThemes.length + themeIndex;
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    const height = 1 - 2 * (index + 0.5) / extraIds.length;
    const radius = Math.sqrt(1 - height * height);
    const fold = 1 + 0.09 * Math.sin(angle * 7 + height * 12);
    const links = [
      extraIds[(index + 1) % extraIds.length],
      extraIds[(index + 5) % extraIds.length],
      extraIds[(index + 13) % extraIds.length],
      extraIds[(index + 29) % extraIds.length],
      extraIds[(index + 61) % extraIds.length],
      domain.id,
      domains[(domainIndex + 1) % domains.length].id,
    ];
    return {
      id: extraIds[index],
      label: theme,
      fullTitle: `${theme} in ${domain.label.toLowerCase()}`,
      category: domain.category,
      x: Math.cos(angle) * radius * 1.55 * fold,
      y: height * 1.1 * fold,
      z: (index % 2 ? 1 : -1) * (0.35 + Math.abs(Math.sin(angle)) * radius * 0.65),
      significance: 'Medium',
      description: `${theme} is an illustrative pattern lens within ${domain.label.toLowerCase()}. This demonstration does not assess an actual person.`,
      citations: 0,
      connections: links,
    };
  })
);

const primaryNodes: MindprintNode[] = domains.map((domain, index) => ({
  id: domain.id,
  label: domain.label,
  fullTitle: domain.label,
  category: domain.category,
  x: Math.cos(index * Math.PI / 4) * 0.7,
  y: Math.sin(index * Math.PI / 4) * 0.6,
  z: index % 2 ? 0.4 : -0.4,
  significance: index === 0 ? 'Core' : 'High',
  description: `${domain.description} This is a public illustration, not an individual finding.`,
  citations: 0,
  connections: [
    domains[(index + 1) % domains.length].id,
    domains[(index + domains.length - 1) % domains.length].id,
    ...extraIds.filter((_, nodeIndex) => Math.floor(nodeIndex / featuredThemes.length) === index),
  ],
}));

export const publicBrainIllustration: MindprintProfile = {
  id: 'public-illustration',
  name: '',
  role: '',
  title: 'Pattern connections',
  subtitle: 'Explore how thinking, communication, decisions, trust and leadership can connect. Illustrative, not a personal assessment.',
  coreOverview: '',
  unlockedQuestions: [],
  nodes: [...primaryNodes, ...extraNodes],
};
