-- ============================================
-- PUBLIC EMAIL ON PROFILES
-- ============================================
-- Adds an optional "email" visibility switch, the same way phone works.
--   - Private (default): email is shared only after the owner approves a request.
--   - Public: anyone who opens the profile can see the email, including visitors
--     who are not signed in.
-- Only two functions change. No tables change. Safe to run more than once.
-- Run in the Supabase SQL Editor.
-- ============================================

-- 1. What a visitor receives when they open a profile
CREATE OR REPLACE FUNCTION public.get_profile_for_view(target_username text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  target_profile profiles%rowtype;
  viewer_id uuid;
  is_owner boolean;
  is_connected boolean;
  visibility_config jsonb;
  result jsonb;
  v_details public.profile_contact_details%rowtype;
  v_phone_public boolean;
  v_wa_public boolean;
  v_email_public boolean;
begin
  viewer_id := auth.uid();

  select * into target_profile
  from public.profiles
  where username = target_username;

  if not found then
    return null;
  end if;

  is_owner := (viewer_id is not null and viewer_id = target_profile.id);

  if viewer_id is not null and not is_owner then
    if exists (
      select 1 from public.user_blocks
      where (blocker_id = viewer_id and blocked_id = target_profile.id)
         or (blocker_id = target_profile.id and blocked_id = viewer_id)
    ) then
      return null;
    end if;
  end if;

  if viewer_id is not null and not is_owner then
    select exists(
      select 1 from public.connections
      where (user_one_id = viewer_id and user_two_id = target_profile.id)
         or (user_one_id = target_profile.id and user_two_id = viewer_id)
    ) into is_connected;
  else
    is_connected := false;
  end if;

  visibility_config := target_profile.profile_visibility;

  if is_owner or is_connected then
    result := to_jsonb(target_profile);
    if is_connected then
      result := result - 'updated_at';
      result := result - 'profile_visibility';
    end if;
  else
    result := jsonb_build_object(
      'id', target_profile.id,
      'username', target_profile.username,
      'full_name', case when (visibility_config->>'full_name')::boolean = true then target_profile.full_name else null end,
      'job_title', case when (visibility_config->>'job_title')::boolean = true then target_profile.job_title else null end,
      'company_school', case when (visibility_config->>'company_school')::boolean = true then target_profile.company_school else null end,
      'bio', case when (visibility_config->>'bio')::boolean = true then target_profile.bio else null end,
      'interests', case when (visibility_config->>'interests')::boolean = true then target_profile.interests else null end,
      'website', case when (visibility_config->>'website')::boolean = true then target_profile.website else null end,
      'linkedin', case when (visibility_config->>'linkedin')::boolean = true then target_profile.linkedin else null end,
      'twitter', case when (visibility_config->>'twitter')::boolean = true then target_profile.twitter else null end,
      'github', case when (visibility_config->>'github')::boolean = true then target_profile.github else null end,
      'instagram', case when (visibility_config->>'instagram')::boolean = true then target_profile.instagram else null end,
      'profile_photo', case when (visibility_config->>'profile_photo')::boolean = true then target_profile.profile_photo else null end
    );
  end if;

  -- Contact details live in a private table. They are added only when allowed:
  -- phone and email when the owner made them public, WhatsApp when public or the viewer is connected.
  select * into v_details from public.profile_contact_details where user_id = target_profile.id;

  if v_details.user_id is not null then
    v_phone_public := coalesce((visibility_config->>'phone')::boolean, false);
    v_wa_public := coalesce((visibility_config->>'whatsapp')::boolean, false);
    v_email_public := coalesce((visibility_config->>'email')::boolean, false);

    if v_phone_public and v_details.phone is not null then
      result := result || jsonb_build_object('phone', v_details.phone);
    end if;

    if v_email_public and v_details.email is not null then
      result := result || jsonb_build_object('email', v_details.email);
    end if;

    if v_details.whatsapp is not null and (is_owner or is_connected or v_wa_public) then
      result := result || jsonb_build_object('whatsapp', v_details.whatsapp);
    end if;
  end if;

  return result;
end;
$function$;

-- 2. What a signed-in visitor sees in the "Private contact details" box.
--    A public email now counts as approved, so the box shows it instead of
--    asking for a request.
CREATE OR REPLACE FUNCTION public.get_contact_card(p_owner_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_details public.profile_contact_details%rowtype;
  v_email_status text;
  v_phone_status text;
  v_vis jsonb;
  v_phone_public boolean;
  v_email_public boolean;
begin
  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  if p_owner_id is null
     or p_owner_id = auth.uid()
     or not exists (select 1 from public.profiles where id = p_owner_id)
     or public.contact_users_blocked(auth.uid(), p_owner_id) then
    return jsonb_build_object(
      'email_available', false, 'phone_available', false,
      'email_status', null, 'phone_status', null,
      'email', null, 'phone', null
    );
  end if;

  select * into v_details from public.profile_contact_details where user_id = p_owner_id;

  select profile_visibility into v_vis from public.profiles where id = p_owner_id;
  v_phone_public := coalesce((v_vis->>'phone')::boolean, false) and v_details.phone is not null;
  v_email_public := coalesce((v_vis->>'email')::boolean, false) and v_details.email is not null;

  select status into v_email_status from public.contact_requests
  where requester_id = auth.uid() and owner_id = p_owner_id and kind = 'email';

  select status into v_phone_status from public.contact_requests
  where requester_id = auth.uid() and owner_id = p_owner_id and kind = 'phone';

  return jsonb_build_object(
    'email_available', v_details.email is not null,
    'phone_available', v_details.phone is not null,
    'email_status', case when v_email_public then 'approved' else v_email_status end,
    'phone_status', case when v_phone_public then 'approved' else v_phone_status end,
    'email', case when v_email_public or v_email_status = 'approved' then v_details.email end,
    'phone', case when v_phone_public or v_phone_status = 'approved' then v_details.phone end
  );
end;
$function$;

-- ============================================
-- CHECK (read-only). Replace YOUR_USERNAME, then run it as a stranger would:
--   select public.get_profile_for_view('YOUR_USERNAME');
-- "email" appears only when the email switch is on and an email is saved.
-- ============================================