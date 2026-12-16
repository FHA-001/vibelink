-- ============================================
-- SAVED CARD DESIGNS
-- ============================================
-- One saved NFC card design per member. The design is stored as choices
-- (theme, layout, font, colour, text), never as a picture. The card artwork is
-- drawn from these choices, so it always matches the preview.
-- Members read and save only through the two functions below. Admin tools
-- will read the table later through the service role.
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- ============================================

create table if not exists public.card_designs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('light', 'dark')),
  layout text not null default 'classic' check (layout in ('classic', 'centered', 'bold')),
  font text not null default 'modern' check (font in ('modern', 'classic', 'friendly', 'compact')),
  accent text not null default 'gold' check (accent in ('gold', 'teal', 'coral', 'sky', 'violet', 'rose')),
  display_name text not null check (char_length(display_name) between 1 and 40),
  title text check (title is null or char_length(title) <= 50),
  company text check (company is null or char_length(company) <= 50),
  show_company boolean not null default true,
  updated_at timestamptz not null default timezone('utc'::text, now())
);

-- No direct table access: only through the functions below
alter table public.card_designs enable row level security;
revoke all on public.card_designs from anon, authenticated;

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
      'theme', d.theme,
      'layout', d.layout,
      'font', d.font,
      'accent', d.accent,
      'display_name', d.display_name,
      'title', d.title,
      'company', d.company,
      'show_company', d.show_company
    )
    from public.card_designs d
    where d.user_id = auth.uid()
  );
end;
$$;

create or replace function public.save_my_card_design(
  p_theme text,
  p_layout text,
  p_font text,
  p_accent text,
  p_name text,
  p_title text,
  p_company text,
  p_show_company boolean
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
begin
  if auth.uid() is null then
    raise exception 'User must be authenticated';
  end if;

  -- Plain text only: strip control characters and trim
  v_name := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
  v_title := nullif(btrim(regexp_replace(coalesce(p_title, ''), '[[:cntrl:]]', '', 'g')), '');
  v_company := nullif(btrim(regexp_replace(coalesce(p_company, ''), '[[:cntrl:]]', '', 'g')), '');

  if v_name = '' then
    raise exception 'Please enter the name for your card';
  end if;

  insert into public.card_designs
    (user_id, theme, layout, font, accent, display_name, title, company, show_company, updated_at)
  values
    (auth.uid(), p_theme, p_layout, p_font, p_accent, v_name, v_title, v_company,
     coalesce(p_show_company, true), timezone('utc'::text, now()))
  on conflict (user_id) do update set
    theme = excluded.theme,
    layout = excluded.layout,
    font = excluded.font,
    accent = excluded.accent,
    display_name = excluded.display_name,
    title = excluded.title,
    company = excluded.company,
    show_company = excluded.show_company,
    updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.get_my_card_design() from public, anon;
revoke all on function public.save_my_card_design(text, text, text, text, text, text, text, boolean) from public, anon;

grant execute on function public.get_my_card_design() to authenticated;
grant execute on function public.save_my_card_design(text, text, text, text, text, text, text, boolean) to authenticated;

-- Check (read-only): the table exists and is empty until someone saves a design
select count(*) as saved_designs from public.card_designs;