-- Section G: Operational Retention Summary, Rate-Limit Cleanup & Guardian Consent Timestamp

ALTER TABLE public.guardians
  ADD COLUMN IF NOT EXISTS consent_recorded_at timestamptz DEFAULT now();

CREATE OR REPLACE FUNCTION public.reset_expired_auth_rate_limits()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_updated integer := 0;
BEGIN
  UPDATE public.auth_rate_limits
  SET attempts = 0, locked_until = NULL
  WHERE locked_until IS NOT NULL
    AND locked_until < now()
    AND attempts > 0;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_expired_auth_rate_limits() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_expired_auth_rate_limits() TO service_role;

CREATE OR REPLACE FUNCTION public.get_retention_candidates(p_retention_days integer DEFAULT 90)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cutoff timestamptz;
  v_students integer := 0;
  v_staff integer := 0;
  v_rate_limits integer := 0;
BEGIN
  IF p_retention_days < 30 THEN
    RAISE EXCEPTION 'Retention days must be at least 30';
  END IF;
  v_cutoff := now() - make_interval(days => p_retention_days);

  SELECT count(*) INTO v_students FROM public.students WHERE deleted_at IS NOT NULL AND deleted_at < v_cutoff;
  SELECT count(*) INTO v_staff FROM public.staff_members WHERE deleted_at IS NOT NULL AND deleted_at < v_cutoff;
  SELECT count(*) INTO v_rate_limits FROM public.auth_rate_limits WHERE window_started_at < now() - interval '7 days';

  RETURN jsonb_build_object(
    'retentionDays', p_retention_days,
    'cutoff', v_cutoff,
    'expiredSoftDeletedStudents', v_students,
    'expiredSoftDeletedStaff', v_staff,
    'staleRateLimitBuckets', v_rate_limits
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_retention_candidates(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_retention_candidates(integer) TO service_role;
