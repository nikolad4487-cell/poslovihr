-- Apply once after schema.sql, on an isolated development Supabase project first.
-- Atomic migration: invalid existing records cause rollback, never silent deletion.
begin;
-- Accounts created before the initial trigger also receive the safe default role.
insert into public.profiles(id, full_name)
select id, coalesce(raw_user_meta_data ->> 'full_name', '') from auth.users
on conflict(id) do nothing;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.has_role(wanted public.profile_role)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.profiles where id = auth.uid() and role = wanted) $$;
revoke all on function private.has_role(public.profile_role) from public, anon;
grant execute on function private.has_role(public.profile_role) to authenticated;

create table public.employer_account_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  company_name text not null check (length(btrim(company_name)) between 2 and 200),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null))
);
create unique index employer_request_pending on public.employer_account_requests(user_id) where status = 'pending';
create table public.company_profiles (
  employer_id uuid primary key references public.profiles(id) on delete cascade,
  company_name text not null,
  updated_at timestamptz not null default now()
);
alter table public.employer_account_requests enable row level security;
alter table public.company_profiles enable row level security;
create policy requests_read on public.employer_account_requests for select to authenticated
using (user_id = auth.uid() or private.has_role('admin'));
create policy requests_create on public.employer_account_requests for insert to authenticated
with check (user_id = auth.uid() and status = 'pending' and reviewed_at is null and reviewed_by is null and private.has_role('job_seeker'));
create policy company_public_read on public.company_profiles for select to anon, authenticated using (true);

-- Service-only RPCs: the server must derive reviewer_id from a verified admin session.
create function public.bootstrap_first_admin(target_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service role required' using errcode = '42501'; end if;
  lock table public.profiles in share row exclusive mode;
  if exists(select 1 from public.profiles where role = 'admin') then raise exception 'Administrator already exists'; end if;
  update public.profiles set role = 'admin' where id = target_user_id;
  if not found then raise exception 'Profile not found'; end if;
end $$;

create function public.review_employer_account_request(request_id uuid, reviewer_id uuid, approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare req public.employer_account_requests;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service role required' using errcode = '42501'; end if;
  if approve is null then raise exception 'Decision required'; end if;
  perform 1 from public.profiles where id = reviewer_id and role = 'admin' for share;
  if not found then raise exception 'Administrator required' using errcode = '42501'; end if;
  select * into req from public.employer_account_requests where id = request_id for update;
  if not found or req.status <> 'pending' then raise exception 'Pending request not found'; end if;
  perform 1 from public.profiles where id = req.user_id and role = 'job_seeker' for update;
  if not found then raise exception 'Applicant must be a job seeker'; end if;
  update public.employer_account_requests set status = case when approve then 'approved' else 'rejected' end,
    reviewed_by = reviewer_id, reviewed_at = now() where id = req.id;
  if approve then
    update public.profiles set role = 'employer' where id = req.user_id;
    insert into public.company_profiles(employer_id, company_name) values(req.user_id, req.company_name)
    on conflict(employer_id) do update set company_name = excluded.company_name, updated_at = now();
  end if;
end $$;
revoke all on function public.bootstrap_first_admin(uuid) from public, anon, authenticated;
revoke all on function public.review_employer_account_request(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.bootstrap_first_admin(uuid) to service_role;
grant execute on function public.review_employer_account_request(uuid,uuid,boolean) to service_role;
revoke all on function public.handle_new_user(), public.prevent_self_role_change() from public, anon, authenticated;

-- Explicit column privileges complement RLS; changing a role/status is not an edit operation.
revoke all on public.profiles, public.jobs, public.saved_jobs, public.applications,
 public.employer_subscriptions, public.employer_account_requests, public.company_profiles from public, anon, authenticated;
grant select on public.jobs, public.company_profiles to anon;
grant select on public.profiles, public.jobs, public.saved_jobs, public.applications,
 public.employer_subscriptions, public.employer_account_requests, public.company_profiles to authenticated;
grant update(full_name, company_name, phone) on public.profiles to authenticated;
grant insert(user_id, company_name) on public.employer_account_requests to authenticated;
grant insert(employer_id,title,company_name,city,county,hours_per_day,hours_per_week,salary_min,salary_max,
 salary_period,employment_type,work_mode,category,experience_level,description,application_method,
 application_email,source_type,source_url,status,expires_at) on public.jobs to authenticated;
grant update(title,company_name,city,county,hours_per_day,hours_per_week,salary_min,salary_max,
 salary_period,employment_type,work_mode,category,experience_level,description,application_method,
 application_email,source_url,expires_at) on public.jobs to authenticated;
grant delete on public.jobs, public.saved_jobs to authenticated;
grant insert(user_id,job_id) on public.saved_jobs to authenticated;
grant insert(job_id,applicant_id,cover_letter,cv_storage_path) on public.applications to authenticated;
grant all on public.profiles, public.jobs, public.saved_jobs, public.applications,
 public.employer_subscriptions, public.employer_account_requests, public.company_profiles to service_role;

drop policy profile_update_own on public.profiles;
create policy profile_update_own on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());
drop policy jobs_public_published on public.jobs;
create policy jobs_public_published on public.jobs for select to anon, authenticated
using ((status = 'published' and (expires_at is null or expires_at > now())) or employer_id = auth.uid());
create policy jobs_admin_read on public.jobs for select to authenticated using (private.has_role('admin'));
drop policy employers_update_own_pending on public.jobs;
create policy employers_update_own_pending on public.jobs for update to authenticated
using (employer_id = auth.uid() and status = 'pending' and private.has_role('employer'))
with check (employer_id = auth.uid() and status = 'pending' and source_type = 'platform' and private.has_role('employer'));
drop policy employers_delete_own_pending on public.jobs;
create policy employers_delete_own_pending on public.jobs for delete to authenticated
using (employer_id = auth.uid() and status = 'pending' and private.has_role('employer'));
drop policy saved_jobs_insert_own on public.saved_jobs;
create policy saved_jobs_insert_own on public.saved_jobs for insert to authenticated
with check (user_id = auth.uid() and exists(select 1 from public.jobs j where j.id = job_id
 and j.status = 'published' and (j.expires_at is null or j.expires_at > now())));
drop policy applicants_create_application on public.applications;
drop policy applications_select_parties on public.applications;
create policy applications_select_parties on public.applications for select to authenticated
using (applicant_id = auth.uid() or (private.has_role('employer') and exists
 (select 1 from public.jobs j where j.id = job_id and j.employer_id = auth.uid())));
create policy applicants_create_application on public.applications for insert to authenticated
with check (applicant_id = auth.uid() and private.has_role('job_seeker') and status = 'submitted'
 and exists(select 1 from public.jobs j where j.id = job_id and j.status = 'published'
 and j.application_method = 'internal' and (j.expires_at is null or j.expires_at > now())));

alter table public.jobs add constraint nonnegative_salary check
 ((salary_min is null or salary_min >= 0) and (salary_max is null or salary_max >= 0));
alter table public.jobs add constraint valid_weekly_hours check
 (hours_per_week is null or (hours_per_week > 0 and hours_per_week <= 168));
create function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger profiles_updated before update on public.profiles for each row execute function private.touch_updated_at();
create trigger jobs_updated before update on public.jobs for each row execute function private.touch_updated_at();
revoke all on function private.touch_updated_at() from public, anon, authenticated;
commit;
