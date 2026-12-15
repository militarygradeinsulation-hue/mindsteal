// Connections Engine — Phase 2
//
// Takes triangulated claims and builds cross-claim relationship edges:
//   supports    — Claim A's evidence reinforces Claim B
//   contradicts — Claim A opposes Claim B
//   precedes    — Claim A happened before Claim B (temporal chain)
//   enables     — Claim A makes Claim B possible (causal prerequisite)
//   motivates   — Claim A explains why Claim B happened
//
// Output feeds the relationship map and deep-thought pattern layers.

import type { EvidenceRecord } from "../types";
import type { TriangulatedClaim } from "./triangulation";

export type ConnectionType = "supports" | "contradicts" | "precedes" | "enables" | "motivates";

export interface ClaimConnection {
  id: string;
  fromClaim: string;      // claimKey
  toClaim: string;        // claimKey
  type: ConnectionType;
  strength: number;       // 0-100, how strong the connection is
  confidence: number;     // 0-100, how sure we are the connection exists
  evidenceIds: string[];  // evidence records that justify this connection
  rationale: string;      // human-readable explanation
}

export interface ConnectionGraph {
  claims: TriangulatedClaim[];
  connections: ClaimConnection[];
  clusters: Cluster[];
}

export interface Cluster {
  id: string;
  label: string;
  claimKeys: string[];
  theme: string;
  avgConfidence: number;
}

const STOP = new Set("the a an and or but if then so of to in on for with at by from as is are was were be been being it its this that these those i we you they he she our my your their me us them not no do does did have has had will would can could should just more most very than into about over after before also what when where which who how why all any each every one two new get got make made like really there here out up down only own same such too s t don now way thing things lot much many going want".split(" "));

function keyWords(key: string): Set<string> {
  return new Set(key.split("::").filter(Boolean));
}

function overlap(a: Set<string>, b: Set<string>): number {
  const inter = new Set([...a].filter((x) => b.has(x))).size;
  const union = new Set([...a, ...b]).size;
  return union ? inter / union : 0;
}

function temporalOrder(a: EvidenceRecord[], b: EvidenceRecord[]): "before" | "after" | "same" | "unknown" {
  const aDates = a.map((e) => new Date(e.date).getTime()).filter(Number.isFinite);
  const bDates = b.map((e) => new Date(e.date).getTime()).filter(Number.isFinite);
  if (!aDates.length || !bDates.length) return "unknown";
  const aLatest = Math.max(...aDates);
  const bEarliest = Math.min(...bDates);
  if (aLatest < bEarliest) return "before";
  const bLatest = Math.max(...bDates);
  const aEarliest = Math.min(...aDates);
  if (bLatest < aEarliest) return "after";
  return "same";
}

