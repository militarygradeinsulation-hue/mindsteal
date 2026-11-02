import { createFileRoute } from "@tanstack/react-router";
import { CouncilWorkspace } from "@/components/mp/council-workspace";

/** Inherits the private workspace gate from /_app; never a public evidence endpoint. */
export const Route = createFileRoute("/_app/council")({
  head: () => ({ meta: [
    { title: "Intelligence Council | Mindprint by Aetheris" },
    { name: "robots", content: "noindex, nofollow, noarchive" },
  ] }),
  component: CouncilWorkspace,
});
