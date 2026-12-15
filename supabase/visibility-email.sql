-- ============================================
-- ALLOW "email" IN profile_visibility
-- ============================================
-- The save error "Invalid profile_visibility configuration" came from the
-- trigger enforce_profile_visibility_config, which calls two functions.
-- Both only knew the older keys. This adds "email" to both, and makes
-- email private (false) by default for profiles that do not have it yet.
-- Nothing else changes. Safe to run more than once.
-- Run in the Supabase SQL Editor.
-- ============================================

CREATE OR REPLACE FUNCTION public.validate_profile_visibility_config(visibility jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare
  allowed_keys text[] := array['profile_photo','full_name','job_title','company_school','bio','interests','website','linkedin','twitter','github','instagram','phone','whatsapp','email'];
  key_record text;
begin
  if jsonb_typeof(visibility) != 'object' then
    return false;
  end if;

  for key_record in select jsonb_object_keys(visibility)
  loop
    if not (key_record = any(allowed_keys)) then
      return false;
    end if;
    if jsonb_typeof(visibility->key_record) != 'boolean' then
      return false;
    end if;
  end loop;

  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.normalize_profile_visibility_config(visibility jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare
  defaults jsonb := '{"profile_photo":true,"full_name":false,"job_title":true,"company_school":true,"bio":true,"interests":true,"website":false,"linkedin":false,"twitter":false,"github":false,"instagram":false,"phone":false,"whatsapp":false,"email":false}'::jsonb;
begin
  return defaults || visibility;
end;
$function$;

-- ============================================
-- CHECKS (read-only). Expected results:
--   first query: true
--   second query: false (an unknown key is still rejected)
-- ============================================
select public.validate_profile_visibility_config('{"email": true, "phone": false}'::jsonb) as email_allowed;
select public.validate_profile_visibility_config('{"not_a_real_key": true}'::jsonb) as unknown_key_rejected;