begin;
-- Keep the existing column grants: status, owner, source and timestamps are not editable.
-- Editing a rejected/expired/pending row does not publish it; published rows stay published.
drop policy employers_update_own_pending on public.jobs;
create policy employers_update_own_jobs on public.jobs for update to authenticated
using (employer_id=auth.uid() and source_type='platform' and private.has_role('employer'))
with check (employer_id=auth.uid() and source_type='platform' and work_start_date is not null and private.has_role('employer'));
commit;
