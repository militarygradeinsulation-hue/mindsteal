import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/mp/shell";
import { CogMaintenanceRunner } from "@/components/mp/cog-maintenance-runner";
import { SelectionReader } from "@/components/mp/selection-reader";
import { checkUnlocked } from "@/lib/gate.functions";

export const Route = createFileRoute("/_app")({
  head: () => ({ meta: [{ name: "robots", content: "noindex, nofollow, noarchive" }] }),
  beforeLoad: async ({ location }) => {
    const { unlocked } = await checkUnlocked();
    if (!unlocked) throw redirect({ to: "/unlock", search: { next: location.href } });
  },
  component: () => (
    <AppShell>
      <Outlet />
      <SelectionReader />
      <CogMaintenanceRunner />
    </AppShell>
  ),
});
