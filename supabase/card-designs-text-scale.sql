-- ============================================
-- CARD DESIGNS: TEXT SIZE
-- ============================================
-- The customer can make the name, title and company text bigger or smaller
-- (0.8 to 1.3, where 1 is the usual size). Safe to run more than once.
-- Run this in Supabase so the text size is saved with the design. Until it
-- has run, the site still saves designs through the older save function and
-- only the text size is left out, so nothing breaks either way.
-- ============================================

alter table public.card_designs
  add column if not exists text_scale numeric(4,2) not null default 1;

alter table public.card_designs drop constraint if exists card_designs_text_scale_check;
alter table public.card_designs add constraint card_designs_text_scale_check
  check (text_scale between 0.8 and 1.3);

create or replace function public.get_my_card_design()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
begin
  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  return (
    select jsonb_build_object(
      'tier', d.tier,
      'layout', d.layout,
      'font', d.font,
      'bg_color', d.bg_color,
      'accent_color', d.accent_color,
      'display_name', d.display_name,
      'title', d.title,
      'company', d.company,
      'show_company', d.show_company,
      'logo_data', d.logo_data,
      'logo_x', d.logo_x,
      'logo_y', d.logo_y,
      'logo_scale', d.logo_scale,
      'front_logo_show', d.front_logo_show,
      'back_logo_show', d.back_logo_show,
      'back_logo_x', d.back_logo_x,
      'back_logo_y', d.back_logo_y,
      'back_logo_scale', d.back_logo_scale,
      'text_scale', d.text_scale
    )
    from public.card_designs d
    where d.user_id = auth.uid()
  );
end;
$$;

-- New save function with 19 arguments. The older ones stay until the new site is live.
create or replace function public.save_my_card_design(
  p_tier text,
  p_layout text,
  p_font text,
  p_bg_color text,
  p_accent_color text,
  p_name text,
  p_title text,
  p_company text,
  p_show_company boolean,
  p_logo_data text,
  p_logo_x numeric,
  p_logo_y numeric,
  p_logo_scale numeric,
  p_front_logo_show boolean,
  p_back_logo_show boolean,
  p_back_logo_x numeric,
  p_back_logo_y numeric,
  p_back_logo_scale numeric,
  p_text_scale numeric
)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_name text;
  v_title text;
  v_company text;
  v_bg text := upper(btrim(coalesce(p_bg_color, '')));
  v_accent text := upper(btrim(coalesce(p_accent_color, '')));
  v_back_show boolean := coalesce(p_back_logo_show, false) and p_logo_data is not null;
  v_front_show boolean := coalesce(p_front_logo_show, true);
  -- Keep the text size inside the range the designer offers
  v_text_scale numeric := least(1.3, greatest(0.8, coalesce(p_text_scale, 1)));