const negation = /\b(not|never|no|didn't|doesn't|isn't|won't|cannot|can't|refus|reject|deny|stopped|ceased|ended|left|quit|resigned)\b/i;
const positiveCausal = /\b(led to|caused|resulted in|enabled|allowed|made possible|paved the way|triggered|sparked|forced|compelled)\b/i;

export function buildConnections(claims: TriangulatedClaim[]): ConnectionGraph {
  const connections: ClaimConnection[] = [];

  for (let i = 0; i < claims.length; i++) {
    for (let j = i + 1; j < claims.length; j++) {
      const a = claims[i];
      const b = claims[j];

      const aWords = keyWords(a.claimKey);
      const bWords = keyWords(b.claimKey);
      const ov = overlap(aWords, bWords);
      if (ov < 0.2) continue; // Not enough shared vocabulary to be related

      const supportIds = a.supporting.map((e) => e.id);
      const contraIds = a.contradicting.map((e) => e.id);

      // Determine connection type
      let type: ConnectionType = "supports";
      let strength = 0;
      let confidence = 0;
      let rationale = "";
      const evidenceIds: string[] = [];

      // Temporal: if A clearly precedes B, it's a precedes/enables chain
      const temp = temporalOrder(a.supporting, b.supporting);
      const isContradiction = negation.test(b.representativeExcerpt) || negation.test(a.representativeExcerpt);

      if (isContradiction && ov > 0.5) {
        type = "contradicts";
        strength = Math.round(70 + ov * 20);
        confidence = Math.round((a.breakdown.score + b.breakdown.score) / 2);
        evidenceIds.push(...supportIds.slice(0, 3), ...contraIds.slice(0, 3));
        rationale = `Both claims address the same topic but take opposing positions — claim A (${a.tier}) and claim B (${b.tier}) conflict.`;
      } else if (temp === "before" && ov > 0.3) {
        type = "precedes";
        strength = Math.round(60 + ov * 25);
        confidence = Math.round((a.breakdown.score + b.breakdown.score) / 2) * 0.9;
        evidenceIds.push(...supportIds.slice(0, 3));
        rationale = `Claim A appears earlier in the timeline than claim B, suggesting a temporal sequence.`;
      } else if (positiveCausal.test(a.representativeExcerpt + " " + b.representativeExcerpt) && ov > 0.35) {
        type = "enables";
        strength = Math.round(55 + ov * 25);
        confidence = Math.round((a.breakdown.score + b.breakdown.score) / 2) * 0.85;
        evidenceIds.push(...supportIds.slice(0, 3));
        rationale = `Claim A contains causal language that may enable or lead to claim B.`;
      } else if (ov > 0.4) {
        type = "supports";
        strength = Math.round(50 + ov * 30);
        confidence = Math.round((a.breakdown.score + b.breakdown.score) / 2);
        evidenceIds.push(...supportIds.slice(0, 3));
        rationale = `Claims share strong topical overlap and point in the same direction — claim B is reinforced by claim A's evidence.`;
      } else {
        type = "motivates";
        strength = Math.round(40 + ov * 20);
        confidence = Math.round((a.breakdown.score + b.breakdown.score) / 2) * 0.8;
        evidenceIds.push(...supportIds.slice(0, 2));
        rationale = `Claims are thematically related; claim A may provide context or motivation for claim B.`;
      }

      if (strength >= 35 && confidence >= 40) {
        connections.push({
          id: `conn_${a.claimKey}_${b.claimKey}_${type}`,
          fromClaim: a.claimKey,
          toClaim: b.claimKey,
          type,
          strength: Math.min(100, strength),
          confidence: Math.min(100, confidence),
          evidenceIds: [...new Set(evidenceIds)],
          rationale,
        });
      }
    }
  }

  // Cluster claims into themes by shared vocabulary
  const clusters = clusterClaims(claims, connections);

  return { claims, connections, clusters };
}

function clusterClaims(claims: TriangulatedClaim[], connections: ClaimConnection[]): Cluster[] {
  // Simple union-find clustering based on connection edges
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    if (parent.get(x) !== x) parent.set(x, find(parent.get(x)!));
    return parent.get(x)!;
  };
  const union = (a: string, b: string) => { parent.set(find(a), find(b)); };

  for (const c of connections) union(c.fromClaim, c.toClaim);

  const groups = new Map<string, string[]>();
  for (const claim of claims) {
    const root = find(claim.claimKey);
    const arr = groups.get(root) ?? [];
    arr.push(claim.claimKey);
    groups.set(root, arr);
  }

  const clusters: Cluster[] = [];
  let idx = 0;
  for (const [root, keys] of groups) {
    const members = keys.map((k) => claims.find((c) => c.claimKey === k)).filter(Boolean) as TriangulatedClaim[];
    const avgConf = members.reduce((s, c) => s + c.breakdown.score, 0) / members.length;
    // Derive a theme label from the most common keywords in the cluster
    const wordCounts = new Map<string, number>();
    for (const c of members) {
      for (const w of keyWords(c.claimKey)) wordCounts.set(w, (wordCounts.get(w) ?? 0) + 1);
    }
    const topWords = [...wordCounts.entries()]
      .filter(([, c]) => c > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([w]) => w);
    const label = topWords.length ? topWords.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" + ") : `Cluster ${idx + 1}`;

    clusters.push({
      id: `cluster_${idx}`,
      label,
      claimKeys: keys,
      theme: label,
      avgConfidence: Math.round(avgConf),
    });
    idx++;
  }

  return clusters.sort((a, b) => b.avgConfidence - a.avgConfidence);
}


