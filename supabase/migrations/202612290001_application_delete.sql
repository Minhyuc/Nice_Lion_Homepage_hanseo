begin;

-- One active challenge per administrator. Only the Edge Function can issue or redeem it.
create table public.application_delete_codes (
  admin_id uuid primary key references public.application_admins(user_id) on delete cascade,
  application_id uuid not null references public.club_applications(id) on delete cascade,
  email text not null,
  digest text not null,
  issued_at timestamptz not null,
  attempts smallint not null default 0
);

alter table public.application_delete_codes enable row level security;
revoke all on public.application_delete_codes from public, anon, authenticated, service_role;
revoke delete on public.club_applications from public, anon, authenticated;

create function public.issue_application_delete_code(
  p_admin uuid, p_application uuid, p_email text, p_digest text
) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.application_admins a join auth.users u on u.id = a.user_id
    where a.user_id = p_admin and u.email = p_email and u.email_confirmed_at is not null
  ) then return 'denied'; end if;

  if not exists (select 1 from public.club_applications where id = p_application)
    then return 'missing'; end if;

  insert into public.application_delete_codes as c
    (admin_id, application_id, email, digest, issued_at)
  values (p_admin, p_application, p_email, p_digest, clock_timestamp())
  on conflict (admin_id) do update set
    application_id = excluded.application_id, email = excluded.email,
    digest = excluded.digest, issued_at = excluded.issued_at, attempts = 0
  where c.issued_at <= clock_timestamp() - interval '60 seconds';

  if not found then return 'wait'; end if;
  return 'issued';
end;
$$;

create function public.confirm_application_delete(
  p_admin uuid, p_application uuid, p_email text, p_digest text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  challenge public.application_delete_codes%rowtype;
begin
  if not exists (
    select 1 from public.application_admins a join auth.users u on u.id = a.user_id
    where a.user_id = p_admin and u.email = p_email and u.email_confirmed_at is not null
  ) then return 'denied'; end if;

  -- Consistent lock order when two administrators confirm the same application.
  perform 1 from public.club_applications where id = p_application for update;
  if not found then return 'missing'; end if;

  select * into challenge from public.application_delete_codes
    where admin_id = p_admin and application_id = p_application and email = p_email
    for update;
  if not found or challenge.issued_at <= clock_timestamp() - interval '10 minutes'
    then return 'expired'; end if;
  if challenge.attempts >= 5 then return 'locked'; end if;
  if challenge.digest <> p_digest then
    update public.application_delete_codes set attempts = attempts + 1 where admin_id = p_admin;
    if challenge.attempts = 4 then return 'locked'; end if;
    return 'incorrect';
  end if;

  -- The foreign key removes the challenge in the same transaction.
  delete from public.club_applications where id = p_application;
  return 'deleted';
end;
$$;

revoke all on function public.issue_application_delete_code(uuid, uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.confirm_application_delete(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.issue_application_delete_code(uuid, uuid, text, text) to service_role;
grant execute on function public.confirm_application_delete(uuid, uuid, text, text) to service_role;

commit;
