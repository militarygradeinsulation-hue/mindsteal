/** Adapted from militarygradeinsulation-hue/Brain/src/types.ts for evidence-scoped Mindprint profiles. */
export type CategoryType =
  | 'All patterns'
  | 'How they think'
  | 'Communication'
  | 'Leadership'
  | 'Proof preferences'
  | 'Risk & change'
  | 'Decisions'
  | 'Trust'
  | 'Expressed drivers'
  | 'Workplace friction'
  | 'Deeper hypotheses'
  | 'Work events';

export type BrainVisualStyle = 'bw-stencil' | 'adobe-glow' | 'light-stencil';

export interface MindprintNode {
  id: string;
  label: string;
  fullTitle?: string;
  region?: string;
  category: CategoryType;
  x: number;
  y: number;
  z: number;
  significance: 'High' | 'Medium' | 'Core';
  description: string;
  citations: number;
  connections: string[]; // target node IDs
  connectionKinds?: Record<string, 'same_excerpt' | 'same_source'>; // exact quote vs same document
  /** Illustration-only heat weight for uncited demo nodes; never evidence. */
  visualWeight?: number;
}

export interface MindprintProfile {
  id: string;
  reportId?: string;
  name: string;
  role: string;
  title: string;
  subtitle: string;
  coreOverview: string;
  unlockedQuestions: string[];
  nodes: MindprintNode[];
}
