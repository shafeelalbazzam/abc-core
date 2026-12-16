-- Move staff sign-in authority to Supabase Auth.
-- Create and confirm Auth users for every active staff email before applying this migration.
ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

UPDATE public.team_members AS tm
SET auth_user_id = au.id
FROM auth.users AS au
WHERE tm.auth_user_id IS NULL
  AND pg_catalog.lower(pg_catalog.btrim(tm.email)) = pg_catalog.lower(pg_catalog.btrim(au.email));

CREATE UNIQUE INDEX IF NOT EXISTS team_members_auth_user_id_unique
  ON public.team_members (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

COMMENT ON COLUMN public.team_members.auth_user_id IS
  'Supabase Auth identity authorized to use this staff profile.';

DO $migration_guard$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.team_members AS tm
    WHERE pg_catalog.lower(pg_catalog.btrim(COALESCE(tm.status, 'active'))) = 'active'
      AND tm.auth_user_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Create a Supabase Auth user for each active team_members email and rerun this migration.';
  END IF;
END
$migration_guard$;

-- Remove legacy plaintext passwords only after active staff have Auth accounts.
ALTER TABLE public.team_members DROP COLUMN IF EXISTS password;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.current_staff_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN pg_catalog.lower(pg_catalog.btrim(tm.role)) IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator')
      OR pg_catalog.lower(pg_catalog.btrim(tm.department)) = 'admin'
      OR pg_catalog.lower(tm.email) LIKE 'admin@%'
    THEN 'admin'
    ELSE pg_catalog.lower(pg_catalog.btrim(tm.role))
  END
  FROM public.team_members AS tm
  WHERE auth.uid() IS NOT NULL
    AND tm.auth_user_id = auth.uid()
    AND pg_catalog.lower(pg_catalog.btrim(COALESCE(tm.status, 'active'))) = 'active'
  LIMIT 1
$function$;

REVOKE ALL ON FUNCTION private.current_staff_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.current_staff_role() TO authenticated;

ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public Read Team" ON public.team_members;
DROP POLICY IF EXISTS "Public Insert Team" ON public.team_members;
DROP POLICY IF EXISTS "Public Update Team" ON public.team_members;
DROP POLICY IF EXISTS "Public Delete Team" ON public.team_members;
DROP POLICY IF EXISTS "Authenticated Staff Read Team" ON public.team_members;
DROP POLICY IF EXISTS "Authenticated Admin Insert Team" ON public.team_members;
DROP POLICY IF EXISTS "Authenticated Admin Update Team" ON public.team_members;
DROP POLICY IF EXISTS "Authenticated Admin Delete Team" ON public.team_members;

CREATE POLICY "Authenticated Staff Read Team"
  ON public.team_members FOR SELECT TO authenticated
  USING (private.current_staff_role() IS NOT NULL);
CREATE POLICY "Authenticated Admin Insert Team"
  ON public.team_members FOR INSERT TO authenticated
  WITH CHECK (private.current_staff_role() IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator'));
CREATE POLICY "Authenticated Admin Update Team"
  ON public.team_members FOR UPDATE TO authenticated
  USING (private.current_staff_role() IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator'))
  WITH CHECK (private.current_staff_role() IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator'));
CREATE POLICY "Authenticated Admin Delete Team"
  ON public.team_members FOR DELETE TO authenticated
  USING (private.current_staff_role() IN ('admin', 'administrator', 'staff director', 'super admin', 'system administrator'));

REVOKE ALL ON TABLE public.team_members FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.team_members TO authenticated;
