-- =========================================================================
-- AL BAZZAM ENTERPRISE IT & CMS - SUPABASE DATABASE INITIALIZATION SCRIPT
-- Run this in your Supabase Dashboard: SQL Editor -> New Query -> Run
-- =========================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. TICKETS TABLE (Incident triage & management)
CREATE TABLE IF NOT EXISTS public.tickets (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT DEFAULT 'Software',
  department TEXT DEFAULT 'IT Department',
  priority TEXT DEFAULT 'Medium',
  status TEXT DEFAULT 'Open',
  requester JSONB DEFAULT '{}'::jsonb,
  assigned_to TEXT,
  conversation JSONB DEFAULT '[]'::jsonb,
  attachments JSONB DEFAULT '[]'::jsonb,
  unread BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. SERVICES TABLE (Website CMS Services & Solutions)
CREATE TABLE IF NOT EXISTS public.services (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'Engineering',
  badge TEXT,
  tagline TEXT,
  description TEXT,
  image TEXT,
  images JSONB DEFAULT '[]'::jsonb,
  subcategories JSONB DEFAULT '[]'::jsonb,
  deliverables JSONB DEFAULT '[]'::jsonb,
  icon TEXT DEFAULT 'Wrench',
  status TEXT DEFAULT 'Active',
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. CAREERS TABLE (Website CMS Career Openings)
CREATE TABLE IF NOT EXISTS public.careers (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  location TEXT DEFAULT 'Abu Dhabi / Dubai, UAE',
  type TEXT DEFAULT 'Full Time',
  experience TEXT DEFAULT '3+ Years',
  qualification TEXT DEFAULT 'Degree / Diploma in relevant field',
  description TEXT,
  responsibilities JSONB DEFAULT '[]'::jsonb,
  requirements JSONB DEFAULT '[]'::jsonb,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. TRUSTED PARTNERS TABLE (Website CMS Partners & Group Entities - Matches CMS Form)
CREATE TABLE IF NOT EXISTS public.trusted_partners (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL,
  logo TEXT,
  website_url TEXT,
  description TEXT,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. TEAM MEMBERS TABLE (Staff Directory & System Access)
CREATE TABLE IF NOT EXISTS public.team_members (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT DEFAULT 'password123',
  role TEXT DEFAULT 'IT Support Lead',
  department TEXT DEFAULT 'IT Department',
  status TEXT DEFAULT 'Active',
  phone TEXT,
  avatar TEXT,
  tickets_assigned INTEGER DEFAULT 0,
  last_active TEXT DEFAULT 'Just now',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure all tables have automatic UUID defaults if created previously
ALTER TABLE public.tickets ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE public.services ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE public.careers ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE public.trusted_partners ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE public.team_members ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;

-- Safe column additions for tickets table
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS unread BOOLEAN DEFAULT false;

-- Safe column additions for services table with multiple images and subcategories
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS tagline TEXT;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS subcategories JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Active';
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Safe column additions for trusted_partners table (matches CMS Partner form)
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS logo TEXT;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS website_url TEXT;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT true;
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.trusted_partners ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Indexes for fast query performance
CREATE INDEX IF NOT EXISTS idx_trusted_partners_name ON public.trusted_partners (name);
CREATE INDEX IF NOT EXISTS idx_trusted_partners_active ON public.trusted_partners (active);

-- =========================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =========================================================================

ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.careers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trusted_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

-- Tickets policies (Idempotent)
DROP POLICY IF EXISTS "Public Read Tickets" ON public.tickets;
DROP POLICY IF EXISTS "Public Insert Tickets" ON public.tickets;
DROP POLICY IF EXISTS "Public Update Tickets" ON public.tickets;
DROP POLICY IF EXISTS "Public Delete Tickets" ON public.tickets;
CREATE POLICY "Public Read Tickets" ON public.tickets FOR SELECT USING (true);
CREATE POLICY "Public Insert Tickets" ON public.tickets FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Tickets" ON public.tickets FOR UPDATE USING (true);
CREATE POLICY "Public Delete Tickets" ON public.tickets FOR DELETE USING (true);

-- Services policies (Idempotent)
DROP POLICY IF EXISTS "Public Read Services" ON public.services;
DROP POLICY IF EXISTS "Public Insert Services" ON public.services;
DROP POLICY IF EXISTS "Public Update Services" ON public.services;
DROP POLICY IF EXISTS "Public Delete Services" ON public.services;
CREATE POLICY "Public Read Services" ON public.services FOR SELECT USING (true);
CREATE POLICY "Public Insert Services" ON public.services FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Services" ON public.services FOR UPDATE USING (true);
CREATE POLICY "Public Delete Services" ON public.services FOR DELETE USING (true);

-- Careers policies (Idempotent)
DROP POLICY IF EXISTS "Public Read Careers" ON public.careers;
DROP POLICY IF EXISTS "Public Insert Careers" ON public.careers;
DROP POLICY IF EXISTS "Public Update Careers" ON public.careers;
DROP POLICY IF EXISTS "Public Delete Careers" ON public.careers;
CREATE POLICY "Public Read Careers" ON public.careers FOR SELECT USING (true);
CREATE POLICY "Public Insert Careers" ON public.careers FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Careers" ON public.careers FOR UPDATE USING (true);
CREATE POLICY "Public Delete Careers" ON public.careers FOR DELETE USING (true);

-- Trusted Partners policies (Idempotent)
DROP POLICY IF EXISTS "Public Read Partners" ON public.trusted_partners;
DROP POLICY IF EXISTS "Public Insert Partners" ON public.trusted_partners;
DROP POLICY IF EXISTS "Public Update Partners" ON public.trusted_partners;
DROP POLICY IF EXISTS "Public Delete Partners" ON public.trusted_partners;
CREATE POLICY "Public Read Partners" ON public.trusted_partners FOR SELECT USING (true);
CREATE POLICY "Public Insert Partners" ON public.trusted_partners FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Partners" ON public.trusted_partners FOR UPDATE USING (true);
CREATE POLICY "Public Delete Partners" ON public.trusted_partners FOR DELETE USING (true);

-- Team Members policies (Idempotent)
DROP POLICY IF EXISTS "Public Read Team" ON public.team_members;
DROP POLICY IF EXISTS "Public Insert Team" ON public.team_members;
DROP POLICY IF EXISTS "Public Update Team" ON public.team_members;
DROP POLICY IF EXISTS "Public Delete Team" ON public.team_members;
CREATE POLICY "Public Read Team" ON public.team_members FOR SELECT USING (true);
CREATE POLICY "Public Insert Team" ON public.team_members FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Team" ON public.team_members FOR UPDATE USING (true);
CREATE POLICY "Public Delete Team" ON public.team_members FOR DELETE USING (true);


-- =========================================================================
-- 8. SUPABASE REALTIME REPLICATION (For live incident updates & chat)
-- =========================================================================
-- Ensure Full Replica Identity so UPDATE and DELETE events broadcast all fields
ALTER TABLE public.tickets REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND schemaname = 'public' 
    AND tablename = 'tickets'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tickets;
  END IF;
END $$;



-- =========================================================================
-- 9. AL BAZZAM FACILITIES & FIELD OPERATIONS TABLES
-- Shared by Telegram Bot, Field Technicians, and Web Operations Console
-- =========================================================================

-- 1.  Clusters
CREATE TABLE IF NOT EXISTS public.clusters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.  Buildings
CREATE TABLE IF NOT EXISTS public.buildings (
  id TEXT PRIMARY KEY,
  cluster_id TEXT REFERENCES public.clusters(id) ON DELETE SET NULL,
  building_number TEXT NOT NULL,
  name TEXT NOT NULL,
  supervisor_id TEXT,
  supervisor_name TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Upgrade older installations where CREATE TABLE IF NOT EXISTS did not add the current directory fields.
ALTER TABLE public.buildings ADD COLUMN IF NOT EXISTS cluster_id TEXT;
ALTER TABLE public.buildings ADD COLUMN IF NOT EXISTS building_number TEXT;
ALTER TABLE public.buildings ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.buildings ADD COLUMN IF NOT EXISTS supervisor_id TEXT;
ALTER TABLE public.buildings ADD COLUMN IF NOT EXISTS supervisor_name TEXT;
ALTER TABLE public.buildings ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
ALTER TABLE public.buildings ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- 3.  Flats / Units
CREATE TABLE IF NOT EXISTS public.flats (
  id TEXT PRIMARY KEY,
  building_id TEXT REFERENCES public.buildings(id) ON DELETE CASCADE,
  client_id TEXT,
  flat_number TEXT NOT NULL,
  client_name TEXT,
  client_phone TEXT,
  client_email TEXT,
  contract_type TEXT DEFAULT 'AMC',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.flats ADD COLUMN IF NOT EXISTS client_id TEXT;

-- Client & portfolio directory used by the Web Operations Console
CREATE TABLE IF NOT EXISTS public.clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  company TEXT,
  phone TEXT,
  email TEXT,
  contract_type TEXT DEFAULT 'AMC',
  managed_by TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4.  Common Areas
CREATE TABLE IF NOT EXISTS public.common_areas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5.  Complaint Categories
CREATE TABLE IF NOT EXISTS public.complaint_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6.  Complaint Problems
CREATE TABLE IF NOT EXISTS public.complaint_problems (
  id TEXT PRIMARY KEY,
  category_id TEXT REFERENCES public.complaint_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7.  User Roles (Telegram & Console Personnel)
CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT,
  role TEXT NOT NULL DEFAULT 'COWORKER',
  assigned_by TEXT,
  assigned_at TIMESTAMPTZ DEFAULT NOW(),
  is_permanent_admin BOOLEAN DEFAULT false
);

-- 8.  Jobs & Work Orders (Core shared state between Console & Telegram Bot)
CREATE TABLE IF NOT EXISTS public.jobs (
  id TEXT PRIMARY KEY,
  job_no TEXT NOT NULL,
  csr_complaint_no TEXT,
  cluster_id TEXT,
  cluster_name TEXT,
  building_id TEXT,
  building_number TEXT,
  flat_id TEXT,
  building TEXT,
  flat_number TEXT,
  floor TEXT,
  location_type TEXT DEFAULT 'Flat',
  client_name TEXT,
  client_phone TEXT,
  client_email TEXT,
  complaint_type TEXT DEFAULT 'Contractual',
  complaint_source TEXT DEFAULT 'Client Portal',
  category_id TEXT,
  category_name TEXT,
  problem_id TEXT,
  problem_name TEXT,
  services_detail TEXT,
  contractor_notes TEXT,
  priority TEXT DEFAULT 'Normal',
  priority_days INTEGER DEFAULT 7,
  status TEXT DEFAULT 'NEW',
  supervisor_id TEXT,
  supervisor_name TEXT,
  supervisor_phone TEXT,
  coordinator_id TEXT,
  coordinator_name TEXT,
  assigned_coworkers JSONB DEFAULT '[]'::jsonb,
  scheduled_visit_date TEXT,
  scheduled_visit_time TEXT,
  special_instructions TEXT,
  before_photos JSONB DEFAULT '[]'::jsonb,
  after_photos JSONB DEFAULT '[]'::jsonb,
  notes JSONB DEFAULT '[]'::jsonb,
  materials JSONB DEFAULT '[]'::jsonb,
  cancellation_report JSONB,
  signature JSONB,
  quotation JSONB,
  approval_history JSONB DEFAULT '[]'::jsonb,
  status_history JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Keep older installations compatible with the console and Telegram job payloads.
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS building_number TEXT;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS flat_id TEXT;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS floor TEXT;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS cancellation_report JSONB;

-- Enable RLS
ALTER TABLE public.clusters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.common_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_problems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

-- Idempotent Permissive Policies
DROP POLICY IF EXISTS "Public Clusters Access" ON public.clusters;
CREATE POLICY "Public Clusters Access" ON public.clusters FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public Buildings Access" ON public.buildings;
CREATE POLICY "Public Buildings Access" ON public.buildings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public Flats Access" ON public.flats;
CREATE POLICY "Public Flats Access" ON public.flats FOR ALL USING (true) WITH CHECK (true);

-- These directory tables are written through the Supabase Data API by the console.
-- RLS policies above still control row access for both roles.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clusters, public.buildings, public.flats TO anon, authenticated;

DROP POLICY IF EXISTS "Public Clients Access" ON public.clients;
CREATE POLICY "Public Clients Access" ON public.clients FOR ALL USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clients TO anon, authenticated;

DROP POLICY IF EXISTS "Public Common Areas Access" ON public.common_areas;
CREATE POLICY "Public Common Areas Access" ON public.common_areas FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public Categories Access" ON public.complaint_categories;
CREATE POLICY "Public Categories Access" ON public.complaint_categories FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public Problems Access" ON public.complaint_problems;
CREATE POLICY "Public Problems Access" ON public.complaint_problems FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public Roles Access" ON public.user_roles;
CREATE POLICY "Public Roles Access" ON public.user_roles FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public Jobs Access" ON public.jobs;
CREATE POLICY "Public Jobs Access" ON public.jobs FOR ALL USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.jobs TO anon, authenticated;

-- 8. Application Settings (Telegram Bot, AI Integration, Appearance, Backend & Branding)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public App Settings Access" ON public.app_settings;
CREATE POLICY "Public App Settings Access" ON public.app_settings FOR ALL USING (true) WITH CHECK (true);

-- Enable Realtime Replication for instant two-way synchronization with Telegram Bot
ALTER TABLE public.jobs REPLICA IDENTITY FULL;
ALTER TABLE public.user_roles REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND schemaname = 'public' 
    AND tablename = 'jobs'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.jobs;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND schemaname = 'public' 
    AND tablename = 'user_roles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_roles;
  END IF;
END $$;
