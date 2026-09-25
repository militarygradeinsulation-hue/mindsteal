// Synthetic demo data. All people and companies are fictional.
import type { AppState, Mindprint, SourceDocument, Subject, ScanSnapshot, Goal, StakeholderRole } from "./types";
import { extractEvidence } from "./extract";
import { SCORING } from "./scoring";

type Src = Omit<SourceDocument, "id" | "reliability" | "observationType"> & { observationType?: SourceDocument["observationType"] };

function mk(id: string, subject: Subject, goal: Goal, srcs: Src[], extra: Partial<Mindprint> & { prev: Omit<ScanSnapshot, "id"> }, role: StakeholderRole = "Unassigned"): Mindprint {
  const sources: SourceDocument[] = srcs.map((s, i) => ({
    ...s, id: `${id}_src${i}`, observationType: s.observationType ?? "observed", reliability: SCORING.sourceReliability[s.type],
  }));
  const { prev, ...rest } = extra;
  return {
    id, subject, goal, depth: "Full Intelligence", sources, evidence: extractEvidence(sources),
    createdAt: "2026-06-02T15:00:00Z", updatedAt: "2026-09-21T15:00:00Z", demo: true, favorite: false, pinned: false,
    tags: [], stakeholderRole: role, stakeholderRoleSource: role === "Unassigned" ? undefined : "user",
    snapshots: [{ id: `${id}_snap0`, ...prev }], crmStatus: "not_synced", ...rest,
  };
}

const dana = mk("mp_dana", {
  name: "Dana Whitlock", headline: "COO, Halvern Logistics · Innovation in freight operations", role: "Chief Operating Officer",
  company: "Halvern Logistics", location: "Columbus, OH", linkedinUrl: "https://www.linkedin.com/in/demo-dana-whitlock",
}, "Sell", [
  { type: "linkedin_post", name: "LinkedIn post — on-time delivery", date: "2026-09-12", text: "We moved on-time delivery from 91% to 97.4% in two quarters. No new software. Just ownership, a daily 15-minute standup, and one metric every team could see. Execution beats strategy decks every time. The answer is discipline, plain and simple." },
  { type: "linkedin_post", name: "LinkedIn post — vendor pitches", date: "2026-08-30", text: "Confession: I delete vendor emails that say 'AI-powered transformation'. Show me the cost per load before and after. Show me a customer who ran it for 90 days. Hype is not a business case. If you can't give me the payback period in the first paragraph, we are done." },
  { type: "linkedin_post", name: "LinkedIn post — cycle time", date: "2026-08-14", text: "Dock-to-stock cycle time is down 22% across our Midwest network. The team owns this win. Every site lead had the same checklist, the same cadence, the same standard. Consistency is the strategy." },
  { type: "linkedin_post", name: "LinkedIn post — pilots", date: "2026-07-21", text: "Every new system at Halvern starts as a 30-day pilot in one yard. If it saves time for drivers and dispatchers, we scale it. If it doesn't, we kill it fast. Implementation risk is the real risk. Rollout is where good ideas go to die." },
  { type: "linkedin_post", name: "LinkedIn post — peers", date: "2026-07-02", text: "Spent the day with fellow COOs from three carriers. Same problem everywhere: driver retention and detention time. I trust what peers have actually implemented far more than any analyst report." },
  { type: "linkedin_post", name: "LinkedIn post — board", date: "2026-06-18", text: "Our board approved the network consolidation plan. We will close two cross-docks by Q1. It must be done without a single missed customer SLA. Accountability sits with me." },
  { type: "article", name: "Freight Weekly interview", url: "https://example.com/freight-weekly/whitlock", date: "2026-05-10", text: "Whitlock is blunt about technology. 'I have seen too many integrations fail because nobody owned the migration. Before I sign anything, I want to know who on your side owns the outcome, what the rollout looks like week by week, and what happens when it breaks at 3am.' She measures everything. 'If it isn't measured, it doesn't exist. Our margin per mile improved 4.1 points because we stopped guessing.' She describes her style as direct. 'I would rather hear a hard truth in the first five minutes than a polished story in the last five.'" },
  { type: "podcast_transcript", name: "Supply Chain Operators podcast, ep. 212", date: "2026-04-03", text: "Honestly, the best operators I know are allergic to complexity. Here's the thing: if my dispatchers need a two-hour training, the tool has already lost. We ran a pilot last spring on route optimization and saved 11% on empty miles, but adoption was the fight, not the algorithm. I ask every vendor the same question. What does week three look like? Not week one, week three, when the novelty is gone." },
  { type: "company_bio", name: "Halvern Logistics leadership page", url: "https://example.com/halvern/leadership", date: "2026-01-15", text: "Dana Whitlock leads operations across 40 facilities and 2,300 team members. She is known for driving innovation in freight operations and for building a culture of ownership. Before Halvern, she spent 14 years in operations roles in logistics." },
  { type: "linkedin_post", name: "LinkedIn post — hiring", date: "2026-09-18", text: "We're hiring two regional operations directors. You will own a P&L, a network of sites and a scorecard that is published every Monday. If transparency makes you nervous, this is not the role." },
], {
  favorite: true, pinned: true, tags: ["freight", "Q4 target"], folder: "Enterprise pipeline", assignee: "Joseph",
  prev: { date: "2026-03-01T12:00:00Z", headline: "VP Operations, Halvern Logistics", role: "VP Operations", company: "Halvern Logistics", topics: ["delivery", "pilot", "drivers", "safety"], overall: 58, evidenceCount: 19, spectrum: { directness: 35, length: 45, register: 40, mode: 60, level: 60, stance: 58, voice: 60 }, language: { numbersRate: 28, questionRate: 12, teamRate: 40, avgSentenceLength: 15 } },
}, "Economic");

