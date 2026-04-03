
CREATE TABLE public.generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  org_id uuid,
  status text NOT NULL DEFAULT 'processing',
  progress integer DEFAULT 0,
  input jsonb NOT NULL DEFAULT '{}'::jsonb,
  result jsonb,
  error text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.generation_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own generation jobs"
  ON public.generation_jobs FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Anyone can insert generation jobs"
  ON public.generation_jobs FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
