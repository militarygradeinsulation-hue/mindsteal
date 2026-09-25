import { createFileRoute } from "@tanstack/react-router";
import { DyPage, PageHeading, dyHead } from "@/components/dy-page";
import {
  DecisionAndStyleDna,
  DigitalCore,
  MemoryGraph,
  ThoughtCapture,
} from "@/components/dy-sections";
import { NextChapter } from "@/components/dy-next";

const TITLE = "The Digital Core — Thought Capture, Decision DNA, Memory | AETHERIS";
const DESCRIPTION =
  "Inside the Digital Core: how Digital You captures raw thought, encodes Decision DNA and Style DNA, and builds a memory graph of your reasoning over time.";

export const Route = createFileRoute("/digital-core")({
  head: () => dyHead({ title: TITLE, description: DESCRIPTION, path: "/digital-core" }),
  component: Page,
});

function Page() {
  return (
    <DyPage>
      <PageHeading
        eyebrow="Chapter I"
        title="The Digital Core"
        intro="How Digital You captures raw thought, encodes Decision DNA and Style DNA, and builds a living memory of your reasoning."
      />
      <DigitalCore />
      <ThoughtCapture />
      <DecisionAndStyleDna />
      <MemoryGraph />
      <NextChapter to="/digital-team" label="The Digital Team" />
    </DyPage>
  );
}
