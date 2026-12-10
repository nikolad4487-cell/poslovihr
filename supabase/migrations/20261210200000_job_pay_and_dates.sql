begin;
alter table public.jobs
 add column hourly_rate numeric(10,2),
 add column work_start_date date,
 add column work_end_date date;
alter table public.jobs add constraint valid_hourly_rate check (hourly_rate is null or hourly_rate>=0);
alter table public.jobs add constraint valid_work_dates check
 (work_end_date is null or (work_start_date is not null and work_end_date>=work_start_date));
-- Existing rows are preserved; enforce consistent terms for new/updated student jobs.
alter table public.jobs add constraint valid_student_pay check
 (employment_type not in ('Studentski ugovor','Učenički ugovor') or
  (hourly_rate is not null and salary_period='hourly' and salary_min is null and salary_max is null)) not valid;
alter table public.jobs add constraint separate_pay_types check
 (hourly_rate is null or (employment_type in ('Studentski ugovor','Učenički ugovor') and salary_period='hourly' and salary_min is null and salary_max is null));
grant insert(hourly_rate,work_start_date,work_end_date), update(hourly_rate,work_start_date,work_end_date) on public.jobs to authenticated;
drop policy employers_create_jobs on public.jobs;
create policy employers_create_jobs on public.jobs for insert to authenticated with check
 (employer_id=auth.uid() and status='pending' and source_type='platform' and work_start_date is not null and private.has_role('employer'));
commit;
