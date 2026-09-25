import { createFileRoute } from "@tanstack/react-router";
import { DyPage, PageHeading, dyHead } from "@/components/dy-page";
import { Autonomy, IdentityConfidence, Proof } from "@/components/dy-sections";
import { NextChapter } from "@/components/dy-next";

const TITLE = "Autonomy, Proof & Identity Fidelity | AETHERIS Digital You";
const DESCRIPTION =
  "Escalating autonomy levels, the evidence trail behind every action, and the fidelity score that measures how closely Digital You matches the real you.";

export const Route = createFileRoute("/autonomy")({
  head: () => dyHead({ title: TITLE, description: DESCRIPTION, path: "/autonomy" }),
  component: Page,
});

function Page() {
  return (
    <DyPage>
      <PageHeading
        eyebrow="Chapter IV"
        title="Autonomy & Proof"
        intro="Authority is granted, never assumed. How trust, oversight and identity confidence are measured."
      />
      <Autonomy />
      <Proof />
      <IdentityConfidence />
      <NextChapter to="/platform" label="Platform & Impact" />
    </DyPage>
  );
}
