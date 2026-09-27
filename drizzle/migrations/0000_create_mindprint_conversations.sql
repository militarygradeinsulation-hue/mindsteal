CREATE TABLE public.mindprint_conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, mindprint_id text NOT NULL, subject_name text NOT NULL, messages jsonb NOT NULL DEFAULT '[]'::jsonb, updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(owner_id, mindprint_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mindprint_conversations TO authenticated;
GRANT ALL ON public.mindprint_conversations TO service_role;
ALTER TABLE public.mindprint_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their conversations" ON public.mindprint_conversations FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE POLICY "Owners create their conversations" ON public.mindprint_conversations FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Owners update their conversations" ON public.mindprint_conversations FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Owners delete their conversations" ON public.mindprint_conversations FOR DELETE TO authenticated USING (owner_id = auth.uid());