import { describe, expect, it } from "vitest";
import { englishEvidenceBatch, needsEnglishTranslation, validateEnglishTranslations } from "./english-evidence";

describe("English evidence reading copies", () => {
  it("detects common non-English passages without treating a person's name as a language", () => {
    expect(needsEnglishTranslation("A empresa não conseguiu resolver o problema porque o processo está incompleto.")).toBe(true);
    expect(needsEnglishTranslation("Ela descreve uma versão anterior do sistema em larga escala.")).toBe(true);
    expect(needsEnglishTranslation("The company works with José García and uses a clear process.")).toBe(false);
    expect(needsEnglishTranslation("情報を確認してください。次の手順を示します。")).toBe(true);
  });
  it("deduplicates only detected passages and leaves source data untouched", () => {
    const foreign = "A empresa não resolveu o problema.";
    const original = [foreign, "The system is working.", foreign];
    expect(englishEvidenceBatch(original)).toEqual([foreign]);
    expect(original).toEqual([foreign, "The system is working.", foreign]);
  });
  it("rejects altered amounts, invalid indexes and untranslated text", () => {
    const a = "O cliente pagou $120 para resolver o problema.";
    expect(validateEnglishTranslations([a], {translations:[{index:0,english:"The customer paid $120 to resolve the problem."},{index:0,english:"The customer paid $150."},{index:1,english:"An unrelated claim"}]})).toEqual({[a]:"The customer paid $120 to resolve the problem."});
    expect(Object.keys(validateEnglishTranslations([a],{translations:[{index:0, english:a}]}))).toHaveLength(0);
  });
});

it("translates only via the supplied device model, and never replaces the original", async () => {
  const { translateEvidenceLocally, guessSourceLanguage } = await import("./english-evidence");
  const source = "A empresa não conseguiu resolver o problema porque o processo está incompleto.";
  expect(guessSourceLanguage(source)).toBe("pt");
  const result = await translateEvidenceLocally([source], "pt", {create: async (opts)=>{
    expect(opts).toEqual({sourceLanguage:"pt",targetLanguage:"en"});
    return {translate: async (text)=>{expect(text).toBe(source);return "The company could not solve the problem because the process is incomplete."; }};
  }});
  expect(result[source]).toBe("The company could not solve the problem because the process is incomplete.");
});
