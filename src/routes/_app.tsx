import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/mp/shell";
import { checkUnlocked } from "@/lib/gate.functions";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const { unlocked } = await checkUnlocked();
    if (!unlocked) throw redirect({ to: "/unlock", search: { next: location.href } });
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
