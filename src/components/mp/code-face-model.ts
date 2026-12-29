/** Original, deterministic visual presentation model. Expressions describe the
 * generated dialogue, not a real person's emotional state. No biometric inference. */
export type FaceExpression = "neutral" | "attentive" | "questioning" | "explaining" | "considering";
export type FaceState = "idle" | "processing" | "ready" | "speaking";
export function expressionFor(state: FaceState, text: string): FaceExpression {
  if (state === "processing") return "considering";
  if (state === "idle" || !text.trim()) return "attentive";
  if (/\?\s*$/.test(text.trim())) return "questioning";
  if (/\b(?:because|therefore|first|next|for example|consider|recommend)\b/i.test(text)) return "explaining";
  return "neutral";
}
export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export function faceMotion(seconds: number, state: FaceState, expression: FaceExpression, wordSeconds: number, reduced: boolean) {
  if (reduced) return { blink: 0, mouth: 0, brow: expression === "questioning" ? .07 : 0, tilt: 0, yaw: 0 };
  const t = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const blink = Math.max(0, 1 - Math.abs((t + 1.7) % 4.7 - 4.42) / .13);
  const word = Math.max(0, Number.isFinite(wordSeconds) ? wordSeconds : 0);
  const mouth = state === "speaking" ? clamp(.14 + .68 * Math.abs(Math.sin(word * 19)) * (.55 + .45 * Math.sin(word * 5.2)**2)) : 0;
  return { blink, mouth, brow: expression === "questioning" ? .12 : expression === "considering" ? -.055 : expression === "explaining" ? .055 : .012, tilt: .015 * Math.sin(t * 1.45), yaw: .09 * Math.sin(t * .42) };
}
export function speechText(input: string): string {
  // Only generated reply text is read. Strip markdown link destinations and code blocks.
  return input.replace(/```[\s\S]*?```/g, " ").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/[*#_`~]/g, "").replace(/\s+/g, " ").trim().slice(0, 6000);
}
export function speechChunks(text: string, max = 240): string[] {
  const words = speechText(text).split(/\s+/).filter(Boolean);
  const chunks: string[] = []; let line = "";
  for (const word of words) {
    if (line && line.length + word.length + 1 > max) { chunks.push(line); line = ""; }
    if (word.length > max) { if (line) chunks.push(line); line = ""; for (let i=0;i<word.length;i+=max) chunks.push(word.slice(i,i+max)); }
    else line += (line ? " " : "") + word;
  }
  if (line) chunks.push(line);
  return chunks;
}
