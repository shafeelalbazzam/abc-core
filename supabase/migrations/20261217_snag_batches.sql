-- Dynamic storage for Handover & Takeover Snag batches and rows.
-- Run this in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public.facility_snag_batches (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'handover' CHECK (mode IN ('handover', 'takeover')),
  title TEXT NOT NULL,
  cluster_id TEXT,
  location_name TEXT,
  building_id TEXT,
  building_name TEXT,
  client_name TEXT,
  managed_by TEXT,
  inspection_date TEXT,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  saved_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_facility_snag_batches_mode_updated
  ON public.facility_snag_batches (mode, updated_at DESC);

ALTER TABLE public.facility_snag_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Snag Batches Access" ON public.facility_snag_batches;
CREATE POLICY "Public Snag Batches Access"
  ON public.facility_snag_batches
  FOR ALL
  TO public
  USING (true)
  WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.facility_snag_batches TO anon, authenticated, service_role;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.facility_snag_batches;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
