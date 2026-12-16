/** Responses transport handling is independent of dossier field normalization. */
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value)
  ? value as Record<string, unknown> : {};
const text = (value: unknown): string => typeof value === "string" ? value : "";
const rows = (value: unknown): Record<string, unknown>[] => Array.isArray(value)
  ? value.filter(item => item && typeof item === "object" && !Array.isArray(item)).map(record) : [];
const texts = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const number = (value: unknown, fallback = 0): number => typeof value === "number" && Number.isFinite(value) ? value : fallback;

function responseText(payload: unknown): string {
  const value = record(payload);
  if (value.status === "failed" || value.status === "incomplete" || value.error) throw new Error("AI response did not complete.");
  const content = rows(value.output).flatMap(item => rows(item.content));
  if (content.some(item => item.type === "refusal")) throw new Error("AI response was refused.");
  return text(value.output_text) || content.filter(item => item.type === "output_text").map(item => text(item.text)).join("");
}

export async function readDossierResponse(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error("AI response unavailable (" + response.status + ").");
  if (response.headers.get("content-type")?.includes("application/json")) {
    const payload: unknown = await response.json();
    const output = responseText(payload);
    return output ? JSON.parse(output) : payload;
  }
  if (!response.body) throw new Error("AI response had no body.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "", deltas = "", finalText = "", completionText = "", eventData: string[] = [];
  let failed = false, refused = false;
  const consumeEvent = () => {
    if (!eventData.length) return;
    const data = eventData.join("\n").trim(); eventData = [];
    if (!data || data === "[DONE]") return;
    const event = record(JSON.parse(data));
    if (event.type === "response.output_text.delta") deltas += text(event.delta);
    else if (event.type === "response.output_text.done") finalText = text(event.text);
    else if (event.type === "response.completed") completionText = responseText(event.response);
    else if (event.type === "response.refusal.delta" || event.type === "response.refusal.done") refused = true;
    else if (["error", "response.failed", "response.incomplete"].includes(text(event.type))) failed = true;
  };
  const consumeLine = (line: string) => {
    const clean = line.replace(/\r$/, "");
    if (!clean) consumeEvent();
    else if (clean.startsWith("data:")) eventData.push(clean.slice(5).trimStart());
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        consumeLine(buffer.slice(0, newline)); buffer = buffer.slice(newline + 1);
      }
    }
    buffer += decoder.decode();
    if (buffer) consumeLine(buffer);
    consumeEvent();
  } finally { reader.releaseLock(); }
  if (failed) throw new Error("AI response did not complete.");
  if (refused) throw new Error("AI response was refused.");
  const output = completionText || finalText || deltas;
  if (!output) throw new Error("AI response contained no dossier text.");
  return JSON.parse(output);
}

/** Missing optional/interpretive fields must not erase supported biography. */
export function normalizeDossierResponse(payload: unknown, sourceCount: number) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Invalid dossier response.");
  const value = record(payload), psychology = record(value.psychology), mbti = record(value.mbti), mindset = record(value.mindset);
  const validSource = (source: unknown): source is number => typeof source === "number" && Number.isInteger(source) && source >= 0 && source < sourceCount;
  const citations = (items: unknown) => rows(items).filter(item => validSource(item.source) && text(item.text).trim())
    .map(item => ({ text: text(item.text), source: item.source as number }));
  const facts = (items: unknown, required: string) => rows(items).filter(item => validSource(item.source) && text(item[required]).trim());
  const traits = (items: unknown) => rows(items).filter(item => text(item.label).trim()).map(item => ({
    label: text(item.label), explanation: text(item.explanation), confidence: number(item.confidence), evidence: citations(item.evidence),
  }));
  return {
    name: text(value.name), role: text(value.role), company: text(value.company), headline: text(value.headline),
    about: text(value.about), location: text(value.location), summary: text(value.summary), posts: texts(value.posts),
    education: facts(value.education, "school").map(item => ({ school: text(item.school), detail: text(item.detail), years: text(item.years), source: item.source as number })),
    career: facts(value.career, "organization").map(item => ({ organization: text(item.organization), title: text(item.title), years: text(item.years), source: item.source as number })),
    businesses: facts(value.businesses, "name").map(item => ({ name: text(item.name), relationship: text(item.relationship), description: text(item.description), url: text(item.url), source: item.source as number })),
    links: rows(value.links).filter(item => text(item.url)).map(item => ({ platform: text(item.platform), url: text(item.url), note: text(item.note) })),
    topics: texts(value.topics),
    psychology: { overview: text(psychology.overview), howToEngage: texts(psychology.howToEngage),
      motivators: traits(psychology.motivators), workingStyle: traits(psychology.workingStyle),
      decisionStyle: traits(psychology.decisionStyle), pressurePoints: traits(psychology.pressurePoints) },
    mbti: { type: text(mbti.type), confidence: number(mbti.confidence), letters: rows(mbti.letters)
      .filter(item => ["E/I", "S/N", "T/F", "J/P"].includes(text(item.axis)) && text(item.letter))
      .map(item => ({ axis: text(item.axis), letter: text(item.letter), lean: number(item.lean, 50), confidence: number(item.confidence),
        explanation: text(item.explanation), evidence: citations(item.evidence) })) },
    sources: rows(value.sources).filter(item => validSource(item.index) &&
      ["linkedin", "company_bio", "article", "website", "podcast_transcript", "video_transcript", "x_post", "irrelevant"].includes(text(item.kind)))
      .map(item => ({ index: item.index as number, kind: text(item.kind), excerpts: texts(item.excerpts) })),
    inferences: rows(value.inferences).filter(item => text(item.claim).trim()).map(item => ({
      category: text(item.category), claim: text(item.claim), probability: number(item.probability, 5),
      basis: ["direct", "triangulated", "extrapolated"].includes(text(item.basis)) ? text(item.basis) : "extrapolated",
      reasoning: text(item.reasoning), chain: texts(item.chain), supporting: citations(item.supporting),
      contradicting: citations(item.contradicting), wouldChangeIf: text(item.wouldChangeIf),
      prediction: text(item.prediction), individuation: number(item.individuation, 50),
    })),
    mindset: { coreBeliefs: texts(mindset.coreBeliefs), mentalModels: texts(mindset.mentalModels), valuesHierarchy: texts(mindset.valuesHierarchy),
      vocabulary: texts(mindset.vocabulary), communicationRules: texts(mindset.communicationRules), decisionHeuristics: texts(mindset.decisionHeuristics),
      persuadedBy: texts(mindset.persuadedBy), turnedOffBy: texts(mindset.turnedOffBy) },
    tones: rows(value.tones).filter(item => validSource(item.source) && text(item.text).trim()).map(item => ({
      text: text(item.text), source: item.source as number,
      tone: (["pride", "drive", "warmth", "caution", "frustration", "neutral"].includes(text(item.tone)) ? text(item.tone) : "neutral") as "neutral",
      valence: number(item.valence), arousal: number(item.arousal), dominance: number(item.dominance, 50),
      target: (["event", "person", "thing", "self", "none"].includes(text(item.target)) ? text(item.target) : "none") as "none",
      stance: (["pleased", "displeased", "approve", "disapprove", "like", "dislike", "none"].includes(text(item.stance)) ? text(item.stance) : "none") as "none",
      words: text(item.words),
    })),
  };
}