const elliot = mk("mp_elliot", {
  name: "Elliot Brand", headline: "Director of IT Systems, Halvern Logistics", role: "Director of IT Systems",
  company: "Halvern Logistics", linkedinUrl: "https://www.linkedin.com/in/demo-elliot-brand",
}, "Sell", [
  { type: "linkedin_post", name: "LinkedIn post — integrations", date: "2026-09-04", text: "Every new platform we evaluate has to pass three tests: clean API documentation, a real integration with our TMS, and a security review that doesn't take six months. Architecture debt is the silent tax on operations." },
  { type: "linkedin_post", name: "LinkedIn post — migration", date: "2026-07-28", text: "We finished the warehouse system migration with zero downtime. It took a phased rollout across 12 sites, a detailed runbook and a lot of late nights. Grateful for a team that treats process like craft." },
  { type: "linkedin_post", name: "LinkedIn post — vendors", date: "2026-06-11", text: "Vendors, please send me your system architecture diagram before the demo, not after. I want to see the data flow, the failure modes and the latency under load. What happens when the integration breaks?" },
  { type: "linkedin_post", name: "LinkedIn post — team", date: "2026-05-02", text: "Proud of our infrastructure team. We cut incident response time by 38% by standardizing our on-call checklist and publishing the metrics every week." },
], {
  tags: ["freight", "technical"], folder: "Enterprise pipeline",
  prev: { date: "2026-02-10T12:00:00Z", headline: "Senior Manager, IT, Halvern Logistics", role: "Senior Manager, IT", company: "Halvern Logistics", topics: ["migration", "security"], overall: 34, evidenceCount: 8, spectrum: { directness: 50, length: 60, register: 55, mode: 55, level: 55, stance: 50, voice: 55 }, language: { numbersRate: 20, questionRate: 20, teamRate: 45, avgSentenceLength: 20 } },
}, "Technical");

