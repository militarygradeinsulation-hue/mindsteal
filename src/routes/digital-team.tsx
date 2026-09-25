import { createFileRoute } from "@tanstack/react-router";
import { DyPage, PageHeading, dyHead } from "@/components/dy-page";
import { DigitalTeam } from "@/components/dy-sections";
import { NextChapter } from "@/components/dy-next";

const TITLE = "The Digital Team — One Owner, Multiple Selves | AETHERIS";
const DESCRIPTION =
  "Your expertise deployed across the business: Executive You, Marketing You, Operations You, Research You, Content You, and Customer You — all sharing one Digital Core.";

export const Route = createFileRoute("/digital-team")({
  head: () => dyHead({ title: TITLE, description: DESCRIPTION, path: "/digital-team" }),
  component: Page,
});

function Page() {
  return (
    <DyPage>
      <PageHeading
        eyebrow="Chapter II"
        title="The Digital Team"
        intro="One owner, multiple selves: your expertise deployed across Executive, Marketing, Operations, Research, Content and Customer roles."
      />
      <DigitalTeam />
      <NextChapter to="/engines" label="Prediction & Engines" />
    </DyPage>
  );
}
