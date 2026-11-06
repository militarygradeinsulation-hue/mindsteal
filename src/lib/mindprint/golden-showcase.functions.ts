import { createServerFn } from "@tanstack/react-start";
type GoldenExample = { title: string; url: string; summary: string; industry: string };
function approvedExamples(): GoldenExample[] {
  // Public opt-in only: never select from the private forensic_scans library.
  // Configure PUBLIC_GOLDEN_REPORT_SHOWCASE as a JSON array of approved,
  // publicly accessible report URLs with title, summary and industry.
  let input: unknown;
  try { input=JSON.parse(process.env["PUBLIC_GOLDEN_REPORT_SHOWCASE"] || "[]"); } catch { return []; }
  if (!Array.isArray(input)) return [];
  return input.flatMap((raw):GoldenExample[] => {
    if (!raw || typeof raw!=="object") return [];
    const x=raw as Record<string,unknown>;
    const title=typeof x.title==="string"?x.title.trim().slice(0,110):"";
    const summary=typeof x.summary==="string"?x.summary.trim().slice(0,350):"";
    const industry=typeof x.industry==="string"?x.industry.trim().slice(0,80):"";
    const url=typeof x.url==="string"?x.url.trim():"";
    try { const parsed=new URL(url); if(parsed.protocol!=="https:" || parsed.username || parsed.password || !title) return []; }
    catch { return []; }
    return [{title,summary,industry,url}];
  }).slice(0,100);
}
export const getHomepageGoldenShowcase=createServerFn({method:"GET"}).handler(async()=>{
  const entries=approvedExamples();
  // Fresh randomized subset per page request, without touching private records.
  for(let i=entries.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[entries[i],entries[j]]=[entries[j],entries[i]];}
  return entries.slice(0,4);
});