const marcus = mk("mp_marcus", {
  name: "Marcus Oyelaran", headline: "Chief Product Officer, Veridane Systems · Building the future of care coordination software", role: "Chief Product Officer",
  company: "Veridane Systems", location: "Austin, TX", linkedinUrl: "https://www.linkedin.com/in/demo-marcus-oyelaran",
}, "Partner", [
  { type: "linkedin_post", name: "LinkedIn post — joined Veridane", date: "2026-08-25", text: "Excited to announce I've joined Veridane Systems as Chief Product Officer. I remember sitting in a waiting room years ago watching a nurse re-enter the same information into four systems. That story is why I'm here. Together, we're going to reinvent how care teams coordinate." },
  { type: "linkedin_post", name: "LinkedIn post — product vision", date: "2026-09-10", text: "What if the best product strategy is the one that removes screens instead of adding them? I keep coming back to that question. Our north star for the next decade is simple: give clinicians back an hour a day. How would you measure that?" },
  { type: "linkedin_post", name: "LinkedIn post — experiments", date: "2026-09-16", text: "We launched three experiments this month with partner clinics. Two failed, one surprised us. That's the point. Learning speed is the only moat that compounds, like a flywheel that gets harder to stop." },
  { type: "linkedin_post", name: "LinkedIn post — team culture", date: "2026-09-20", text: "We're hiring product managers who are curious, humble and a little obsessed with users. I believe great product teams are built on trust and autonomy, not on control. Join us." },
  { type: "linkedin_post", name: "LinkedIn post — partners", date: "2026-07-14", text: "The best partnerships I've been part of started with a shared problem, not a contract. When two teams align on the same customer pain, the roadmap writes itself. Grateful to every partner who took a chance on a prototype." },
  { type: "podcast_transcript", name: "Product Futures podcast", date: "2026-06-05", text: "Look, early in my career I shipped a feature nobody used and it taught me more than any success. I think product leaders need to hold two ideas at once: a bold long-term vision and a humble weekly practice of talking to customers. Haha, my team jokes that I can't go a meeting without asking 'what did we learn?' Strategy is really a series of bets. You sequence them so the cheap ones come first." },
  { type: "article", name: "Veridane blog — Why interoperability", url: "https://example.com/veridane/blog/interop", date: "2026-09-01", text: "Care coordination is a systems problem disguised as a software problem. We believe the category will be won by whoever makes integration invisible. That requires patience, cross-functional alignment and partners who share the long-term vision." },
  { type: "company_bio", name: "Veridane leadership page", url: "https://example.com/veridane/team", date: "2026-08-26", text: "Marcus Oyelaran is a people-first product leader with a track record of building human-centered software. He leads product, design and research." },
], {
  pinned: true, tags: ["partnership", "new role"], folder: "Partnerships",
  prev: { date: "2026-04-15T12:00:00Z", headline: "VP Product, Clarimed", role: "VP Product", company: "Clarimed", topics: ["roadmap", "design", "research"], overall: 52, evidenceCount: 22, spectrum: { directness: 62, length: 55, register: 35, mode: 30, level: 40, stance: 35, voice: 65 }, language: { numbersRate: 10, questionRate: 25, teamRate: 55, avgSentenceLength: 17 } },
});

