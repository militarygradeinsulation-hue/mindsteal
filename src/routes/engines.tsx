import { createFileRoute } from "@tanstack/react-router";
import { DyPage, PageHeading, dyHead } from "@/components/dy-page";
import { AttentionExample, Engines, WhatWouldIDo } from "@/components/dy-sections";
import { NextChapter } from "@/components/dy-next";

const TITLE = "Prediction & Intelligence Engines | AETHERIS Digital You";
const DESCRIPTION =
  "What Would I Do? — the prediction layer that answers in your voice, plus the always-on intelligence engines that watch, draft, and decide on your behalf.";

export const Route = createFileRoute("/engines")({
  head: () => dyHead({ title: TITLE, description: DESCRIPTION, path: "/engines" }),
  component: Page,
});

function Page() {
  return (
    <DyPage>
      <PageHeading
        eyebrow="Chapter III"
        title="Prediction & Intelligence Engines"
        intro="What would I do? The engines that turn captured reasoning into predictive, explainable decisions."
      />
      <WhatWouldIDo />
      <Engines />
      <AttentionExample />
      <NextChapter to="/autonomy" label="Autonomy & Proof" />
    </DyPage>
  );
}
