import { Link } from "@tanstack/react-router";
import crmCommand from "@/assets/examples/crm-command.jpg";
import crmReports from "@/assets/examples/crm-reports.jpg";
import crmSite from "@/assets/examples/crm-site.jpg";
import crmDemo from "@/assets/examples/aetheris-crm-demo.jpg";
import aegisOne from "@/assets/examples/aegis-one.jpg";
import haloLogistics from "@/assets/examples/halo-logistics.jpg";
import creatorSignal from "@/assets/examples/creatorsignal.jpg";
import aetherFlow from "@/assets/examples/aetherflow.jpg";
import eisenhower from "@/assets/examples/eisenhower.jpg";
import microfunnel from "@/assets/examples/microfunnel.jpg";
import channelIntel from "@/assets/examples/channel-intelligence.jpg";

export type ExampleLink = {
  label: string;
  note: string;
  href: string;
  thumb?: string;
  alt?: string;
};

export type Example = {
  eyebrow: string;
  name: string;
  summary: string;
  capabilities: string[];
  links: ExampleLink[];
};

export const EXAMPLES: Example[] = [
  {
    eyebrow: "Deployed System — CRM",
    name: "Forensic Marketing CRM",
    summary:
      "A revenue operating system rather than a contact database: pipeline, attribution and reporting run through the same Digital Core that decides how the business follows up, prioritizes and communicates.",
    capabilities: [
      "Command center for pipeline, accounts and daily attention",
      "Forensic attribution across campaigns and inbound sources",
      "Shareable client reporting, settings and role configuration in one surface",
      "Public front end wired to the same core",
    ],
    links: [
      {
        label: "Command Center",
        note: "The operator view: pipeline, priorities, live metrics.",
        href: "https://build-craft-wonder.lovable.app/command",
        thumb: crmCommand,
        alt: "Aetheris Command CRM and ERP entry screen with access code panel",
      },
      {
        label: "Client Reports & Configuration",
        note: "The shared client surface: reporting, settings, roles and thresholds.",
        href: "https://obsidianvibe.live/api/public/share/3i4z206t3o1k60#reports",
        thumb: crmReports,
        alt: "Reporting and configuration dashboard with revenue charts and settings panels",
      },
      {
        label: "forensic.marketing",
        note: "The public front of the deployed CRM.",
        href: "https://forensic.marketing",
        thumb: crmSite,
        alt: "Forensic Marketing public website homepage",
      },
    ],
  },
  {
    eyebrow: "Deployed Systems — Operating Surfaces",
    name: "The wider deployment library",
    summary:
      "Every surface below is a live system built on the same Digital Core pattern: sales, logistics, creator growth, project throughput and marketing generation, each one operating a different part of a business.",
    capabilities: [
      "CRM and ERP surfaces for pipeline, inventory and accounts",
      "Vertical operating systems for logistics and lead vetting",
      "Creator and content intelligence with forecasting and heatmaps",
      "Generative marketing engines producing assets on demand",
    ],
    links: [
      {
        label: "Aetheris CRM — Live Demo",
        note: "Drag-and-drop pipeline demo with contacts, companies and activity.",
        href: "https://aetheris.technology/crm-demo",
        thumb: crmDemo,
        alt: "Aetheris CRM live demo pipeline board with deal cards across stages",
      },
      {
        label: "Aegis One — CRM & ERP",
        note: "All-in-one contacts, pipeline, inventory, projects and finance.",
        href: "https://aegis-one-unified-en-yy1d.bolt.host/",
        thumb: aegisOne,
        alt: "Aegis One sign-in screen with CRM and ERP feature overview",
      },
      {
        label: "Halo Logistics — Lead Vetting OS",
        note: "Carrier call deck, FMCSA sourcing and CRM registry in one console.",
        href: "https://obsidianvibe.live/api/public/share/0x3k1u005z285i",
        thumb: haloLogistics,
        alt: "Halo Logistics call deck with carrier lead panel and call outcome form",
      },
      {
        label: "CreatorSignal — Growth Intelligence",
        note: "Executive tiles, heatmaps, KPI thresholds and forecast modeling.",
        href: "https://obsidianvibe.live/api/public/share/2m4e4a42464k44",
        thumb: creatorSignal,
        alt: "CreatorSignal creator growth dashboard with executive KPI tiles",
      },
      {
        label: "AetherFlow — Research to Output",
        note: "Creator command center for drafts, scripts and publishing calendar.",
        href: "https://obsidianvibe.live/api/public/share/504n1c6n2q5t2w",
        thumb: aetherFlow,
        alt: "AetherFlow pipeline dashboard with publishing calendar and project columns",
      },
      {
        label: "Eisenhower — Prioritization Board",
        note: "Urgency versus importance triage with analytics and task routing.",
        href: "https://obsidianvibe.live/api/public/share/3m4u2y2c3b1q1w",
        thumb: eisenhower,
        alt: "Eisenhower prioritization board with Do First, Schedule, Delegate and Delete columns",
      },
      {
        label: "Channel Intelligence Dashboard",
        note: "Marketing engagement, sentiment and campaign traces across every channel.",
        href: "https://obsidianvibe.live/api/public/share/511g6q4z5x5t6a",
        thumb: channelIntel,
        alt: "Channel Intelligence Dashboard with reach, engagement and sentiment KPI tiles",
      },
      {
        label: "AI Microfunnel Generator",
        note: "Turns one idea into a complete marketing funnel in seconds.",
        href: "https://funny-pika-085490.netlify.app/",
        thumb: microfunnel,
        alt: "AI Microfunnel Generator input screen for describing a funnel idea",
      },
      {
        label: "Projectision",
        note: "Project projection and throughput workspace (sign-in required).",
        href: "https://youware.app/project/projectision-bn4cs4w9z5?enter_from=share&screen_status=1",
      },
    ],
  },
];

export function ExampleLinkCard({ link }: { link: ExampleLink }) {
  return (
    <a
      className="dy-example-link"
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span className="dy-example-thumb">
        {link.thumb ? (
          <img src={link.thumb} alt={link.alt ?? link.label} loading="lazy" width={960} height={540} />
        ) : (
          <span className="dy-example-thumb-fallback">{link.label}</span>
        )}
      </span>
      <span className="dy-example-link-label">{link.label} →</span>
      <span className="dy-example-link-note">{link.note}</span>
    </a>
  );
}

/* Homepage showcase: thumbnails front and center. */
export function ExamplesShowcase() {
  const links = EXAMPLES.flatMap((e) => e.links).filter((l) => l.thumb).slice(0, 6);
  if (!links.length) return null;
  return (
    <section id="examples" className="chapter-section">
      <span className="section-eyebrow">Live Examples</span>
      <h2 className="section-title serif-heading">See it already running</h2>
      <p className="section-lead">
        These are deployed Digital You systems. Open any surface below and operate it yourself.
      </p>
      <div className="dy-example-links dy-example-links--showcase">
        {links.map((l) => (
          <ExampleLinkCard key={l.href} link={l} />
        ))}
      </div>
      <Link to="/examples" className="dy-chapter-cta dy-examples-more">
        See all examples →
      </Link>
    </section>
  );
}