const priya = mk("mp_priya", {
  name: "Priya Castellanos", headline: "VP Engineering, Northbeam Robotics · Data-driven engineering leadership", role: "VP Engineering",
  company: "Northbeam Robotics", location: "Pittsburgh, PA", linkedinUrl: "https://www.linkedin.com/in/demo-priya-castellanos",
}, "Recruit", [
  { type: "linkedin_post", name: "LinkedIn post — benchmarks", date: "2026-09-08", text: "Our perception stack now runs at 14ms p99 latency on edge hardware, down from 41ms. The detailed benchmark methodology, including the failure cases we haven't solved, is in the linked write-up. I'd rather publish the gaps than pretend they don't exist." },
  { type: "linkedin_post", name: "LinkedIn post — hype", date: "2026-08-19", text: "Every robotics demo video is a highlight reel. Ask for the intervention rate per 1,000 operating hours. Ask what the system does when the sensor data is noisy. Silver bullet claims are a signal to dig deeper, not to sign." },
  { type: "linkedin_post", name: "LinkedIn post — engineering culture", date: "2026-07-30", text: "Our engineers own their systems end to end, including on-call. Ownership with autonomy produces better architecture than any review board. We measure it: change failure rate dropped from 18% to 6% after we made that shift." },
  { type: "linkedin_post", name: "LinkedIn post — mentoring", date: "2026-07-01", text: "Mentoring three new engineering managers this quarter. The most common mistake I see is optimizing for looking busy instead of reducing system complexity. Clear written design docs are the highest-leverage habit I know." },
  { type: "article", name: "IEEE Spectrum guest column", url: "https://example.com/spectrum/castellanos", date: "2026-05-22", text: "Safety cases for autonomous systems must be built on data, not narrative. We maintain a standardized hazard log, a formal risk review for every release and a test matrix that covers 3,200 edge scenarios. Transparency about failure modes is how we earn trust with customers and regulators. Pilots should be designed as experiments with pre-registered success metrics." },
  { type: "video_transcript", name: "RoboOps Summit talk", date: "2026-03-14", text: "I'll be candid. The integration with customer infrastructure is harder than the robotics. Latency, network reliability, API contracts, security reviews. If a vendor tells you integration takes a week, ask them for the reference architecture and a customer you can call. We learned this through a painful pilot in 2024." },
  { type: "linkedin_post", name: "LinkedIn post — hiring", date: "2026-09-22", text: "We're hiring senior systems engineers for our fleet platform team. Open roles focus on distributed systems, simulation and reliability. You will have real ownership and a clear technical roadmap." },
], {
  tags: ["engineering", "hiring"], folder: "Talent",
  prev: { date: "2026-01-20T12:00:00Z", headline: "Director of Engineering, Northbeam Robotics", role: "Director of Engineering", company: "Northbeam Robotics", topics: ["perception", "latency", "safety"], overall: 55, evidenceCount: 20, spectrum: { directness: 40, length: 65, register: 60, mode: 75, level: 70, stance: 55, voice: 45 }, language: { numbersRate: 40, questionRate: 10, teamRate: 35, avgSentenceLength: 19 } },
});