begin
  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  if p_tier is null or p_tier not in ('essential', 'premium') then
    raise exception 'Please choose Essential or Premium';
  end if;

  if v_bg !~ '^#[0-9A-F]{6}$' or v_accent !~ '^#[0-9A-F]{6}$' then
    raise exception 'That colour is not valid';
  end if;

  -- A logo always shows on at least one side
  if p_logo_data is not null and not v_front_show and not v_back_show then
    v_front_show := true;
  end if;

  -- Plain text only: strip control characters and trim
  v_name := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
  v_title := nullif(btrim(regexp_replace(coalesce(p_title, ''), '[[:cntrl:]]', '', 'g')), '');
  v_company := nullif(btrim(regexp_replace(coalesce(p_company, ''), '[[:cntrl:]]', '', 'g')), '');

  if v_name = '' then
    raise exception 'Please enter the name for your card';
  end if;

  -- Essential keeps to the Essential choices. The rest belongs to Premium.
  if p_tier = 'essential' then
    if p_layout not in ('classic', 'centered', 'bold') then
      raise exception 'That layout is part of the Premium card';
    end if;
    if p_font not in ('modern', 'classic', 'friendly', 'compact') then
      raise exception 'That font is part of the Premium card';
    end if;
    if v_bg not in ('#182D3A', '#FBF8F0') then
      raise exception 'Custom card colours are part of the Premium card';
    end if;
    if v_accent not in ('#C9A227', '#2A9D8F', '#E76F51', '#3B82C4', '#7C5CBF', '#D6457E') then
      raise exception 'That accent colour is part of the Premium card';
    end if;
    if p_logo_data is not null then
      raise exception 'Logo upload is part of the Premium card';
    end if;
  end if;

  insert into public.card_designs
    (user_id, tier, layout, font, bg_color, accent_color, display_name, title, company,
     show_company, logo_data, logo_x, logo_y, logo_scale,
     front_logo_show, back_logo_show, back_logo_x, back_logo_y, back_logo_scale,
     text_scale, updated_at)
  values
    (auth.uid(), p_tier, p_layout, p_font, v_bg, v_accent, v_name, v_title, v_company,
     coalesce(p_show_company, true), p_logo_data,
     coalesce(p_logo_x, 0.2), coalesce(p_logo_y, 0.22), coalesce(p_logo_scale, 0.16),
     v_front_show, v_back_show, coalesce(p_back_logo_x, 0.5), coalesce(p_back_logo_y, 0.4),
     coalesce(p_back_logo_scale, 0.2),
     v_text_scale,
     timezone('utc'::text, now()))
  on conflict (user_id) do update set
    tier = excluded.tier,
    layout = excluded.layout,
    font = excluded.font,
    bg_color = excluded.bg_color,
    accent_color = excluded.accent_color,
    display_name = excluded.display_name,
    title = excluded.title,
    company = excluded.company,
    show_company = excluded.show_company,
    logo_data = excluded.logo_data,
    logo_x = excluded.logo_x,
    logo_y = excluded.logo_y,
    logo_scale = excluded.logo_scale,
    front_logo_show = excluded.front_logo_show,
    back_logo_show = excluded.back_logo_show,
    back_logo_x = excluded.back_logo_x,
    back_logo_y = excluded.back_logo_y,
    back_logo_scale = excluded.back_logo_scale,
    text_scale = excluded.text_scale,
    updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.get_my_card_design() from public, anon;
revoke all on function public.save_my_card_design(text, text, text, text, text, text, text, text, boolean, text, numeric, numeric, numeric, boolean, boolean, numeric, numeric, numeric, numeric) from public, anon;

grant execute on function public.get_my_card_design() to authenticated;
grant execute on function public.save_my_card_design(text, text, text, text, text, text, text, text, boolean, text, numeric, numeric, numeric, boolean, boolean, numeric, numeric, numeric, numeric) to authenticated;

-- A change to the text size also sends a design back to "New" in the admin print queue
create or replace function public.reset_print_status_on_design_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.tier, new.layout, new.font, new.bg_color, new.accent_color, new.display_name,
      new.title, new.company, new.show_company, new.logo_data, new.logo_x, new.logo_y, new.logo_scale,
      new.front_logo_show, new.back_logo_show, new.back_logo_x, new.back_logo_y, new.back_logo_scale,
      new.text_scale)
     is distinct from
     (old.tier, old.layout, old.font, old.bg_color, old.accent_color, old.display_name,
      old.title, old.company, old.show_company, old.logo_data, old.logo_x, old.logo_y, old.logo_scale,
      old.front_logo_show, old.back_logo_show, old.back_logo_x, old.back_logo_y, old.back_logo_scale,
      old.text_scale)
  then
    update public.card_design_admin
    set print_status = 'new', updated_at = now()
    where user_id = new.user_id and print_status <> 'new';
  end if;
  return new;
end;
$$;

-- Check (read-only): the new column exists
select column_name
from information_schema.columns
where table_schema = 'public' and table_name = 'card_designs' and column_name = 'text_scale';