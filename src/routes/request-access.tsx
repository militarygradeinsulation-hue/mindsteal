import { createFileRoute } from "@tanstack/react-router";
import { DyPage, PageHeading, dyHead } from "@/components/dy-page";
import { DyCta } from "@/components/dy-sections";
import { AccessForm } from "@/components/access-form";

const TITLE = "Request Access to Digital You | AETHERIS";
const DESCRIPTION =
  "Request access to Digital You — the personal intelligence operating system that scales how you think, decide, communicate, and work.";

export const Route = createFileRoute("/request-access")({
  head: () => dyHead({ title: TITLE, description: DESCRIPTION, path: "/request-access" }),
  component: Page,
});

function Page() {
  return (
    <DyPage>
      <PageHeading
        eyebrow="Access"
        title="Request Access"
        intro="Begin the intake process for your own Personal Intelligence Operating System."
      />
      <section className="access-section">
        <AccessForm />
      </section>
      <DyCta />
    </DyPage>
  );
}