export const SEED_STATE: AppState = {
  mindprints: [dana, marcus, priya, elliot],
  notes: [
    { id: "n1", mindprintId: "mp_dana", author: "Joseph", text: "Met briefly at a freight conference in 2025. She asked sharp questions about rollout timelines. (Private recollection — not evidence.)", createdAt: "2026-09-19T14:00:00Z", private: true },
  ],
  comments: [
    { id: "c1", mindprintId: "mp_dana", author: "Avery (Analyst)", text: "Payback math needs to be on slide 1 for this one.", createdAt: "2026-09-20T10:00:00Z" },
  ],
  audit: [
    { id: "a1", at: "2026-09-21T15:00:00Z", actor: "Joseph", action: "Rescanned Mindprint", target: "Dana Whitlock" },
    { id: "a2", at: "2026-09-20T10:00:00Z", actor: "Avery", action: "Commented", target: "Dana Whitlock" },
    { id: "a3", at: "2026-09-18T09:30:00Z", actor: "Joseph", action: "Created Mindprint", target: "Priya Castellanos" },
  ],
  queue: [],
  lenses: [
    { id: "lens_enterprise", name: "Enterprise buyer lens", description: "Weights proof, risk and implementation signals for complex B2B sales.", weights: { "proof.roi": 1.5, "risk.cautious": 1.2, "decision.implementation": 1.4, "trust.social": 1 } },
    { id: "lens_culture", name: "Leadership culture lens", description: "Weights autonomy, accountability and people signals for hiring conversations.", weights: { "lead.autonomy": 1.5, "lead.accountability": 1.2, "lead.culture": 1.3, "think.people": 1 } },
  ],
  playbooks: [
    { id: "pb1", name: "Evidence-first cold intro", goal: "Sell", body: "Result: [metric] for [similar company].\nWhy you: [observed priority].\nAsk: 20 minutes to walk through the numbers." },
    { id: "pb2", name: "Partnership opener", goal: "Partner", body: "Shared problem: [customer pain].\nWhat we bring: [capability].\nProposed first step: a small joint experiment." },
  ],
  reports: [{ id: "rep_dana_1", mindprintId: "mp_dana", version: 1, createdAt: "2026-09-21T15:10:00Z", overall: 0, evidenceCount: 0 }],
  shares: [],
  integrations: [
    { id: "hubspot", name: "HubSpot", category: "CRM", description: "Export briefs to contacts and deals.", status: "not_connected" },
    { id: "salesforce", name: "Salesforce", category: "CRM", description: "Sync Mindprints to contacts and opportunities.", status: "not_connected" },
    { id: "pipedrive", name: "Pipedrive", category: "CRM", description: "Attach meeting briefs to deals.", status: "not_connected" },
    { id: "apollo", name: "Apollo", category: "Enrichment", description: "B2B firmographic enrichment (tagged as enrichment, not observation).", status: "not_connected" },
    { id: "clay", name: "Clay", category: "Enrichment", description: "Waterfall enrichment for company context.", status: "not_connected" },
    { id: "firecrawl", name: "Firecrawl / Apify", category: "Public web", description: "Compliant retrieval of public bios, articles and transcripts.", status: "not_connected" },
    { id: "linkedin", name: "LinkedIn (authorized)", category: "Source", description: "Authorized profile access when available. Otherwise paste content manually.", status: "not_connected" },
    { id: "gmail", name: "Gmail", category: "Workflow", description: "Draft adapted messages from Message Lab.", status: "not_connected" },
    { id: "gcal", name: "Google Calendar", category: "Workflow", description: "Prep reminders linked to meetings.", status: "not_connected" },
    { id: "slack", name: "Slack", category: "Workflow", description: "Send meeting briefs to a channel.", status: "not_connected" },
    { id: "transcripts", name: "Fireflies / Gong / Granola", category: "Transcripts", description: "Ingest post-meeting transcripts as tagged new evidence.", status: "not_connected" },
    { id: "gdrive", name: "Google Drive", category: "Documents", description: "Import documents and export reports.", status: "not_connected" },
  ],
  reminders: [
    { id: "r1", mindprintId: "mp_dana", title: "Discovery call — Halvern network consolidation", at: "2026-09-29T15:00:00Z" },
    { id: "r2", mindprintId: "mp_marcus", title: "Partnership intro — Veridane", at: "2026-10-02T17:30:00Z" },
  ],
  folders: ["Enterprise pipeline", "Partnerships", "Talent"],
  settings: { onboarded: false, aboutMe: "Aetheris builds operations intelligence software. We helped a regional carrier cut detention time 18% in a 60-day pilot and integrate with major TMS platforms via documented APIs.", userName: "Joseph", workspace: "Aetheris Revenue Team", role: "Owner", printMode: "dark" },
};

export const SAMPLE_PROFILE = {
  name: "Jordan Reyes",
  company: "Keystone Freight Partners",
  role: "Head of Revenue Operations",
  text: "Head of Revenue Operations at Keystone Freight Partners. We cut quote turnaround time from 2 days to 3 hours by standardizing our pricing playbook. I believe every process should be measured weekly. Our team owns forecasting accuracy and we publish it every Monday. What's one metric you'd never give up? Grateful to the peers who shared their implementation lessons with us this year. Hype doesn't close deals; clear ROI does.",
};
