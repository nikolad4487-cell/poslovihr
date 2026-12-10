-- PosloviHR initial database schema
-- Run this in Supabase SQL Editor. Enable email confirmation in Auth settings as appropriate.

create extension if not exists pgcrypto;

create type public.profile_role as enum ('job_seeker', 'employer', 'admin');
create type public.job_status as enum ('pending', 'published', 'rejected', 'expired');
create type public.application_method as enum ('internal', 'external');
create type public.employment_source as enum ('platform', 'partner');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role public.profile_role not null default 'job_seeker',
  company_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid references public.profiles(id) on delete set null,
  title text not null,
  company_name text not null,
  city text,
  county text,
  hours_per_day numeric(3,1),
  hours_per_week numeric(4,1),
  salary_min numeric(10,2),
  salary_max numeric(10,2),
  salary_period text not null default 'monthly',
  employment_type text not null default 'Ugovor o radu',
  work_mode text not null default 'Na lokaciji',
  category text not null default 'Ostalo',
  experience_level text,
  description text not null,
  application_method public.application_method not null default 'internal',
  application_email text,
  source_type public.employment_source not null default 'platform',
  source_name text,
  source_url text,
  external_id text,
  status public.job_status not null default 'pending',
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_hours_per_day check (hours_per_day is null or (hours_per_day > 0 and hours_per_day <= 24)),
  constraint valid_salary check (salary_min is null or salary_max is null or salary_max >= salary_min),
  constraint external_source_needs_url check (source_type <> 'partner' or source_url is not null)
);

create unique index jobs_external_dedupe on public.jobs(source_name, external_id)
where external_id is not null;
create index jobs_search_idx on public.jobs(status, city, hours_per_day, category, published_at desc);
create index jobs_employer_idx on public.jobs(employer_id, created_at desc);

create table public.saved_jobs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, job_id)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  cover_letter text,
  cv_storage_path text,
  status text not null default 'submitted',
  created_at timestamptz not null default now(),
  unique(job_id, applicant_id)
);

create table public.employer_subscriptions (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null default 'free',
  status text not null default 'inactive',
  billing_provider text,
  provider_customer_id text,
  provider_subscription_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);

-- Create a profile for each new Auth user. Users start as job seekers.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Prevent users from promoting themselves to employer/admin through profile updates.
create or replace function public.prevent_self_role_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.role is distinct from old.role and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Changing account role requires administrator approval';
  end if;
  return new;
end;
$$;

create trigger prevent_profile_role_change
before update on public.profiles
for each row execute procedure public.prevent_self_role_change();

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.saved_jobs enable row level security;
alter table public.applications enable row level security;
alter table public.employer_subscriptions enable row level security;

-- Profiles: users can view/update their own profile. Public employer display fields
-- should later be exposed through a restricted view if needed.
create policy "profile_select_own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profile_update_own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id and role <> 'admin');

-- Published jobs are public. Employers can view their own drafts/pending listings.
create policy "jobs_public_published" on public.jobs for select to anon, authenticated using (status = 'published' or employer_id = auth.uid());
create policy "employers_create_jobs" on public.jobs for insert to authenticated with check (
  employer_id = auth.uid()
  and status = 'pending'
  and source_type = 'platform'
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'employer')
);
create policy "employers_update_own_pending" on public.jobs for update to authenticated using (employer_id = auth.uid() and status = 'pending') with check (employer_id = auth.uid() and status = 'pending');
create policy "employers_delete_own_pending" on public.jobs for delete to authenticated using (employer_id = auth.uid() and status = 'pending');

create policy "saved_jobs_select_own" on public.saved_jobs for select to authenticated using (user_id = auth.uid());
create policy "saved_jobs_insert_own" on public.saved_jobs for insert to authenticated with check (user_id = auth.uid());
create policy "saved_jobs_delete_own" on public.saved_jobs for delete to authenticated using (user_id = auth.uid());

create policy "applications_select_parties" on public.applications for select to authenticated using (
  applicant_id = auth.uid() or exists(select 1 from public.jobs j where j.id = job_id and j.employer_id = auth.uid())
);
create policy "applicants_create_application" on public.applications for insert to authenticated with check (applicant_id = auth.uid());

create policy "subscriptions_select_own" on public.employer_subscriptions for select to authenticated using (employer_id = auth.uid());

-- NOTE: Never expose the Supabase service-role key in the browser.
-- Admin moderation and subscription writes must be performed server-side after
-- adding a secure admin authorization mechanism.
