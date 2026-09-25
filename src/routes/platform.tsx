import { createFileRoute } from "@tanstack/react-router";
import { DyPage, PageHeading, dyHead } from "@/components/dy-page";
import {
  AetherisIntegration,
  BusinessImpact,
  LegacyAndInterfaces,
} from "@/components/dy-sections";
import { NextChapter } from "@/components/dy-next";

const TITLE = "Platform, Interfaces & Business Impact | AETHERIS Digital You";
const DESCRIPTION =
  "How Digital You integrates with the Aetheris platform, the interfaces and legacy layer it exposes, and the measurable impact on how a business operates.";

export const Route = createFileRoute("/platform")({
  head: () => dyHead({ title: TITLE, description: DESCRIPTION, path: "/platform" }),
  component: Page,
});

function Page() {
  return (
    <DyPage>
      <PageHeading
        eyebrow="Chapter V"
        title="Platform & Business Impact"
        intro="How Digital You integrates with Aetheris, legacy systems and interfaces, and what it changes operationally."
      />
      <AetherisIntegration />
      <LegacyAndInterfaces />
      <BusinessImpact />
      <NextChapter to="/request-access" label="Request Access" />
    </DyPage>
  );
}
