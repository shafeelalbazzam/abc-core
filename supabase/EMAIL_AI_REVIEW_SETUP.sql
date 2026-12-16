-- Run after migrations/20261211_email_intake.sql in Supabase SQL Editor.
-- This setup keeps mailbox content private and performs job approval atomically.

ALTER TABLE public.facility_email_messages
  ADD COLUMN IF NOT EXISTS direction TEXT NOT NULL DEFAULT 'INBOUND'
    CHECK (direction IN ('INBOUND', 'OUTBOUND')),
  ADD COLUMN IF NOT EXISTS message_language TEXT,
  ADD COLUMN IF NOT EXISTS ai_confidence NUMERIC(5, 4),
  ADD COLUMN IF NOT EXISTS attachment_ocr_text TEXT NOT NULL DEFAULT '';

ALTER TABLE public.facility_email_mailbox_state
  ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_history_id TEXT,
  ADD COLUMN IF NOT EXISTS last_history_page_token TEXT,
  ADD COLUMN IF NOT EXISTS pending_history_id TEXT,
  ADD COLUMN IF NOT EXISTS pending_message_ids TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.facility_email_messages
  DROP CONSTRAINT IF EXISTS facility_email_messages_review_status_check;
ALTER TABLE public.facility_email_messages
  ADD CONSTRAINT facility_email_messages_review_status_check
  CHECK (review_status IN ('PENDING_REVIEW', 'APPROVED', 'DECLINED', 'JOB_CREATED', 'JOB_UPDATED', 'OBSERVED'));

CREATE INDEX IF NOT EXISTS idx_facility_email_direction_received
  ON public.facility_email_messages (direction, received_at DESC);

ALTER TABLE public.facility_email_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_email_mailbox_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_email_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.facility_email_messages FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.facility_email_mailbox_state FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.facility_email_outbox FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.facility_email_messages TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.facility_email_mailbox_state TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.facility_email_outbox TO service_role;

