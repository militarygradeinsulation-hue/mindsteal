import { expect,it } from "vitest";
import { resumeBlocks, resumeFileName, resumePdfFile } from "./profile-resume-export";
import { supportsResumePdf } from "./report-mobile-export";
it("creates a semantic document with an unbranded selectable-text PDF export",async()=>{
  const text="José Example\nDesign Director\n\nPROFESSIONAL EXPERIENCE\nAcme Studio · 2021–2024\n\nSELECTED ACCOMPLISHMENTS\n• Managed a team of 12 designers.";
  const blocks=resumeBlocks(text);
  expect(blocks.map(b=>b.kind)).toEqual(["title","body","heading","subheading","heading","bullet"]);
  expect(supportsResumePdf(text)).toBe(true);
  const file=resumePdfFile(text,"José Example");
  expect(file.name).toBe("José_Example_Resume.pdf");
  expect(file.type).toBe("application/pdf");
  const pdf=await file.text();
  expect(pdf.startsWith("%PDF-1.4")).toBe(true);
  expect(pdf).toContain("/Encoding /WinAnsiEncoding");
  expect(pdf).toContain("Jos\\351 Example");
  expect(pdf).toContain("Managed a team of 12 designers.");
  expect(pdf).not.toContain("MINDPRINT");
  const xref=Number(pdf.match(/startxref\n(\d+)/)?.[1]);
  expect(pdf.slice(xref,xref+4)).toBe("xref");
});
it("retains unsupported scripts by falling back to browser print rather than corrupting names",()=>{
  expect(supportsResumePdf("山田 太郎")).toBe(false);
  expect(()=>resumePdfFile("山田 太郎","山田 太郎")).toThrow();
  expect(resumeFileName("山田 太郎")).toBe("山田_太郎_Resume");
});