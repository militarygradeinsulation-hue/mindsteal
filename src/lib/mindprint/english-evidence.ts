/** Reading presentation only. Never replace or rescore original evidence. */
export function needsEnglishTranslation(value: string): boolean {
  const words = value.toLowerCase().match(/\p{L}+/gu) ?? [];
  const letters = value.match(/\p{L}/gu) ?? [];
  const nonLatin = letters.filter(w => /[\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Devanagari}]/u.test(w)).length;
  if (nonLatin >= 8 && nonLatin / letters.length >= .25) return true;
  if (words.length < 3) return false;
  const hits = words.filter(w => /^(ela|ele|você|vocês|não|ação|também|será|sua|seu|uma|um|para|com|sem|melhor|porque|ficou|antes|garra|versão|defeituosa|larga|em|sente|veja|simplesmente|escondendo|cliente|desmorona|corrige|dono|está|que|dela|deles|nas|nos|pela|pelo|isso|aquela|donde|cómo|están|usted|ustedes|ellos|nuestra|nuestro|pero|aunque|también|tiene|empresa|través|los|las|por|del|les|des|avec|pour|vous|nous|être|dans|une|est|sont|cela|und|nicht|für|eine|einer|ist|sich|auch|dass|mit|der|die|das|den|che|della|sono|delle|questo|questa|perché|dopo|gli|dello)$/.test(w)).length;
  const english = words.filter(w => /^(the|and|is|are|with|that|this|to|of|for|from|your|you|their|we|they|our|in|it|has|was|have|will|would|can|not|on|as|at|by|business|company)$/.test(w)).length;
  return hits >= 2 && hits > english && hits / words.length >= .16;
}
export function englishEvidenceBatch(passages: readonly string[], max = 40): string[] {
  const out: string[] = [];
  let size = 0;
  for (const raw of new Set(passages)) {
    const text = raw.trim();
    if (!text || text.length > 1200 || !needsEnglishTranslation(text) || size + text.length > 16000) continue;
    out.push(text);
    size += text.length;
    if (out.length >= max) break;
  }
  return out;
}
export function validateEnglishTranslations(passages: readonly string[], raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { translations?: unknown }).translations)) return {};
  const output: Record<string, string> = Object.create(null);
  const amounts = (s: string) => (s.match(/(?:[$€£¥]\s*)?\d+(?:[.,]\d+)*(?:\s?%)?/g) ?? []).map(n => n.replace(/\s+/g,"")).sort().join("|");
  for (const row of (raw as { translations: unknown[] }).translations) {
    if (!row || typeof row !== "object") continue;
    const { index, english } = row as { index?: unknown; english?: unknown };
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= passages.length || typeof english !== "string") continue;
    const text = english.trim(), original = passages[index];
    if (!text || text.length > 2400 || text === original || needsEnglishTranslation(text) || amounts(text) !== amounts(original)) continue;
    output[original] = text;
  }
  return Object.fromEntries(Object.entries(output));
}

export const SOURCE_LANGUAGES = {
  pt: "Portuguese", es: "Spanish", fr: "French", de: "German", it: "Italian",
  ja: "Japanese", zh: "Chinese", ko: "Korean", ru: "Russian", ar: "Arabic", hi: "Hindi",
} as const;
export type SourceLanguage = keyof typeof SOURCE_LANGUAGES;
export function guessSourceLanguage(text: string): SourceLanguage | undefined {
  if (!needsEnglishTranslation(text)) return undefined;
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return "ja";
  if (/\p{Script=Hangul}/u.test(text)) return "ko";
  if (/\p{Script=Han}/u.test(text)) return "zh";
  if (/\p{Script=Cyrillic}/u.test(text)) return "ru";
  if (/\p{Script=Arabic}/u.test(text)) return "ar";
  if (/\p{Script=Devanagari}/u.test(text)) return "hi";
  const tokens = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const words: Record<"pt"|"es"|"fr"|"de"|"it", RegExp> = {
    pt:/^(ela|ele|você|vocês|não|ação|também|será|sua|seu|uma|um|com|sem|melhor|porque|ficou|garra|versão|defeituosa|em|sente|veja|escondendo|cliente|corrige|dono|está|que|dela|deles|nas|nos|pela|pelo|isso|aquela|simplesmente|pagou|conseguiu|pessoa|equipe|funcionário|negócio|corrigir|sofrimento)$/,
    es:/^(donde|cómo|están|usted|ustedes|ellos|nuestra|nuestro|pero|aunque|tiene|empresa|los|las|por|del|para|que|una|está|cliente|también)$/,
    fr:/^(les|des|avec|pour|vous|nous|être|dans|une|est|sont|cela|cette|aussi|avait|leur|leurs)$/,
    de:/^(und|nicht|für|eine|einer|ist|sich|auch|dass|mit|der|die|das|den|von|dem|oder|haben)$/,
    it:/^(che|della|sono|delle|questo|questa|perché|dopo|gli|dello|una|con|come|anche|dei|del)$/,
  };
  const ranks = (Object.entries(words) as [SourceLanguage,RegExp][]).map(([language, pattern])=>({language, hits:tokens.filter(w=>pattern.test(w)).length})).sort((a,b)=>b.hits-a.hits);
  return ranks[0].hits >= 2 && ranks[0].hits > ranks[1].hits ? ranks[0].language : undefined;
}

type LocalTranslator = { translate(text: string): Promise<string>; destroy?(): void };
type LocalTranslatorApi = { create(options: { sourceLanguage: string; targetLanguage: string }): Promise<LocalTranslator> };
export function localTranslatorApi(): LocalTranslatorApi | undefined {
  // Browser on-device model; never transmit evidence to an external service.
  return (globalThis as typeof globalThis & { Translator?: LocalTranslatorApi }).Translator;
}
export async function translateEvidenceLocally(passages: string[], language: SourceLanguage, api = localTranslatorApi()): Promise<Record<string,string>> {
  if (!api) throw Error("Local translation is not supported by this browser.");
  // Create immediately in the click handler, since first-time language packs require user activation.
  const translator = await api.create({sourceLanguage:language,targetLanguage:"en"});
  try {
    const rows: { index: number; english: string }[] = [];
    for (const [index,text] of passages.entries()) {
      try { rows.push({ index, english: await translator.translate(text) }); } catch { /* untranslatable passage stays original */ }
    }
    return validateEnglishTranslations(passages,{translations:rows});
  } finally { translator.destroy?.(); }
}
