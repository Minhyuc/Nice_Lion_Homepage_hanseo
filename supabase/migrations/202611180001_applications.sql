begin;

create table public.application_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.club_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(btrim(name)) between 1 and 100),
  department text not null check (length(btrim(department)) between 1 and 200),
  student_no text not null check (student_no ~ '^20[0-9]{7}$'),
  contact text not null check (contact ~ '^[0-9]{10,11}$'),
  apply_part text not null check (apply_part in ('디자인', '백엔드', '프론트엔드')),
  tech_stack text[] not null default '{}' check (cardinality(tech_stack) <= 32),
  motivation text not null check (length(btrim(motivation)) between 1 and 10000)
);

create index club_applications_part_date on public.club_applications (apply_part, created_at desc, id);
alter table public.application_admins enable row level security;
alter table public.club_applications enable row level security;

revoke all on public.application_admins, public.club_applications from public, anon, authenticated;
grant select on public.application_admins to authenticated;
grant select on public.club_applications to authenticated;
grant insert (name, department, student_no, contact, apply_part, tech_stack, motivation)
  on public.club_applications to anon, authenticated;

create policy "Read own admin membership" on public.application_admins
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Submit application" on public.club_applications
  for insert to anon, authenticated with check (true);

create policy "Admins can read applications" on public.club_applications
  for select to authenticated using (
    exists (select 1 from public.application_admins where user_id = (select auth.uid()))
  );

commit;
