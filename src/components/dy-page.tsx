import type { ReactNode } from "react";
import {
  DIGITAL_YOU_NAV,
  Footer,
  Header,
  MobileDrawer,
  Overlays,
  ScrollProgress,
} from "@/components/aetheris-chrome";

/* Shared shell for every Digital You page. */
export function DyPage({ children }: { children: ReactNode }) {
  return (
    <>
      <Overlays />
      <ScrollProgress />
      <Header navLinks={DIGITAL_YOU_NAV} ctaHref="/request-access" ctaLabel="Request Access" />
      <MobileDrawer navLinks={DIGITAL_YOU_NAV} ctaHref="/request-access" ctaLabel="Request Access" />
      <main className="scroll-stage">{children}</main>
      <Footer />
    </>
  );
}

/* Chapter masthead: gives each page its single H1. */
export function PageHeading({
  eyebrow,
  title,
  intro,
}: {
  eyebrow: string;
  title: string;
  intro?: string;
}) {
  return (
    <header className="dy-page-head">
      <p className="dy-page-eyebrow">{eyebrow}</p>
      <h1 className="dy-page-title serif-heading">{title}</h1>
      {intro ? <p className="dy-page-intro">{intro}</p> : null}
    </header>
  );
}

export function dyHead({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}) {
  const url = `https://theabsoluteledger.lovable.app${path}`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "article" },
      { property: "og:url", content: url },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}
