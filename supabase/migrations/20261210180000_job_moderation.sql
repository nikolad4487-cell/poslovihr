begin;
create table public.job_reviews (
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null references public.jobs(id) on delete cascade,
 reviewer_id uuid not null references public.profiles(id),
 approved boolean not null,
 reason text not null default '' check (length(reason) <= 1000),
 created_at timestamptz not null default now(),
 check (approved or length(btrim(reason)) > 0)
);
create index job_reviews_job on public.job_reviews(job_id,created_at desc);
alter table public.job_reviews enable row level security;
revoke all on public.job_reviews from public, anon, authenticated;
grant select on public.job_reviews to authenticated;
grant all on public.job_reviews to service_role;
create policy reviews_read on public.job_reviews for select to authenticated using
 (private.has_role('admin') or (private.has_role('employer') and exists
  (select 1 from public.jobs j where j.id=job_id and j.employer_id=auth.uid())));
create function public.review_job(target_job_id uuid, reviewer_id uuid, approve boolean, reason text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare job public.jobs;
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
 if approve is null then raise exception 'Decision required'; end if;
 if reason is null or length(reason)>1000 or (not approve and length(btrim(reason))=0) then raise exception 'Invalid reason'; end if;
 perform 1 from public.profiles where id=reviewer_id and role='admin' for share;
 if not found then raise exception 'Administrator required' using errcode='42501'; end if;
 select * into job from public.jobs where id=target_job_id for update;
 if not found or job.status <> 'pending' then raise exception 'Pending job not found'; end if;
 if approve then
  perform 1 from public.profiles where id=job.employer_id and role='employer' for share;
  if not found then raise exception 'Approved employer required'; end if;
  if job.source_type <> 'platform' or length(btrim(job.title))=0 or length(btrim(job.company_name))=0
   or length(btrim(job.description))=0 or (job.expires_at is not null and job.expires_at<=now()) then
   raise exception 'Invalid job';
  end if;
 end if;
 update public.jobs set status=case when approve then 'published'::public.job_status else 'rejected'::public.job_status end,
  published_at=case when approve then now() else null end where id=job.id;
 insert into public.job_reviews(job_id,reviewer_id,approved,reason) values(job.id,reviewer_id,approve,btrim(reason));
end $$;
revoke all on function public.review_job(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.review_job(uuid,uuid,boolean,text) to service_role;
commit;
