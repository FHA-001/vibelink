-- ============================================
-- CARD DESIGNS: ESSENTIAL AND PREMIUM
-- ============================================
-- Upgrades the saved card design table:
--   - tier: essential or premium
--   - full-card colour and accent colour as hex colours (replaces theme and accent)
--   - 9 layouts and 10 fonts
--   - an optional uploaded logo with its position and size (Premium only)
-- The rules for each tier are enforced here in the database, not only on the
-- page, so an Essential design can never carry Premium features.
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- ============================================

-- 1. New columns
alter table public.card_designs
  add column if not exists tier text not null default 'essential',
  add column if not exists bg_color text,
  add column if not exists accent_color text,
  add column if not exists logo_data text,
  add column if not exists logo_x numeric(5,4) not null default 0.2000,
  add column if not exists logo_y numeric(5,4) not null default 0.2200,
  add column if not exists logo_scale numeric(5,4) not null default 0.1600;

-- 2. Carry the old theme and accent choices over into the new colour columns
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'card_designs' and column_name = 'theme'
  ) then
    update public.card_designs
    set bg_color = case theme when 'light' then '#FBF8F0' else '#182D3A' end
    where bg_color is null;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'card_designs' and column_name = 'accent'
  ) then
    update public.card_designs
    set accent_color = case accent
      when 'teal' then '#2A9D8F'
      when 'coral' then '#E76F51'
      when 'sky' then '#3B82C4'
      when 'violet' then '#7C5CBF'
      when 'rose' then '#D6457E'
      else '#C9A227'
    end
    where accent_color is null;
  end if;
end $$;

update public.card_designs set bg_color = '#182D3A' where bg_color is null;
update public.card_designs set accent_color = '#C9A227' where accent_color is null;

alter table public.card_designs
  alter column bg_color set not null,
  alter column accent_color set not null;

alter table public.card_designs
  drop column if exists theme,
  drop column if exists accent;

-- 3. Rules for every row
alter table public.card_designs drop constraint if exists card_designs_layout_check;
alter table public.card_designs add constraint card_designs_layout_check
  check (layout in ('classic', 'centered', 'bold', 'split', 'minimal', 'stripe', 'frame', 'banner', 'mirror'));

alter table public.card_designs drop constraint if exists card_designs_font_check;
alter table public.card_designs add constraint card_designs_font_check
  check (font in ('modern', 'classic', 'friendly', 'compact', 'poppins', 'montserrat', 'lora', 'spacegrotesk', 'robotoslab', 'cormorant'));

alter table public.card_designs drop constraint if exists card_designs_tier_check;
alter table public.card_designs add constraint card_designs_tier_check
  check (tier in ('essential', 'premium'));

alter table public.card_designs drop constraint if exists card_designs_bg_color_check;
alter table public.card_designs add constraint card_designs_bg_color_check
  check (bg_color ~ '^#[0-9A-F]{6}$');

alter table public.card_designs drop constraint if exists card_designs_accent_color_check;
alter table public.card_designs add constraint card_designs_accent_color_check
  check (accent_color ~ '^#[0-9A-F]{6}$');

-- The logo is a small PNG, JPEG or WebP picture stored as text. SVG is not allowed.
alter table public.card_designs drop constraint if exists card_designs_logo_check;
alter table public.card_designs add constraint card_designs_logo_check
  check (
    logo_data is null
    or (
      char_length(logo_data) <= 400000
      and logo_data ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$'
    )
  );

alter table public.card_designs drop constraint if exists card_designs_logo_position_check;
alter table public.card_designs add constraint card_designs_logo_position_check
  check (
    logo_x between 0 and 1
    and logo_y between 0 and 1
    and logo_scale between 0.05 and 0.5
  );

-- 4. Replace the two functions (the old save function had a different shape)
drop function if exists public.save_my_card_design(text, text, text, text, text, text, text, boolean);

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
      'logo_scale', d.logo_scale
    )
    from public.card_designs d
    where d.user_id = auth.uid()
  );
end;
$$;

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
  p_logo_scale numeric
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
     show_company, logo_data, logo_x, logo_y, logo_scale, updated_at)
  values
    (auth.uid(), p_tier, p_layout, p_font, v_bg, v_accent, v_name, v_title, v_company,
     coalesce(p_show_company, true), p_logo_data,
     coalesce(p_logo_x, 0.2), coalesce(p_logo_y, 0.22), coalesce(p_logo_scale, 0.16),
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
    updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.get_my_card_design() from public, anon;
revoke all on function public.save_my_card_design(text, text, text, text, text, text, text, text, boolean, text, numeric, numeric, numeric) from public, anon;

grant execute on function public.get_my_card_design() to authenticated;
grant execute on function public.save_my_card_design(text, text, text, text, text, text, text, text, boolean, text, numeric, numeric, numeric) to authenticated;

-- Check (read-only): the new columns exist
select column_name
from information_schema.columns
where table_schema = 'public' and table_name = 'card_designs'
order by ordinal_position;