import { ENGLISH_OUTPUT_POLICY } from "../_shared/thinking-core.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { isInternalCall, isPublicHttpUrl } from "../_shared/internal-guard.ts";
import { computeWebsiteScore, gradeFromScore } from "../_shared/lead-scoring.ts";
import type { WebsiteSignals } from "../_shared/lead-scoring.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// ---------------------------------------------------------------------------
// Deterministic leak calculator — same domain + score => same dollar range,
// every run. Eliminates the "score stays, dollars change" credibility problem.
// ---------------------------------------------------------------------------
function hash32(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
function fmt$(n: number): string {
  const r = Math.round(n / 100) * 100;
  return "$" + r.toLocaleString("en-US");
}
function computeLeakRange(host: string, score: number): { low: number; high: number } {
  const s = Math.max(0, Math.min(100, score | 0));
  // Calibrated to realistic SMB conversion leak on a typical service-business
  // site. Prior ranges (up to $240k–$420k) were not defensible for small
  // operators and eroded the report's credibility.
  let baseLow: number, baseHigh: number;
  if (s >= 90) { baseLow = 1500;  baseHigh = 4000;  }
  else if (s >= 80) { baseLow = 4000;  baseHigh = 10000; }
  else if (s >= 70) { baseLow = 9000;  baseHigh = 20000; }
  else if (s >= 60) { baseLow = 16000; baseHigh = 34000; }
  else if (s >= 50) { baseLow = 26000; baseHigh = 52000; }
  else if (s >= 40) { baseLow = 38000; baseHigh = 72000; }
  else { baseLow = 52000; baseHigh = 95000; }
  const h = hash32(host.toLowerCase());
  const variance = ((h % 1000) / 1000) * 0.24 - 0.12; // -12% .. +12%, fixed per host
  return { low: baseLow * (1 + variance), high: baseHigh * (1 + variance) };
}
function applyDeterministicLeaks(analysis: any, host: string): any {
  if (!analysis || typeof analysis !== "object") return analysis;
  const score = typeof analysis.score === "number" ? analysis.score : 60;
  const { low, high } = computeLeakRange(host, score);
  const totalRange = `${fmt$(low)} - ${fmt$(high)}`;

  const gaps: any[] = Array.isArray(analysis.gaps) ? analysis.gaps : [];
  const weights = gaps.map((g) => g?.severity === "critical" ? 3 : g?.severity === "warning" ? 2 : 1);
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  gaps.forEach((g, i) => {
    const share = weights[i] / totalW;
    if (g && typeof g === "object") g.annualCost = `${fmt$(low * share)} - ${fmt$(high * share)}`;
  });

  const roi: any[] = Array.isArray(analysis.roiTable) ? analysis.roiTable : [];
  if (roi.length) {
    const per = 1 / roi.length;
    roi.forEach((r) => {
      if (r && typeof r === "object") {
        r.currentWaste = `${fmt$(low * per)} - ${fmt$(high * per)}`;
        r.projectedRecovery = `${fmt$(low * per * 0.6)} - ${fmt$(high * per * 0.75)}`;
      }
    });
  }

  if (typeof analysis.executiveSummary === "string") {
    const dollarRange = /\$[\d,]+\s*[-–]\s*\$[\d,]+/g;
    const hadRange = dollarRange.test(analysis.executiveSummary);
    let summary = analysis.executiveSummary.replace(/\$[\d,]+\s*[-–]\s*\$[\d,]+/g, totalRange);
    if (!hadRange) {
      let replaced = false;
      summary = summary.replace(/\$[\d,]{4,}/g, (m: string) => {
        if (replaced) return m;
        replaced = true;
        return totalRange;
      });
    }
    analysis.executiveSummary = summary;
  }

  analysis.totalAnnualLeak = totalRange;
  return analysis;
}

/** Public website analysis cannot substantiate profit losses from a URL/hash. */
function safePublicWebsitePaidView(value: any): any {
  const report = structuredClone(value);
  const moneyPattern = /\$[\d,]+(?:\.\d{2})?(?:\s*[-–]\s*\$[\d,]+(?:\.\d{2})?)?/g;
  report.reportScope = "public_website_only";
  report.evidenceLevel = "public_website_observations_only";
  report.financialVerification = "not_verified";
  report.totalAnnualLeak = "Not verified from public website data";
  report.estimatedAnnualProfit = null;
  if (typeof report.executiveSummary === "string") {
    report.executiveSummary = report.executiveSummary.replace(moneyPattern, "unverified financial impact");
  }
  if (Array.isArray(report.gaps)) {
    for (const gap of report.gaps) {
      if (!gap || typeof gap !== "object") continue;
      gap.annualCost = "Not verified";
      gap.costEvidence = "No financial records reviewed";
      if (typeof gap.description === "string") gap.description = gap.description.replace(moneyPattern, "unverified financial impact");
    }
  }
  report.roiTable = [];
  report.claimsDisclosure = "This automated report reviews public website signals only. It cannot verify lost sales, profit, recoverability, ROI, employee behavior or internal systems. Financial outcomes require authorized records and a separate human review.";
  return report;
}

const CRAWLER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--([\s\S]*?)-->/g, " ")
    .replace(/<(h[1-6])[^>]*>/gi, "\n\n# ")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function metaContent(html: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (
    html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, "i"))?.[1] ||
    html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']${escaped}["']`, "i"))?.[1] ||
    ""
  ).trim();
}

function resolveHref(href: string, base: string): string | null {
  try {
    if (!href || /^(mailto:|tel:|javascript:)/i.test(href)) return null;
    const u = new URL(href, base);
    if (!/^https?:$/i.test(u.protocol)) return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

async function internalScrape(formattedUrl: string): Promise<{ ok: boolean; data: any }> {
  if (!isPublicHttpUrl(formattedUrl)) return { ok: false, data: null };
  try {
    const res = await fetch(formattedUrl, {
      signal: AbortSignal.timeout(7000),
      redirect: "follow",
      headers: {
        "user-agent": CRAWLER_UA,
        "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
      },
    });
    if (!res.ok) return { ok: false, data: { code: "INTERNAL_CRAWLER_HTTP", status: res.status } };
    const html = await res.text();
    const markdown = htmlToText(html).slice(0, 24_000);
    if (markdown.length < 80) return { ok: false, data: { code: "INTERNAL_CRAWLER_EMPTY" } };
    const links = Array.from(new Set(Array.from(html.matchAll(/href=["']([^"'#]+)["']/gi))
      .map((m) => resolveHref(m[1], res.url || formattedUrl))
      .filter(Boolean) as string[])).slice(0, 160);
    const metadata = {
      title: (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || "").trim(),
      description: metaContent(html, "description") || metaContent(html, "og:description"),
      sourceURL: res.url || formattedUrl,
      statusCode: res.status,
    };
    return { ok: true, data: { success: true, data: { markdown, links, metadata }, _via: "aetheris_internal_crawler" } };
  } catch (e) {
    return { ok: false, data: { code: "INTERNAL_CRAWLER_TIMEOUT", error: e instanceof Error ? e.message : String(e) } };
  }
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function buildDeterministicAnalysis(markdown: string, links: unknown[], metadata: any, formattedUrl: string, host: string): any {
  const content = `${firstText(metadata?.title)}\n${firstText(metadata?.description)}\n${markdown}`;
  const lower = content.toLowerCase();
  const linkList = Array.isArray(links) ? links.map((l) => String(l).toLowerCase()) : [];
  const title = firstText(metadata?.title, metadata?.ogTitle, host);
  const companyName = title
    .replace(/\s*[|–—-]\s*(home|official site|homepage|welcome).*$/i, "")
    .replace(/\s*[|–—-].*$/i, "")
    .trim() || host;

  const hasPhone = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/.test(content);
  const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(content);
  const hasContactForm = lower.includes("contact form") || linkList.some((l) => l.includes("contact")) || lower.includes("contact us");
  const hasCalendarLink = lower.includes("calendly") || lower.includes("book a call") || lower.includes("schedule") || lower.includes("appointment");
  const ctaHits = ["book", "schedule", "quote", "consult", "call", "contact", "demo", "start", "buy"].filter((term) => lower.includes(term)).length;
  const leadMagnetPresent = /download|guide|checklist|audit|ebook|whitepaper|case study|newsletter/.test(lower);
  const hasCaseStudies = /case stud|results|portfolio|testimonials|clients|reviews/.test(lower);
  const hasMetaDescription = Boolean(firstText(metadata?.description, metadata?.ogDescription));
  const valuePropClarity = lower.length > 1200 ? (/(we help|we build|we provide|specializ|serving|for businesses|for homeowners|for teams)/.test(lower) ? 4 : 3) : 2;
  const contentDepth = lower.length > 8000 ? 5 : lower.length > 4500 ? 4 : lower.length > 2200 ? 3 : lower.length > 900 ? 2 : 1;
  const ctaStrength = Math.max(0, Math.min(5, ctaHits + (hasCalendarLink ? 1 : 0) + (hasContactForm ? 1 : 0)));

  const signals = {
    has_phone: hasPhone,
    has_email: hasEmail,
    has_contact_form: hasContactForm,
    has_calendar_link: hasCalendarLink,
    cta_strength: ctaStrength,
    lead_magnet_present: leadMagnetPresent,
    value_prop_clarity: valuePropClarity,
    content_depth: contentDepth,
    has_case_studies: hasCaseStudies,
    has_title_tag: Boolean(title),
    has_meta_description: hasMetaDescription,
    has_schema: lower.includes("schema.org") || lower.includes("ld+json"),
    uses_responsive: true,
    fast_first_paint: lower.length < 12000,
    brand_consistency: title && hasMetaDescription ? 4 : 3,
    industry_fit: "medium",
    revenue_band: "unknown",
  } satisfies WebsiteSignals;

  // ---------------------------------------------------------------------------
  // ALWAYS produce a full forensic findings set (12-15 leaks). Severity adjusts
  // to the signals; the leak itself is never suppressed. Reps depend on a
  // complete report — never ship a 2-finding scan.
  // ---------------------------------------------------------------------------
  const hasSocial = /(facebook\.com|instagram\.com|linkedin\.com|twitter\.com|x\.com|youtube\.com|tiktok\.com)/i.test(content);
  const hasReviewsCopy = /(google review|yelp|trustpilot|5[\s-]?star|⭐|★)/i.test(content);
  const hasPricingCopy = /(pricing|price|\$\d|cost|rates|packages|tiers)/i.test(lower);
  const hasFaq = /\bfaq\b|frequently asked|questions answered/i.test(lower);
  const hasBlog = /\b(blog|insights|articles|resources|news|guides)\b/i.test(lower) || linkList.some((l) => /blog|insights|article|news|resources/.test(l));
  const hasTeamPage = /\b(team|about us|founders?|leadership|meet the)\b/i.test(lower) || linkList.some((l) => /about|team|leadership|staff/.test(l));
  const hasResponsePromise = /(respond within|reply within|24[\s-]?hour|same[\s-]?day|fast response|quick reply)/i.test(lower);
  const hasGuarantee = /(guarantee|warranty|money[\s-]?back|risk[\s-]?free|satisfaction)/i.test(lower);
  const hasServiceArea = /(serving|service area|locations?|areas? we serve|coverage|nearby)/i.test(lower);
  const hasLiveChat = /(live chat|chat with us|chatbot|message us)/i.test(lower);

  const sev = (bad: boolean, weakIsWarning = true) => bad ? "critical" : (weakIsWarning ? "warning" : "info");
  const gaps: any[] = [
    { category: "SEO", severity: sev(!hasMetaDescription), title: !hasMetaDescription ? "Search Result Snippet Is Missing" : "Search Snippet Is Underperforming", description: `${companyName}'s meta description either is missing or is too generic to win the click in a crowded SERP. Search engines will substitute random page text, which kills CTR.`, annualCost: "$18,000 - $42,000", recommendedFix: "Write a page-specific meta description (150-160 chars) that names the offer, market, and conversion action.", projectedROI: "140-260%" },
    { category: "CTA", severity: sev(ctaStrength < 3), title: ctaStrength < 3 ? "Primary Conversion Path Is Too Soft" : "CTA Hierarchy Is Diluted", description: `${companyName} ${ctaStrength < 3 ? "does not surface a dominant action above the fold" : "has multiple competing CTAs that dilute the primary action"}. Visitors need one obvious next step, not a menu of options.`, annualCost: "$24,000 - $58,000", recommendedFix: "Install one dominant CTA tied to a specific business outcome, then repeat it at every major decision point.", projectedROI: "180-320%" },
    { category: "Lead Capture", severity: sev(!hasPhone && !hasEmail && !hasContactForm), title: (!hasPhone && !hasEmail && !hasContactForm) ? "Contact Friction Is Blocking Hot Prospects" : "Contact Options Are Buried or Inconsistent", description: `The scan ${(!hasPhone && !hasEmail && !hasContactForm) ? "could not verify any standard contact method" : "found contact methods but they are not surfaced consistently across the page"}. High-intent visitors lose momentum when the next step is not instant.`, annualCost: "$30,000 - $75,000", recommendedFix: "Surface phone + email + short form on every page with a response-time promise.", projectedROI: "200-380%" },
    { category: "Lead Capture", severity: sev(!leadMagnetPresent), title: "No Mid-Funnel Capture Asset", description: `${companyName} relies on visitors being ready to contact immediately. Prospects who are warm but not ready have no reason to identify themselves before leaving.`, annualCost: "$12,000 - $34,000", recommendedFix: "Add a diagnostic checklist, calculator, or buyer guide that captures email before the sales conversation.", projectedROI: "120-240%" },
    { category: "Content", severity: sev(!hasCaseStudies), title: "Proof Is Not Doing Enough Work", description: `The scrape ${!hasCaseStudies ? "did not surface case studies, testimonials, or results language" : "shows proof exists but it is not anchored to measurable outcomes"}. Without quantified proof, the site forces visitors to trust claims instead of seeing evidence.`, annualCost: "$16,000 - $40,000", recommendedFix: "Publish 2-3 outcome-driven case studies with before/after metrics and decision-maker context.", projectedROI: "130-250%" },
    { category: "Content", severity: sev(contentDepth < 3), title: contentDepth < 3 ? "Thin Page Depth Limits Buyer Confidence" : "Content Depth Could Convert Harder", description: `${contentDepth < 3 ? "The available page content is light for a serious buyer evaluation" : "There is content present but it is not organized around buyer objections"}. Thin or unstructured content makes the business look less established and gives search engines less relevance to rank.`, annualCost: "$14,000 - $36,000", recommendedFix: "Expand service pages with process, objections, pricing context, FAQs, and proof points.", projectedROI: "120-230%" },
    { category: "Messaging", severity: sev(valuePropClarity < 3, valuePropClarity < 4), title: "Positioning Needs a Sharper First Read", description: `${companyName}'s first-screen message should make the offer, buyer, and outcome unmistakable in under 5 seconds. Any ambiguity slows qualified prospects and raises bounce.`, annualCost: "$10,000 - $28,000", recommendedFix: "Rewrite the first-screen message around buyer pain, measurable outcome, and a direct next step.", projectedROI: "110-220%" },
    { category: "Speed", severity: sev(!signals.fast_first_paint, true), title: "Performance Is Compressing Conversion Window", description: `Large pages, scripts, or unoptimized media delay the first meaningful impression. Every additional second above 2s of first paint sheds measurable conversion.`, annualCost: "$8,000 - $22,000", recommendedFix: "Prioritize hero headline/image, defer non-critical scripts, and compress above-the-fold media to <500KB.", projectedROI: "90-180%" },
    { category: "Mobile", severity: "warning", title: "Mobile Experience Is Not Sales-Optimized", description: `The scan cannot confirm the mobile experience holds the desktop conversion logic. Most local-search buyers arrive on phone — a tap-to-call header and thumb-zone CTA are non-negotiable.`, annualCost: "$11,000 - $30,000", recommendedFix: "Add sticky tap-to-call, simplify forms to ≤3 fields on mobile, and verify hero CTA sits above the fold at 375px width.", projectedROI: "120-240%" },
    { category: "Brand Consistency", severity: signals.brand_consistency >= 4 ? "info" : "warning", title: "Brand Signals Are Inconsistent Across the Page", description: `${companyName} has the raw brand assets but the scan flags inconsistencies in tone, color, or claims across sections. Inconsistency erodes the trust a buyer needs to act.`, annualCost: "$9,000 - $24,000", recommendedFix: "Lock a one-page brand voice + visual standard and audit every section against it.", projectedROI: "100-200%" },
    { category: "SEO", severity: sev(!signals.has_schema, true), title: "Structured Data Is Missing or Incomplete", description: `Without schema markup (LocalBusiness, Service, FAQ, Review), search engines cannot enrich the listing with rich snippets — losing visual SERP real estate to competitors who have it.`, annualCost: "$7,000 - $19,000", recommendedFix: "Add JSON-LD for LocalBusiness, Service, FAQ, and any reviews. Validate in Search Console.", projectedROI: "90-170%" },
    { category: "Lead Capture", severity: hasResponsePromise ? "info" : "warning", title: hasResponsePromise ? "Response Promise Could Be Stronger" : "No Visible Response-Time Promise", description: `${hasResponsePromise ? "There is a response promise but it is generic" : "No response-time commitment was found"}. Buyers comparing 3-4 vendors choose the one who promises (and demonstrates) the fastest reply.`, annualCost: "$8,000 - $21,000", recommendedFix: "Promise a concrete response window (e.g. 'replies within 1 business hour') and show it next to every contact CTA.", projectedROI: "110-210%" },
    { category: "Content", severity: hasFaq ? "info" : "warning", title: hasFaq ? "FAQ Exists But Is Not Objection-Hunting" : "No FAQ Block To Defuse Objections", description: `${hasFaq ? "There is an FAQ section but it reads like generic support copy" : "No FAQ block was detected"}. A sharp FAQ catches the 5-7 objections a salesperson would normally have to handle live.`, annualCost: "$6,000 - $16,000", recommendedFix: "Build a 6-8 question FAQ from real sales objections, pricing fears, and timeline concerns.", projectedROI: "100-190%" },
    { category: "Messaging", severity: hasServiceArea ? "info" : "warning", title: hasServiceArea ? "Service Area Could Be Clearer for Local SEO" : "Service Area / Geography Is Not Stated", description: `${hasServiceArea ? "The service area is mentioned but not structured for local SEO" : "No service area or geographic targeting language was found"}. Local buyers want to confirm coverage in the first scroll.`, annualCost: "$7,000 - $18,000", recommendedFix: "List served cities/regions in copy, footer, and schema. Build a city/service landing page matrix where it makes sense.", projectedROI: "100-200%" },
    { category: "Content", severity: hasBlog ? "info" : "warning", title: hasBlog ? "Blog / Insights Lacks SEO Discipline" : "No Insights Layer To Build Authority", description: `${hasBlog ? "Blog content exists but appears thin or off-strategy" : "No blog, insights, or guides were detected"}. Sustained authority and organic discovery require a steady operator-voice content layer.`, annualCost: "$9,000 - $25,000", recommendedFix: "Publish 2 operator-voice articles/month targeting buyer-intent keywords with clear CTAs.", projectedROI: "110-220%" },
  ];

  const breakdown = computeWebsiteScore(signals, gaps, markdown.length);
  const scoreForLeaks = breakdown.total ?? 35;
  const leakRange = computeLeakRange(host, scoreForLeaks);
  const analysis = {
    signals,
    score: scoreForLeaks,
    score_breakdown: breakdown.parts,
    ...(breakdown.reason ? { score_reason: breakdown.reason } : {}),
    grade: gradeFromScore(scoreForLeaks),
    companyName,
    executiveSummary: `${companyName} is not broken, but the scan shows visible conversion leakage in the public-facing website. The biggest risks are unclear next steps, weak capture paths, and proof that is not carrying enough of the sales burden. Estimated annual leak: ${fmt$(leakRange.low)} - ${fmt$(leakRange.high)}.`,
    gaps,
    roadmap: [
      { month: "Month 1", action: "Repair the first-screen message and primary CTA", estimatedCost: "$4,000 - $9,000", projectedRecovery: "$12,000 - $28,000" },
      { month: "Month 2", action: "Add lead capture, response promise, and contact redundancy", estimatedCost: "$1,500 - $4,500", projectedRecovery: "$10,000 - $24,000" },
      { month: "Month 3", action: "Publish proof assets and objection-handling sections", estimatedCost: "$3,000 - $8,000", projectedRecovery: "$14,000 - $32,000" },
      { month: "Month 4", action: "Tighten technical SEO and page-speed priorities", estimatedCost: "$1,500 - $5,000", projectedRecovery: "$8,000 - $20,000" },
      { month: "Month 5", action: "Build retargeting and follow-up automation", estimatedCost: "$2,000 - $6,000", projectedRecovery: "$10,000 - $26,000" },
      { month: "Month 6", action: "Review conversion data and double down on highest-leak pages", estimatedCost: "$1,500 - $4,000", projectedRecovery: "$12,000 - $30,000" },
    ],
    roiTable: [
      { category: "CTA", currentWaste: "$24,000 - $58,000", projectedRecovery: "$14,000 - $38,000" },
      { category: "Lead Capture", currentWaste: "$18,000 - $52,000", projectedRecovery: "$12,000 - $34,000" },
      { category: "Proof + Content", currentWaste: "$16,000 - $40,000", projectedRecovery: "$10,000 - $26,000" },
      { category: "SEO + Speed", currentWaste: "$12,000 - $32,000", projectedRecovery: "$7,000 - $19,000" },
    ],
    nextSteps: [
      "Rewrite the first-screen value proposition so a cold visitor understands the offer immediately.",
      "Add one dominant CTA and repeat it consistently across the page.",
      "Create a low-friction lead capture path for visitors who are not ready to call.",
      "Add proof assets with measurable business outcomes.",
      "Audit technical SEO and above-the-fold speed after the conversion fixes are live.",
    ],
    competitiveBrief: `${companyName} can compete harder if the site stops behaving like a brochure and starts acting like a conversion system. The current public signals leave too much work to the buyer.`,
    outreach: {
      recommended_channel: hasPhone ? "call" : "email",
      channel_confidence: hasPhone || hasEmail ? "medium" : "low",
      why_this_channel: hasPhone ? "A phone number appears to be present, which suggests direct outreach is acceptable. Lead with the visible website leak, not a generic pitch." : "The scan did not verify a strong phone-first path, so email is the safer first touch. Keep it short and anchored to one concrete leak from the site.",
      secondary_channel: hasPhone ? "Email the same day with the leak summary if the call does not connect." : "Follow with a call or LinkedIn touch once the diagnostic angle is established.",
      best_time_to_reach: "Tue-Thu 8:00-10:00 AM local time — before the day gets buried in operations.",
      persona_read: "The decision-maker likely cares about qualified leads, trust, and fewer wasted website visits.",
      tone_to_use: "blunt operator",
      do_not_do: ["Do not open with a generic SEO pitch.", "Do not lead with AI jargon.", "Do not overwhelm them with a full teardown before they ask."],
      first_touch_script: `I ran ${formattedUrl} through a quick leak scan. The issue is not traffic alone — the site is letting high-intent visitors leave without a strong enough next step. Worth a 15-minute teardown?`,
      email_timing: {
        inferred_timezone: "Local business timezone unknown",
        timezone_evidence: "No reliable location signal was confirmed in the scan output.",
        inferred_industry: "general business services",
        inferred_company_size: "small (2-10)",
        size_evidence: "Public page depth and proof signals suggest a smaller operator-led business unless the site shows otherwise.",
        best_send_windows: [
          { day: "Tuesday", local_time: "8:00-9:30 AM local", eastern_time: "8:00-9:30 AM ET if local is unknown", reasoning: "Early weekday inbox review gives the leak angle the best chance to be seen before operations take over." },
          { day: "Thursday", local_time: "3:00-4:30 PM local", eastern_time: "3:00-4:30 PM ET if local is unknown", reasoning: "Late-week planning window works for owners reviewing missed opportunities and next-week priorities." },
        ],
        avoid_windows: ["Monday before 10:00 AM — inbox triage", "Friday afternoon — low attention and low reply intent"],
        subject_line_angle: "Short leak-specific subject tied to the website URL",
        follow_up_cadence: "5 touches over 21 days: insight, data, proof, direct challenge, breakup.",
        seasonality_note: "",
      },
      touchpoint_plan: [0, 3, 7, 14, 21].map((day, idx) => ({
        step: idx + 1,
        day_offset: day,
        channel: idx === 0 ? (hasPhone ? "call" : "email") : idx === 1 ? "email" : idx === 2 ? "linkedin" : idx === 3 ? "voicemail" : "email",
        why_now: "This touch escalates from observed leak to direct business impact.",
        subject_or_opener: `${companyName} website leak: ${gaps[0]?.title || "conversion path"}`,
        talking_points: gaps.slice(0, 3).map((g) => `${g.title}: ${g.annualCost}`),
        objection_handles: ["We're not focused on the website right now → That is usually when the leak is most expensive.", "We already have someone for SEO → This is conversion forensics, not keyword maintenance."],
        cta: "15-minute leak teardown this week?",
        full_script: `I ran ${formattedUrl} through a leak scan and found a few public-facing gaps that can quietly suppress qualified leads. The biggest one: ${gaps[0]?.title || "the conversion path is not clear enough"}. This is not about redesign for its own sake — it is about stopping visitors from leaving before they take action. If you want, I can show you the exact leak points and what I would fix first in 15 minutes.`,
        best_send_window_local: "Tue-Thu 8:00-10:00 AM local",
      })),
    },
  };

  return applyDeterministicLeaks(analysis, host);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (!isInternalCall(req)) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const { url, tier } = await req.json();
    const publicWebsiteOnly = ["website_report", "digital_snapshot", "strategy_blueprint"].includes(tier);
    if (!url) {
      return new Response(JSON.stringify({ error: "URL is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const FIRECRAWL_API_KEY = Deno.env.get("FIRECRAWL_API_KEY") || "";

    let formattedUrl = url.trim();
    if (!formattedUrl.startsWith("http://") && !formattedUrl.startsWith("https://")) {
      formattedUrl = `https://${formattedUrl}`;
    }
    if (!isPublicHttpUrl(formattedUrl)) {
      return new Response(JSON.stringify({ error: "A public website URL is required." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Easter egg: detect Aetheris own domain
    const parsedHost = new URL(formattedUrl).hostname.replace(/^www\./, "").toLowerCase();

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // ----- DETERMINISTIC CACHE -----
    // If this host has been scanned before, return the FIRST stored analysis so
    // every subsequent scan of the same company shows identical results.
    if (parsedHost !== "aetheris.technology" && parsedHost !== "aetheristechnology.lovable.app") {
      try {
        const hostPattern = encodeURIComponent(`%${parsedHost}%`);
        const cacheRes = await fetch(
          `${supabaseUrl}/rest/v1/website_scans?select=gaps,url,created_at&url=ilike.${hostPattern}&order=created_at.asc&limit=1`,
          { headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` } }
        );
        if (cacheRes.ok) {
          const rows = await cacheRes.json();
          const cached = Array.isArray(rows) && rows[0]?.gaps;
          // Invalidate stale cache: older scans only produced 2-3 leaks. Force a
          // fresh forensic run if the cached report is below today's standard.
          const cachedGapCount = Array.isArray(cached?.gaps) ? cached.gaps.length : 0;
          if (cached && typeof cached === "object" && cached.score != null && cachedGapCount >= 10) {
            console.log("Returning cached scan for host:", parsedHost);
            return new Response(JSON.stringify(publicWebsiteOnly ? { ...safePublicWebsitePaidView(cached), _cached: true } : { ...cached, _cached: true }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }
      } catch (e) {
        console.warn("Scan cache lookup failed, continuing with fresh scan:", e);
      }
    }

    if (parsedHost === "aetheris.technology" || parsedHost === "aetheristechnology.lovable.app") {
      const easterEgg = {
        score: 97,
        grade: "A+",
        companyName: "Aetheris AI",
        executiveSummary: "Nice try. You just pointed the cannon at the people who built it. Aetheris Technology operates at a diagnostic-grade level of strategic architecture — the same system producing this report was engineered in-house. There are no revenue leaks here. Only leverage.",
        gaps: [
          {
            category: "Meta",
            severity: "info",
            title: "You Can't Use My Own Tricks Against Me",
            description: "This scanner was built by Aetheris AI. Scanning our own site is like asking the locksmith to pick his own lock — he already knows where every pin sits. The architecture, messaging, conversion flow, and technical SEO were designed by the same system generating this report.",
            annualCost: "$0",
            recommendedFix: "Scan your own website instead — that's where the gaps are.",
            projectedROI: "∞",
          },
          {
            category: "Brand Consistency",
            severity: "info",
            title: "Strategic Architecture: Operating as Designed",
            description: "Every element on aetheris.technology — from the copy cadence to the CTA placement to the schema markup — was intentionally engineered for conversion. The site serves as a living case study of what we build for clients.",
            annualCost: "$0",
            recommendedFix: "No fix needed. This is the standard.",
            projectedROI: "N/A",
          },
        ],
        roadmap: [
          { month: "Month 1", action: "Scan YOUR website instead", estimatedCost: "$0", projectedRecovery: "Let's find out" },
        ],
        roiTable: [
          { category: "Aetheris Operations", currentWaste: "$0", projectedRecovery: "Already optimized" },
        ],
        nextSteps: [
          "Enter your own website URL above and see what we find.",
          "Book a call if you want the full diagnostic treatment.",
          "Stop trying to reverse-engineer the magician — hire him.",
        ],
        competitiveBrief: "Aetheris AI built this tool. Scanning it is flattering, but the real value is pointing it at your business. We already know what's under our hood.",
      };

      return new Response(JSON.stringify(easterEgg), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.log("Scanning URL:", formattedUrl);

    async function firecrawlScrape(opts: { onlyMainContent: boolean; waitFor: number; timeout: number; }, wallMs = 18_000) {
      try {
        const res = await fetch("https://api.firecrawl.dev/v1/scrape", {
          method: "POST",
          signal: AbortSignal.timeout(wallMs),
          headers: {
            Authorization: `Bearer ${FIRECRAWL_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            url: formattedUrl,
            formats: ["markdown", "links"],
            onlyMainContent: opts.onlyMainContent,
            waitFor: opts.waitFor,
            timeout: opts.timeout,
            blockAds: true,
            removeBase64Images: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok && data?.success !== false, data };
      } catch (e) {
        return { ok: false, data: { error: (e as Error)?.message || "scrape_aborted", code: "SCRAPE_TIMEOUT" } };
      }
    }

    let attempt = await internalScrape(formattedUrl);

    if (!attempt.ok && FIRECRAWL_API_KEY) {
      attempt = await firecrawlScrape({ onlyMainContent: true, waitFor: 0, timeout: 8000 }, 9_000);
    }

    if (!attempt.ok && FIRECRAWL_API_KEY) {
      console.warn("External scrape first attempt failed, retrying:", attempt.data?.code || attempt.data?.error);
      attempt = await firecrawlScrape({ onlyMainContent: true, waitFor: 0, timeout: 6000 }, 7_000);
    }

    // DNS fallback: toggle www. prefix and retry once
    if (!attempt.ok && attempt.data?.code === "SCRAPE_DNS_RESOLUTION_ERROR" && FIRECRAWL_API_KEY) {
      try {
        const u = new URL(formattedUrl);
        u.hostname = u.hostname.startsWith("www.")
          ? u.hostname.replace(/^www\./, "")
          : `www.${u.hostname}`;
        const altUrl = u.toString();
        console.warn("DNS failed, retrying with alternate hostname:", altUrl);
        formattedUrl = altUrl;
        attempt = await internalScrape(formattedUrl);
        if (!attempt.ok) attempt = await firecrawlScrape({ onlyMainContent: true, waitFor: 0, timeout: 6000 }, 7_000);
      } catch (_) { /* ignore */ }
    }


    const scrapeData = attempt.data;

    if (!attempt.ok) {
      console.warn("Crawler could not extract enough content; returning deterministic shell:", scrapeData);
      const fallback = buildDeterministicAnalysis("", [], { title: parsedHost, description: "" }, formattedUrl, parsedHost);
      fallback._fallback = true;
      fallback._fallbackReason = "The site limited automated extraction, so Aetheris returned a conservative public-signal report instead.";
      return new Response(JSON.stringify(publicWebsiteOnly ? safePublicWebsitePaidView(fallback) : fallback), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const markdown = scrapeData.data?.markdown || scrapeData.markdown || "";
    const links = scrapeData.data?.links || scrapeData.links || [];
    const metadata = scrapeData.data?.metadata || scrapeData.metadata || {};

    console.log("Crawler successful; returning deterministic analyzer result.");

    const deterministic = buildDeterministicAnalysis(markdown, links, metadata, formattedUrl, parsedHost);
    await fetch(`${supabaseUrl}/rest/v1/website_scans`, {
      method: "POST",
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ url: formattedUrl, score: deterministic.score, gaps: deterministic }),
    });

    return new Response(JSON.stringify(deterministic), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY") || "";


    const callAi = async (model: string, timeoutMs: number) => fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "Lovable-API-Key": LOVABLE_API_KEY,
        "X-Lovable-AIG-SDK": "vercel-ai-sdk",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        ...(model === "openai/gpt-6-luna" ? { reasoning_effort: "none" } : {}),
        messages: [
          {
            role: "system",
            content: `${ENGLISH_OUTPUT_POLICY}\nYou are a senior digital strategist and website auditor for Aetheris Technology, an Indianapolis-based strategic business architecture firm. You produce Executive Diagnostic Reports that identify revenue leaks, operational gaps, and strategic opportunities. Be direct, specific, and reference actual content from the site. Every gap must include an estimated annual cost and a projected ROI from fixing it. CURRENCY RULE (NON-NEGOTIABLE): every dollar figure, leak estimate, ROI, cost, or recovery must be in US Dollars (USD), formatted like $1,200 or $1.4M. Never use €, £, ¥, EUR, GBP, CAD, AUD, or any other currency.`,
          },
          {
            role: "user",
            content: `Produce a full Executive Diagnostic Report for this website.

URL: ${formattedUrl}
Title: ${metadata.title || "Unknown"}
Description: ${metadata.description || "None found"}
Number of links found: ${links.length}

Page content (markdown):
${markdown.slice(0, 6000)}

Return a comprehensive analysis using the website_diagnostic_report function. Be extremely specific — reference actual page elements, missing sections, weak copy, and real business impact. Every gap needs a dollar estimate for annual revenue leak and projected recovery.

For the executive summary: provide an overall letter grade (A-F), estimate total annual revenue leak, and give a 2-3 sentence positioning assessment.

For gaps: include 12-16 findings across categories (SEO, CTA, Messaging, Mobile, Speed, Brand Consistency, Content, Lead Capture). Each gap needs: category, severity, title, detailed description (3-4 sentences), estimated annual cost of the gap, leadsLostPerMonth (qualified leads currently bleeding because of THIS gap, range), leadsRecoverablePerMonth (what fixing it brings back, range), recommended fix, and projected ROI percentage from fixing it. Be conservative but specific — base lead counts on observable traffic signals + industry conversion benchmarks for this vertical/size.

For LEAD_IMPACT (CRITICAL): give totals across all gaps — currentLeadsLostPerMonth, recoverableLeadsPerMonth, dollarPerLead (revenue per closed lead given their apparent model), and a 1-2 sentence assumptionsNote explaining the math.

For REP_TALK_TRACK (CRITICAL — this is what the rep will read off the call): build a tailor-made talking script using the ACTUAL company name, the #1 leak title, the dollar leak range, and the leads/mo recoverable. No generic copy. Cover: cold_call_opener, voicemail, cold_email (with Subject line), linkedin_dm, in_person_pitch, 5 forensic discovery_questions tied to specific leaks, 3 objection_handles, and the close_ask. Every script must cite at least one specific gap title AND a dollar figure AND a lead count from this report.

For the roadmap: create a 6-month implementation plan with monthly actions, estimated costs, and projected revenue recovery.

For ROI projections: break down by category showing current annual waste vs projected recovery after fixes.

For next steps: provide 5 prioritized action items.

For competitive brief: a 2-3 sentence assessment of their competitive digital positioning.

For OUTREACH (CRITICAL — the sales rep depends on this): based on observable evidence from the actual site content (tone of copy, presence/absence of phone numbers, contact forms, chat widgets, "book a call" CTAs, team bios, founder voice, formality of language, response-time promises, social proof style, industry conventions), recommend whether the rep should CALL or EMAIL first. Be blunt and evidence-based — cite specific signals from the site. Fill every outreach field.

For EMAIL_TIMING (CRITICAL): infer the prospect's timezone from their stated location/area-served/phone area code, then recommend the optimal email send windows tailored to THIS specific business. Account for: (1) industry rhythm — e.g. trades/field-service owners check email 6-8am or after 5pm; B2B SaaS execs scan inbox 7-9am and 4-6pm; healthcare/legal mid-morning; restaurants between lunch and dinner rush (2-4pm); retail off-peak; (2) company size — solo/owner-operator vs. mid-market with assistants gatekeeping; (3) location/timezone — give windows in the PROSPECT'S local time AND ET; (4) day-of-week — avoid Mondays before 10am and Friday afternoons for most; Tue/Wed/Thu are prime for B2B; Sundays evenings work for owner-operators planning their week; (5) seasonality if relevant (tax season for accountants, summer for HVAC, etc.); (6) avoid times derived from on-site signals (e.g. "office closed Fridays" banner). Cite the evidence behind each window.

For TOUCHPOINT_PLAN (CRITICAL — this populates the rep's calendar with fully-written outreach): produce EXACTLY 5 touches in order at day_offset 0, 3, 7, 14, 21. For EACH touch: pick the channel that fits this prospect and that step in the cadence (mix call/email/linkedin/voicemail/text — don't repeat the same channel 5 times unless evidence demands it); write a specific subject_or_opener referencing something concrete from the site; write 3-5 talking_points that EACH cite a specific gap/leak you found above (use the actual gap title or dollar figure — no generic copy); write 2 objection_handles with one-line responses; write a single cta; write a complete ready-to-send full_script (email body, voicemail script, or call talk-track — 80-180 words, ready to copy-paste with no edits); write a why_now line explaining why this channel at this point in the cadence; write the best_send_window_local in the prospect's local time. The 5-touch sequence should escalate logically: open with insight → reinforce with data → social proof / case → direct challenge / value reframe → breakup. Reference real leaks from the gaps array in this same report.`,
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "website_diagnostic_report",
              description: "Return a full executive diagnostic report",
              parameters: {
                type: "object",
                properties: {
                  signals: {
                    type: "object",
                    description: "OBSERVABLE signals only — fill from evidence in the scraped content. The numeric score is computed in code from these signals, NOT returned by you.",
                    properties: {
                      has_phone: { type: "boolean" },
                      has_email: { type: "boolean" },
                      has_contact_form: { type: "boolean" },
                      has_calendar_link: { type: "boolean" },
                      cta_strength: { type: "number", description: "0=none, 5=multiple prominent specific CTAs" },
                      lead_magnet_present: { type: "boolean" },
                      value_prop_clarity: { type: "number", description: "0=unclear, 5=instantly obvious what they sell and to whom" },
                      content_depth: { type: "number", description: "0=brochure, 5=deep blog / library / playbooks" },
                      has_case_studies: { type: "boolean" },
                      has_title_tag: { type: "boolean" },
                      has_meta_description: { type: "boolean" },
                      has_schema: { type: "boolean" },
                      uses_responsive: { type: "boolean" },
                      fast_first_paint: { type: "boolean" },
                      brand_consistency: { type: "number", description: "0=mismatched, 5=cohesive identity" },
                      industry_fit: { type: "string", enum: ["high","medium","low","unknown"], description: "Fit for Aetheris forensic-ops engagement: high=ops-heavy SMB, low=enterprise/freelancer/non-profit" },
                      revenue_band: { type: "string", enum: ["<500k","500k-2M","2M-10M","10M+","unknown"] },
                    },
                    required: ["has_phone","has_email","has_contact_form","cta_strength","value_prop_clarity","content_depth","industry_fit","revenue_band"],
                  },
                  grade: { type: "string", description: "Letter grade A-F" },
                  companyName: { type: "string", description: "Company name extracted from site" },
                  executiveSummary: { type: "string", description: "2-3 paragraph executive summary with overall assessment, revenue leak estimate, and positioning" },
                  gaps: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        category: { type: "string", enum: ["SEO", "CTA", "Messaging", "Mobile", "Speed", "Brand Consistency", "Content", "Lead Capture"] },
                        severity: { type: "string", enum: ["critical", "warning", "info"] },
                        title: { type: "string" },
                        description: { type: "string" },
                        annualCost: { type: "string", description: "Estimated annual revenue leak e.g. '$12,000 - $24,000'" },
                        leadsLostPerMonth: { type: "string", description: "Estimated qualified leads currently lost per month due to THIS gap, as a range e.g. '6-12 leads/mo'. Base it on observable traffic signals, industry conversion benchmarks, and the severity of the gap." },
                        leadsRecoverablePerMonth: { type: "string", description: "Qualified leads per month that would be recovered if THIS gap is fixed, as a range e.g. '4-9 leads/mo'. Usually 50-80% of leadsLostPerMonth depending on fix realism." },
                        recommendedFix: { type: "string", description: "Specific actionable fix" },
                        projectedROI: { type: "string", description: "Projected ROI percentage from fixing e.g. '150-300%'" },
                      },
                      required: ["category", "severity", "title", "description", "annualCost", "leadsLostPerMonth", "leadsRecoverablePerMonth", "recommendedFix", "projectedROI"],
                    },
                  },
                  leadImpact: {
                    type: "object",
                    description: "Aggregate lead-flow impact across all gaps. Lead counts are MONTHLY.",
                    properties: {
                      currentLeadsLostPerMonth: { type: "string", description: "Total qualified leads currently lost across all gaps, e.g. '35-60 leads/mo'" },
                      recoverableLeadsPerMonth: { type: "string", description: "Total qualified leads recoverable if top fixes ship, e.g. '20-40 leads/mo'" },
                      dollarPerLead: { type: "string", description: "Estimated revenue per recovered lead given the apparent business model, e.g. '$1,200 per closed lead'" },
                      assumptionsNote: { type: "string", description: "1-2 sentence note on how these numbers were derived (traffic signals, industry benchmarks, deal size assumption)." },
                    },
                    required: ["currentLeadsLostPerMonth", "recoverableLeadsPerMonth", "dollarPerLead", "assumptionsNote"],
                  },
                  repTalkTrack: {
                    type: "object",
                    description: "Tailor-made talking script for the sales rep, built FROM the specific leaks, dollar loss, and lead loss found in THIS report. Must name the company, cite the #1 leak, the dollar range, and the lead recovery number. No generic copy.",
                    properties: {
                      cold_call_opener: { type: "string", description: "30-second cold opener naming the company, the #1 leak found, and the monthly leads being lost. End with a permission-to-continue question. 4-6 sentences." },
                      voicemail: { type: "string", description: "20-second voicemail script citing the dollar leak range and the lead loss. End with a clear callback ask." },
                      cold_email: { type: "string", description: "100-160 word cold email. Subject line on first line prefixed 'Subject: '. Body cites the top 2 gaps by title, the monthly dollar leak, and the leads/mo recoverable if fixed. Single CTA at the end (15-minute call)." },
                      linkedin_dm: { type: "string", description: "60-90 word LinkedIn opener referencing the specific leak and lead loss. No pitch." },
                      in_person_pitch: { type: "string", description: "60-90 second in-person / Zoom pitch script. Structure: (1) name the company + leak, (2) cite dollar loss AND lead loss, (3) state recoverable leads, (4) ask for the diagnostic." },
                      discovery_questions: { type: "array", items: { type: "string" }, description: "5 forensic discovery questions tied directly to the leaks found (e.g. 'Your contact page has no phone — how are inbound calls getting to you today?')" },
                      objection_handles: { type: "array", items: { type: "string" }, description: "3 likely pushbacks with one-line responses, formatted 'Pushback: ... → Response: ...'" },
                      close_ask: { type: "string", description: "The exact one-sentence ask: book the Forensic Diagnostic with the dollar/lead recovery as the carrot." },
                    },
                    required: ["cold_call_opener", "voicemail", "cold_email", "in_person_pitch", "discovery_questions", "objection_handles", "close_ask"],
                  },
                  roadmap: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        month: { type: "string", description: "e.g. 'Month 1'" },
                        action: { type: "string" },
                        estimatedCost: { type: "string" },
                        projectedRecovery: { type: "string" },
                      },
                      required: ["month", "action", "estimatedCost", "projectedRecovery"],
                    },
                  },
                  roiTable: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        category: { type: "string" },
                        currentWaste: { type: "string" },
                        projectedRecovery: { type: "string" },
                      },
                      required: ["category", "currentWaste", "projectedRecovery"],
                    },
                  },
                  nextSteps: {
                    type: "array",
                    items: { type: "string" },
                    description: "5 prioritized action items",
                  },
                  competitiveBrief: { type: "string", description: "2-3 sentence competitive positioning assessment" },
                  outreach: {
                    type: "object",
                    description: "Evidence-based recommendation on whether to call or email first, with persona read and opening script. Must reference actual site signals.",
                    properties: {
                      recommended_channel: { type: "string", enum: ["call", "email"], description: "Which to do FIRST" },
                      channel_confidence: { type: "string", enum: ["high", "medium", "low"] },
                      why_this_channel: { type: "string", description: "2-3 sentences citing specific observable evidence from the site (e.g. 'phone number featured in header', 'no contact form, only email', 'formal corporate tone suggests written first contact')" },
                      secondary_channel: { type: "string", description: "Backup channel if first doesn't land, with timing" },
                      best_time_to_reach: { type: "string", description: "Specific window with reasoning, e.g. 'Tue-Thu 9-11am ET — owner-operator likely on jobsites afternoons'" },
                      persona_read: { type: "string", description: "What the site reveals about the decision-maker's personality and pressures" },
                      tone_to_use: { type: "string", description: "e.g. 'blunt operator', 'warm consultative', 'data-driven peer'" },
                      do_not_do: { type: "array", items: { type: "string" }, description: "2-3 anti-patterns specific to this prospect" },
                      first_touch_script: { type: "string", description: "Ready-to-send 2-4 sentence opener referencing something specific found on their site" },
                      email_timing: {
                        type: "object",
                        description: "Location/industry/size-tailored email send windows. Cite evidence behind each window.",
                        properties: {
                          inferred_timezone: { type: "string", description: "e.g. 'America/Indiana/Indianapolis (ET)' — infer from address, area-served, phone area code" },
                          timezone_evidence: { type: "string", description: "What on the site revealed the timezone (address block, phone area code, service-area page, etc.)" },
                          inferred_industry: { type: "string", description: "Specific industry vertical used to pick rhythm, e.g. 'residential HVAC', 'B2B SaaS', 'boutique law firm'" },
                          inferred_company_size: { type: "string", enum: ["solo", "small (2-10)", "mid (11-50)", "large (51-200)", "enterprise (200+)"], description: "Inferred from team page, office count, client logos" },
                          size_evidence: { type: "string", description: "What signals revealed size (team page count, multi-location, enterprise logos, etc.)" },
                          best_send_windows: {
                            type: "array",
                            description: "Top 2-4 send windows ranked best→good, in prospect local time AND ET",
                            items: {
                              type: "object",
                              properties: {
                                day: { type: "string", description: "e.g. 'Tuesday', 'Tue-Thu', 'Sunday evening'" },
                                local_time: { type: "string", description: "Window in prospect local time, e.g. '6:30-7:45 AM CT'" },
                                eastern_time: { type: "string", description: "Same window converted to ET, e.g. '7:30-8:45 AM ET'" },
                                reasoning: { type: "string", description: "Why this window for THIS prospect — cite industry/size/site evidence" },
                              },
                              required: ["day", "local_time", "eastern_time", "reasoning"],
                            },
                          },
                          avoid_windows: {
                            type: "array",
                            description: "Specific times to NOT send and why (e.g. 'Mon before 10am — Monday inbox triage')",
                            items: { type: "string" },
                          },
                          subject_line_angle: { type: "string", description: "Suggested subject-line angle that matches the timing context (e.g. early-AM = scannable/short; evening = thoughtful question)" },
                          follow_up_cadence: { type: "string", description: "Recommended follow-up rhythm tuned to this prospect (e.g. '3 touches over 9 days: Tue AM, Thu PM, following Mon AM')" },
                          seasonality_note: { type: "string", description: "Optional seasonal factor if industry-relevant; empty string if none" },
                        },
                        required: ["inferred_timezone", "inferred_industry", "inferred_company_size", "best_send_windows", "avoid_windows", "subject_line_angle", "follow_up_cadence"],
                      },
                      touchpoint_plan: {
                        type: "array",
                        description: "EXACTLY 5 fully-written outreach touches (day_offset 0,3,7,14,21). Each touch is ready to drop on a calendar and run with zero editing. Talking points MUST cite specific gaps from this report.",
                        items: {
                          type: "object",
                          properties: {
                            step: { type: "number", description: "1-5" },
                            day_offset: { type: "number", description: "Days from Touch 1 (0, 3, 7, 14, 21)" },
                            channel: { type: "string", enum: ["call", "email", "linkedin", "voicemail", "text"] },
                            why_now: { type: "string", description: "Why this channel at this point in the cadence (1 sentence)" },
                            subject_or_opener: { type: "string", description: "Exact subject line (email) or first line (call/voicemail/LinkedIn/text)" },
                            talking_points: { type: "array", items: { type: "string" }, description: "3-5 bullets, each citing a specific gap/leak/dollar figure from THIS report" },
                            objection_handles: { type: "array", items: { type: "string" }, description: "2 likely pushbacks with one-line responses, formatted 'Pushback: ... → Response: ...'" },
                            cta: { type: "string", description: "Single ask for this touch (e.g. '15-min Tue/Wed teardown call')" },
                            full_script: { type: "string", description: "Complete ready-to-send body — 80-180 words. No placeholders. Sign as Aetheris operator." },
                            best_send_window_local: { type: "string", description: "Exact send window in prospect local time, e.g. 'Tue 7:15-8:00 AM CT'" },
                          },
                          required: ["step", "day_offset", "channel", "why_now", "subject_or_opener", "talking_points", "cta", "full_script", "best_send_window_local"],
                        },
                      },
                    },
                    required: ["recommended_channel", "channel_confidence", "why_this_channel", "best_time_to_reach", "persona_read", "tone_to_use", "first_touch_script", "email_timing", "touchpoint_plan"],
                  },
                },
                required: ["signals", "grade", "companyName", "executiveSummary", "gaps", "leadImpact", "repTalkTrack", "roadmap", "roiTable", "nextSteps", "competitiveBrief", "outreach"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "website_diagnostic_report" } },
      }),
    });

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    // Keep total AI budget below the edge wall-clock. If the gateway is slow,
    // return the deterministic scan instead of letting the tool hang/fail.
    // Lowest-cost Lovable text model first; more expensive fallback only if
    // the budget model fails, so an executive report is not silently blank.
    const models: Array<{ id: string; timeoutMs: number }> = [
      { id: "openai/gpt-6-luna", timeoutMs: 25_000 },
      { id: "google/gemini-2.5-flash", timeoutMs: 20_000 },
    ];
    let aiResponse: Response | null = null;
    let lastErrText = "";
    let hardStopStatus = 0; // 402 = credits exhausted, stop everything
    outer: for (const m of models) {
      try {
        aiResponse = await callAi(m.id, m.timeoutMs);
      } catch (err: any) {
        lastErrText = err instanceof Error ? err.message : String(err);
        console.error(`AI gateway request failed (model=${m.id}):`, lastErrText);
        aiResponse = null;
        continue;
      }
      if (!aiResponse) continue;
      if (aiResponse.ok) break outer;
      lastErrText = await aiResponse.clone().text();
      console.error(`AI gateway error (model=${m.id}):`, aiResponse.status, lastErrText);
      if (aiResponse.status === 402) { hardStopStatus = 402; break outer; }
      // 429/5xx/etc — try the next model immediately
    }
    if (hardStopStatus === 0 && aiResponse && !aiResponse.ok && aiResponse.status === 429) {
      // treat exhausted retries on 429 as "try again later"
      hardStopStatus = 429;
    }

    if (!aiResponse || !aiResponse.ok) {
      const status = aiResponse?.status ?? 503;
      console.error("AI gateway final failure:", status, lastErrText);

      if (status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited. Please try again in a moment." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const fallback = buildDeterministicAnalysis(markdown, links, metadata, formattedUrl, parsedHost);
      fallback._fallback = true;
      fallback._fallbackReason = status === 503
        ? "AI gateway temporarily unavailable; deterministic scan returned instead."
        : "AI analysis failed; deterministic scan returned instead.";

      await fetch(`${supabaseUrl}/rest/v1/website_scans`, {
        method: "POST",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          url: formattedUrl,
          score: fallback.score,
          gaps: fallback,
        }),
      });

      return new Response(JSON.stringify(publicWebsiteOnly ? safePublicWebsitePaidView(fallback) : fallback), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = await aiResponse.json();
    console.log("AI response received");

    let analysis: any = { score: null, grade: "?", companyName: "Unknown", executiveSummary: "", gaps: [], roadmap: [], roiTable: [], nextSteps: [], competitiveBrief: "", signals: null };
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (toolCall?.function?.arguments) {
      try {
        analysis = JSON.parse(toolCall.function.arguments);
      } catch (e) {
        console.error("Failed to parse tool call arguments:", e);
      }
    }

    // DETERMINISTIC SCORE — math, not vibes. Ignore any score the AI tries to send.
    const breakdown = computeWebsiteScore(analysis?.signals, analysis?.gaps || [], (markdown || "").length);
    analysis.score = breakdown.total;
    analysis.score_breakdown = breakdown.parts;
    if (breakdown.reason) analysis.score_reason = breakdown.reason;
    analysis.grade = gradeFromScore(breakdown.total);

    // Override AI dollar figures with deterministic per-domain math so reps
    // never see the score hold steady while the leak number drifts. Use a
    // safe fallback when the score is null (insufficient evidence).
    analysis = applyDeterministicLeaks(analysis, parsedHost);

    // Save to database - store full report in gaps column (first scan only is reused later)


    await fetch(`${supabaseUrl}/rest/v1/website_scans`, {
      method: "POST",
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        url: formattedUrl,
        score: analysis.score,
        gaps: analysis,
      }),
    });

    return new Response(JSON.stringify(publicWebsiteOnly ? safePublicWebsitePaidView(analysis) : analysis), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("scan-website error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
