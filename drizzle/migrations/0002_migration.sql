CREATE TABLE public.mindprint_account_links (
  auth_user_id uuid PRIMARY KEY,
  vault_id text NOT NULL,
  linked_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, DELETE ON public.mindprint_account_links TO authenticated;
GRANT ALL ON public.mindprint_account_links TO service_role;
ALTER TABLE public.mindprint_account_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Account owners read their link" ON public.mindprint_account_links
  FOR SELECT TO authenticated USING (auth_user_id = auth.uid());
CREATE POLICY "Account owners remove their link" ON public.mindprint_account_links
  FOR DELETE TO authenticated USING (auth_user_id = auth.uid());

-- Linked accounts can read only the one vault their verified access code owns.
GRANT SELECT ON public.mindprint_vault TO authenticated;
CREATE POLICY "Linked accounts read their vault" ON public.mindprint_vault
  FOR SELECT TO authenticated USING (
    id IN (SELECT l.vault_id FROM public.mindprint_account_links l WHERE l.auth_user_id = auth.uid())
  );