CREATE OR REPLACE FUNCTION public.review_facility_email(
  p_email_id UUID,
  p_reviewer_id UUID,
  p_decision TEXT,
  p_job JSONB DEFAULT '{}'::JSONB,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  mail_row public.facility_email_messages%ROWTYPE;
  target_job_id TEXT;
  generated_job_no TEXT;
  resolution_days INTEGER;
  resolved_cluster_id TEXT;
  resolved_cluster_name TEXT;
  resolved_building_id TEXT;
  resolved_building_number TEXT;
  resolved_building_name TEXT;
  resolved_flat_id TEXT;
  resolved_flat_number TEXT;
  resolved_category_id TEXT;
  resolved_category_name TEXT;
  resolved_problem_id TEXT;
  resolved_problem_name TEXT;
BEGIN
  IF p_decision NOT IN ('APPROVE', 'DECLINE') THEN
    RAISE EXCEPTION 'Unsupported review decision';
  END IF;

  SELECT * INTO mail_row
  FROM public.facility_email_messages
  WHERE id = p_email_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Email conversation was not found';
  END IF;
  IF mail_row.review_status <> 'PENDING_REVIEW' THEN
    RAISE EXCEPTION 'This email was already reviewed';
  END IF;

  IF p_decision = 'DECLINE' THEN
    UPDATE public.facility_email_messages
    SET review_status = 'DECLINED', reviewed_by = p_reviewer_id,
        reviewed_at = pg_catalog.now(), review_notes = p_notes,
        updated_at = pg_catalog.now()
    WHERE id = p_email_id;
    RETURN pg_catalog.jsonb_build_object('decision', 'DECLINED');
  END IF;

  IF mail_row.direction = 'OUTBOUND' THEN
    RAISE EXCEPTION 'Outgoing messages are read-only and cannot create or update a work order';
  END IF;

  resolution_days := CASE
    WHEN COALESCE(p_job->>'priorityDays', '') ~ '^[0-9]{1,3}$'
      THEN GREATEST(1, LEAST(365, (p_job->>'priorityDays')::INTEGER))
    ELSE NULL
  END;

  IF COALESCE(NULLIF(p_job->>'reviewAs', ''), mail_row.classification) = 'JOB_UPDATE'
     OR NULLIF(p_job->>'linkedJobId', '') IS NOT NULL
     OR mail_row.linked_job_id IS NOT NULL THEN
    target_job_id := COALESCE(NULLIF(p_job->>'linkedJobId', ''), mail_row.linked_job_id);
    IF target_job_id IS NULL THEN
      RAISE EXCEPTION 'Choose the existing work order to update';
    END IF;

    resolved_category_id := NULLIF(p_job->>'categoryId', '');
    IF resolved_category_id IS NULL AND NULLIF(p_job->>'categoryName', '') IS NOT NULL THEN
      SELECT c.id, c.name INTO resolved_category_id, resolved_category_name
      FROM public.complaint_categories AS c
      WHERE COALESCE(c.is_active, true)
        AND pg_catalog.lower(pg_catalog.btrim(c.name)) = pg_catalog.lower(pg_catalog.btrim(p_job->>'categoryName'))
      ORDER BY c.created_at DESC NULLS LAST
      LIMIT 1;
    ELSIF resolved_category_id IS NOT NULL THEN
      SELECT c.name INTO resolved_category_name FROM public.complaint_categories AS c WHERE c.id = resolved_category_id;
    END IF;

    resolved_problem_id := NULLIF(p_job->>'problemId', '');
    IF resolved_problem_id IS NULL AND NULLIF(p_job->>'problemName', '') IS NOT NULL THEN
      SELECT p.id, p.name INTO resolved_problem_id, resolved_problem_name
      FROM public.complaint_problems AS p
      WHERE COALESCE(p.is_active, true)
        AND (resolved_category_id IS NULL OR p.category_id = resolved_category_id)
        AND pg_catalog.lower(pg_catalog.btrim(p.name)) = pg_catalog.lower(pg_catalog.btrim(p_job->>'problemName'))
      ORDER BY p.created_at DESC NULLS LAST
      LIMIT 1;
    ELSIF resolved_problem_id IS NOT NULL THEN
      SELECT p.name INTO resolved_problem_name FROM public.complaint_problems AS p WHERE p.id = resolved_problem_id;
    END IF;

    UPDATE public.jobs AS j SET
      services_detail = COALESCE(NULLIF(p_job->>'servicesDetail', ''), j.services_detail),
      problem_id = COALESCE(resolved_problem_id, j.problem_id),
      problem_name = COALESCE(resolved_problem_name, NULLIF(p_job->>'problemName', ''), j.problem_name),
      category_id = COALESCE(resolved_category_id, j.category_id),
      category_name = COALESCE(resolved_category_name, NULLIF(p_job->>'categoryName', ''), j.category_name),
      priority = COALESCE(NULLIF(p_job->>'priority', ''), j.priority),
      priority_days = COALESCE(resolution_days, j.priority_days),
      cluster_name = COALESCE(NULLIF(p_job->>'clusterName', ''), j.cluster_name),
      building = COALESCE(NULLIF(p_job->>'building', ''), j.building),
      flat_number = COALESCE(NULLIF(p_job->>'flatNumber', ''), j.flat_number),
      floor = COALESCE(NULLIF(p_job->>'floor', ''), j.floor),
      client_name = COALESCE(NULLIF(p_job->>'clientName', ''), j.client_name),
      client_phone = COALESCE(NULLIF(p_job->>'clientPhone', ''), j.client_phone),
      client_email = COALESCE(NULLIF(p_job->>'clientEmail', ''), j.client_email),
      special_instructions = COALESCE(NULLIF(p_job->>'specialInstructions', ''), j.special_instructions),
      updated_at = pg_catalog.now()
    WHERE j.id::TEXT = target_job_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'The selected work order no longer exists';
    END IF;

    UPDATE public.facility_email_messages
    SET review_status = 'JOB_UPDATED', linked_job_id = target_job_id,
        reviewed_by = p_reviewer_id, reviewed_at = pg_catalog.now(),
        review_notes = p_notes, updated_at = pg_catalog.now()
    WHERE id = p_email_id;
    RETURN pg_catalog.jsonb_build_object('decision', 'JOB_UPDATED', 'job_id', target_job_id);
  END IF;

  resolved_cluster_id := NULLIF(p_job->>'clusterId', '');
  IF resolved_cluster_id IS NULL AND NULLIF(p_job->>'clusterName', '') IS NOT NULL THEN
    SELECT c.id INTO resolved_cluster_id
    FROM public.clusters AS c
    WHERE COALESCE(c.is_active, true)
      AND (pg_catalog.lower(pg_catalog.btrim(c.name)) = pg_catalog.lower(pg_catalog.btrim(p_job->>'clusterName'))
        OR pg_catalog.lower(pg_catalog.btrim(c.code)) = pg_catalog.lower(pg_catalog.btrim(p_job->>'clusterName')))
    ORDER BY c.created_at DESC NULLS LAST
    LIMIT 1;
  END IF;
  IF resolved_cluster_id IS NOT NULL THEN
    SELECT c.name INTO resolved_cluster_name FROM public.clusters AS c WHERE c.id = resolved_cluster_id;
  END IF;

  resolved_building_id := NULLIF(p_job->>'buildingId', '');
  IF resolved_building_id IS NULL AND COALESCE(NULLIF(p_job->>'buildingNumber', ''), NULLIF(p_job->>'building', '')) IS NOT NULL THEN
    SELECT b.id INTO resolved_building_id
    FROM public.buildings AS b
    WHERE COALESCE(b.is_active, true)
      AND (resolved_cluster_id IS NULL OR b.cluster_id = resolved_cluster_id)
      AND (pg_catalog.lower(pg_catalog.btrim(b.building_number)) = pg_catalog.lower(pg_catalog.btrim(COALESCE(NULLIF(p_job->>'buildingNumber', ''), p_job->>'building')))
        OR pg_catalog.lower(pg_catalog.btrim(b.name)) = pg_catalog.lower(pg_catalog.btrim(COALESCE(NULLIF(p_job->>'buildingNumber', ''), p_job->>'building'))))
    ORDER BY b.created_at DESC NULLS LAST
    LIMIT 1;
  END IF;
  IF resolved_building_id IS NOT NULL THEN
    SELECT b.building_number, b.name INTO resolved_building_number, resolved_building_name
    FROM public.buildings AS b WHERE b.id = resolved_building_id;
  END IF;

  resolved_flat_id := NULLIF(p_job->>'flatId', '');
  IF resolved_flat_id IS NULL AND resolved_building_id IS NOT NULL AND NULLIF(p_job->>'flatNumber', '') IS NOT NULL THEN
    SELECT f.id INTO resolved_flat_id
    FROM public.flats AS f
    WHERE f.building_id = resolved_building_id
      AND pg_catalog.lower(pg_catalog.btrim(f.flat_number)) = pg_catalog.lower(pg_catalog.btrim(p_job->>'flatNumber'))
    ORDER BY f.created_at DESC NULLS LAST
    LIMIT 1;
  END IF;
  IF resolved_flat_id IS NOT NULL THEN
    SELECT f.flat_number INTO resolved_flat_number FROM public.flats AS f WHERE f.id = resolved_flat_id;
  END IF;

  resolved_category_id := NULLIF(p_job->>'categoryId', '');
  IF resolved_category_id IS NULL AND NULLIF(p_job->>'categoryName', '') IS NOT NULL THEN
    SELECT c.id, c.name INTO resolved_category_id, resolved_category_name
    FROM public.complaint_categories AS c
    WHERE COALESCE(c.is_active, true)
      AND pg_catalog.lower(pg_catalog.btrim(c.name)) = pg_catalog.lower(pg_catalog.btrim(p_job->>'categoryName'))
    ORDER BY c.created_at DESC NULLS LAST
    LIMIT 1;
  ELSIF resolved_category_id IS NOT NULL THEN
    SELECT c.name INTO resolved_category_name FROM public.complaint_categories AS c WHERE c.id = resolved_category_id;
  END IF;

  resolved_problem_id := NULLIF(p_job->>'problemId', '');
  IF resolved_problem_id IS NULL AND NULLIF(p_job->>'problemName', '') IS NOT NULL THEN
    SELECT p.id, p.name INTO resolved_problem_id, resolved_problem_name
    FROM public.complaint_problems AS p
    WHERE COALESCE(p.is_active, true)
      AND (resolved_category_id IS NULL OR p.category_id = resolved_category_id)
      AND pg_catalog.lower(pg_catalog.btrim(p.name)) = pg_catalog.lower(pg_catalog.btrim(p_job->>'problemName'))
    ORDER BY p.created_at DESC NULLS LAST
    LIMIT 1;
  ELSIF resolved_problem_id IS NOT NULL THEN
    SELECT p.name INTO resolved_problem_name FROM public.complaint_problems AS p WHERE p.id = resolved_problem_id;
  END IF;

  generated_job_no := COALESCE(
    NULLIF(p_job->>'jobNo', ''),
    'ALB-JOB-' || pg_catalog.to_char(pg_catalog.now(), 'YYYYMMDDHH24MISS') || '-' || pg_catalog.upper(pg_catalog.substr(p_email_id::TEXT, 1, 4))
  );
  target_job_id := COALESCE(NULLIF(p_job->>'id', ''), pg_catalog.gen_random_uuid()::TEXT);

  INSERT INTO public.jobs (
    id, job_no, csr_complaint_no, cluster_id, cluster_name, building_id,
    building_number, flat_id, building, flat_number, location_type, floor,
    client_name, client_phone, client_email, complaint_type, complaint_source,
    category_id, category_name, problem_id, problem_name, services_detail,
    contractor_notes, priority, priority_days, status, supervisor_id,
    supervisor_name, supervisor_phone, coordinator_id, coordinator_name,
    assigned_coworkers, scheduled_visit_date, scheduled_visit_time,
    special_instructions, before_photos, after_photos, notes, materials,
    approval_history, status_history, created_at, updated_at
  ) VALUES (
    target_job_id, generated_job_no, 'EMAIL-' || pg_catalog.upper(pg_catalog.substr(target_job_id, 1, 8)),
    resolved_cluster_id, COALESCE(resolved_cluster_name, NULLIF(p_job->>'clusterName', '')),
    resolved_building_id, COALESCE(resolved_building_number, NULLIF(p_job->>'buildingNumber', ''), NULLIF(p_job->>'building', ''), ''),
    resolved_flat_id, COALESCE(resolved_building_name, NULLIF(p_job->>'building', ''), NULLIF(p_job->>'buildingNumber', ''), ''),
    COALESCE(resolved_flat_number, p_job->>'flatNumber', ''), COALESCE(NULLIF(p_job->>'locationType', ''), 'Flat'),
    NULLIF(p_job->>'floor', ''), COALESCE(p_job->>'clientName', mail_row.sender_name, ''),
    COALESCE(p_job->>'clientPhone', ''), COALESCE(p_job->>'clientEmail', mail_row.sender_email, ''),
    COALESCE(NULLIF(p_job->>'complaintType', ''), 'Contractual'), 'Email',
    COALESCE(resolved_category_id, NULLIF(p_job->>'categoryId', '')), COALESCE(resolved_category_name, NULLIF(p_job->>'categoryName', ''), ''),
    COALESCE(resolved_problem_id, NULLIF(p_job->>'problemId', '')), COALESCE(resolved_problem_name, NULLIF(p_job->>'problemName', ''), 'Maintenance Issue'),
    COALESCE(p_job->>'servicesDetail', mail_row.ai_summary, mail_row.subject),
    COALESCE(p_job->>'contractorNotes', ''), COALESCE(NULLIF(p_job->>'priority', ''), 'Normal'),
    COALESCE(resolution_days, 11), 'NEW',
    NULLIF(p_job->>'engineerId', ''), COALESCE(p_job->>'engineerName', ''),
    COALESCE(p_job->>'engineerPhone', ''), NULLIF(p_job->>'coordinatorId', ''),
    COALESCE(p_job->>'coordinatorName', ''), COALESCE(p_job->'assignedCoworkers', '[]'::JSONB),
    NULLIF(p_job->>'scheduledVisitDate', ''), NULLIF(p_job->>'scheduledVisitTime', ''),
    COALESCE(p_job->>'specialInstructions', ''), '[]'::JSONB, '[]'::JSONB,
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'type', 'EMAIL_INTAKE', 'sourceEmailId', p_email_id,
      'text', 'Created after manual email review', 'createdAt', pg_catalog.now()
    )), COALESCE(p_job->'materials', '[]'::JSONB), '[]'::JSONB,
    pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'status', 'NEW', 'userName', 'Email Intake Review',
      'timestamp', pg_catalog.now(), 'notes', 'Created from manually approved email conversation'
    )), pg_catalog.now(), pg_catalog.now()
  );

  UPDATE public.facility_email_messages
  SET review_status = 'JOB_CREATED', linked_job_id = target_job_id,
      reviewed_by = p_reviewer_id, reviewed_at = pg_catalog.now(),
      review_notes = p_notes, updated_at = pg_catalog.now()
  WHERE id = p_email_id;

  RETURN pg_catalog.jsonb_build_object('decision', 'JOB_CREATED', 'job_id', target_job_id, 'job_no', generated_job_no);
END;
$function$;

REVOKE ALL ON FUNCTION public.review_facility_email(UUID, UUID, TEXT, JSONB, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_facility_email(UUID, UUID, TEXT, JSONB, TEXT)
  TO service_role;
