begin;
-- Supply dates for older role-test fixtures; dropped before required-date tests.
alter table public.jobs alter column work_start_date set default date '2027-01-01';
create temporary table results(label text primary key);
grant insert, select on results to anon, authenticated, service_role;
create function pg_temp.ok(value boolean, label text) returns void language plpgsql as $$
begin
 if value is distinct from true then raise exception 'FAIL: %', label; end if;
 insert into results values(label);
end $$;
create function pg_temp.denied(statement text, expected_state text, label text) returns void language plpgsql as $$
declare actual_state text;
begin
 begin
  execute statement;
 exception when others then get stacked diagnostics actual_state = returned_sqlstate;
 end;
 if actual_state is distinct from expected_state then
  raise exception 'FAIL: %, expected %, got %', label, expected_state, actual_state;
 end if;
 insert into results values(label);
end $$;
insert into auth.users(id,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001','{}'),
 ('00000000-0000-0000-0000-000000000002','{}'),
 ('00000000-0000-0000-0000-000000000003','{"role":"admin"}'),
 ('00000000-0000-0000-0000-000000000004','{}');
select pg_temp.ok((select count(*)=5 from public.profiles where role='job_seeker'), 'signup and backfill ignore forged metadata role');
set local role service_role;
set local request.jwt.claim.role = 'service_role';
select public.bootstrap_first_admin('00000000-0000-0000-0000-000000000001');
select pg_temp.ok((select role='admin' from public.profiles where id='00000000-0000-0000-0000-000000000001'),'bootstrap admin');
select pg_temp.denied($$select public.bootstrap_first_admin('00000000-0000-0000-0000-000000000002')$$,'P0001','bootstrap cannot repeat');

set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.ok((select count(*)=1 from public.profiles),'profiles private');
select pg_temp.denied($$update public.profiles set role='admin' where id=auth.uid()$$,'42501','cannot promote self');
select pg_temp.denied($$insert into public.profiles(id,role) values(auth.uid(),'admin')$$,'42501','cannot insert forged profile');
select pg_temp.denied($$select public.bootstrap_first_admin(auth.uid())$$,'42501','client cannot bootstrap');
select pg_temp.denied($$select public.review_employer_account_request(gen_random_uuid(),auth.uid(),true)$$,'42501','client cannot approve employer');
update public.profiles set full_name='Candidate' where id=auth.uid();
select pg_temp.ok((select full_name='Candidate' from public.profiles),'own profile editable');
select pg_temp.denied($$insert into public.jobs(employer_id,title,company_name,description) values(auth.uid(),'Test','Test','Test')$$,'42501','candidate cannot publish');
insert into public.employer_account_requests(user_id,company_name) values(auth.uid(),'Demo company');
select pg_temp.denied($$insert into public.employer_account_requests(user_id,company_name) values(auth.uid(),'Duplicate')$$,'23505','one pending employer request');
select pg_temp.denied($$insert into public.employer_account_requests(user_id,company_name,status) values(auth.uid(),'Forge','approved')$$,'42501','cannot forge approved request');
select pg_temp.denied($$insert into public.employer_account_requests(user_id,company_name) values('00000000-0000-0000-0000-000000000002','Other')$$,'42501','cannot request for someone else');

set local role service_role;
set local request.jwt.claim.role = 'service_role';
select pg_temp.denied($$select public.review_employer_account_request((select id from public.employer_account_requests limit 1),'00000000-0000-0000-0000-000000000002',true)$$,'42501','reviewer must be admin');
select public.review_employer_account_request((select id from public.employer_account_requests limit 1),'00000000-0000-0000-0000-000000000001',true);
select pg_temp.ok((select role='employer' from public.profiles where id='00000000-0000-0000-0000-000000000003'),'approval promotes employer');
select pg_temp.ok((select count(*)=1 from public.employer_account_requests where status='approved' and reviewed_at is not null),'approval audited');
select pg_temp.denied($$select public.review_employer_account_request((select id from public.employer_account_requests limit 1),'00000000-0000-0000-0000-000000000001',true)$$,'P0001','cannot review twice');

set local role anon;
set local request.jwt.claim.role = 'anon';
set local request.jwt.claim.sub = '';
select pg_temp.ok((select company_name='Demo company' from public.company_profiles),'public company display');
select pg_temp.denied('select * from public.profiles','42501','anon cannot read profiles');
select pg_temp.denied('select * from public.employer_account_requests','42501','anon cannot read requests');
select pg_temp.denied($$select public.bootstrap_first_admin(gen_random_uuid())$$,'42501','anon cannot bootstrap');

set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
insert into public.jobs(employer_id,title,company_name,description,source_type,status)
 values(auth.uid(),'Owned pending','Demo company','Description','platform','pending');
select pg_temp.ok((select count(*)=1 from public.jobs),'employer sees own pending');
update public.jobs set title='Edited' where employer_id=auth.uid();
select pg_temp.ok((select count(*)=1 from public.jobs where title='Edited'),'employer edits own pending');
select pg_temp.denied($$update public.jobs set status='published' where employer_id=auth.uid()$$,'42501','employer cannot self approve');
select pg_temp.denied($$update public.jobs set source_type='partner' where employer_id=auth.uid()$$,'42501','employer cannot change origin');
select pg_temp.denied($$insert into public.jobs(employer_id,title,company_name,description,status) values(auth.uid(),'Bad','Bad','Bad','published')$$,'42501','employer cannot insert published');
select pg_temp.denied($$update public.jobs set salary_min=-1 where employer_id=auth.uid()$$,'23514','negative salary rejected');
select pg_temp.denied($$update public.jobs set hours_per_week=169 where employer_id=auth.uid()$$,'23514','invalid weekly hours rejected');

set local role service_role;
set local request.jwt.claim.role = 'service_role';
insert into public.jobs(id,employer_id,title,company_name,description,status,expires_at,application_method) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','Active','Demo','Description','published',now()+interval '1 day','internal'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','Expired','Demo','Description','published',now()-interval '1 day','internal'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000003','External','Demo','Description','published',null,'external'),
 ('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000003','Pending','Demo','Description','pending',null,'internal');
update public.profiles set role='job_seeker' where id='00000000-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
with changed as (update public.jobs set title='Not allowed' where status='pending' returning id)
 select pg_temp.ok((select count(*)=0 from changed),'revoked employer cannot edit');
with changed as (delete from public.jobs where status='pending' returning id)
 select pg_temp.ok((select count(*)=0 from changed),'revoked employer cannot delete');
select pg_temp.denied($$insert into public.jobs(employer_id,title,company_name,description) values(auth.uid(),'No','No','No')$$,'42501','revoked employer cannot insert');

set local role anon;
set local request.jwt.claim.role = 'anon';
set local request.jwt.claim.sub = '';
select pg_temp.ok((select count(*)=2 from public.jobs),'anonymous sees only active published jobs');
set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.ok((select count(*)=0 from public.employer_account_requests),'requests private to owner and admin');
insert into public.saved_jobs(user_id,job_id) values(auth.uid(),'10000000-0000-0000-0000-000000000001');
select pg_temp.ok((select count(*)=1 from public.saved_jobs),'save active job');
select pg_temp.denied($$insert into public.saved_jobs(user_id,job_id) values(auth.uid(),'10000000-0000-0000-0000-000000000004')$$,'42501','cannot save pending');
select pg_temp.denied($$insert into public.saved_jobs(user_id,job_id) values(auth.uid(),'10000000-0000-0000-0000-000000000002')$$,'42501','cannot save expired');
insert into public.applications(job_id,applicant_id,cover_letter) values('10000000-0000-0000-0000-000000000001',auth.uid(),'Hello');
select pg_temp.ok((select count(*)=1 from public.applications),'apply to active internal job');
select pg_temp.denied($$insert into public.applications(job_id,applicant_id) values('10000000-0000-0000-0000-000000000001',auth.uid())$$,'23505','cannot duplicate application');
select pg_temp.denied($$insert into public.applications(job_id,applicant_id) values('10000000-0000-0000-0000-000000000003',auth.uid())$$,'42501','cannot internally apply to external job');
select pg_temp.denied($$insert into public.applications(job_id,applicant_id) values('10000000-0000-0000-0000-000000000004',auth.uid())$$,'42501','cannot apply to pending');
select pg_temp.denied($$insert into public.applications(job_id,applicant_id) values('10000000-0000-0000-0000-000000000002',auth.uid())$$,'42501','cannot apply to expired');
select pg_temp.denied($$insert into public.applications(job_id,applicant_id) values('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004')$$,'42501','cannot apply as another user');
select pg_temp.denied($$insert into public.employer_subscriptions(employer_id,status) values(auth.uid(),'active')$$,'42501','cannot forge paid subscription');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select pg_temp.ok((select count(*)=0 from public.saved_jobs),'cannot read others favorites');
select pg_temp.ok((select count(*)=0 from public.applications),'cannot read others applications');
with changed as (delete from public.saved_jobs returning user_id)
 select pg_temp.ok((select count(*)=0 from changed),'cannot delete others favorites');
insert into public.employer_account_requests(user_id,company_name) values(auth.uid(),'Rejected company');
set local role service_role;
set local request.jwt.claim.role = 'service_role';
select public.review_employer_account_request((select id from public.employer_account_requests where user_id='00000000-0000-0000-0000-000000000004'),'00000000-0000-0000-0000-000000000001',false);
select pg_temp.ok((select role='job_seeker' from public.profiles where id='00000000-0000-0000-0000-000000000004'),'rejection keeps candidate role');
select pg_temp.ok((select count(*)=0 from public.company_profiles where employer_id='00000000-0000-0000-0000-000000000004'),'rejection does not publish company');

set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.ok((select count(*)=0 from public.applications),'demoted employer cannot read applicants');
set local role service_role;
set local request.jwt.claim.role = 'service_role';
update public.profiles set role='employer' where id='00000000-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
select pg_temp.ok((select count(*)=1 from public.applications),'approved employer reads own applicants');
select pg_temp.denied($$insert into public.applications(job_id,applicant_id) values('10000000-0000-0000-0000-000000000003',auth.uid())$$,'42501','employer cannot submit candidate application');

set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.ok((select count(*)=5 from public.jobs),'admin can inspect all jobs');
select pg_temp.ok((select count(*)=2 from public.employer_account_requests),'admin can inspect requests');
select pg_temp.denied($$update public.jobs set status='published' where status='pending'$$,'42501','admin client cannot bypass server moderation');
select pg_temp.denied($$select public.review_employer_account_request(gen_random_uuid(),auth.uid(),true)$$,'42501','admin client cannot invoke service RPC');
-- Moderation uses the verified service boundary and records an audit row.
select pg_temp.denied($$select public.review_job('10000000-0000-0000-0000-000000000004',auth.uid(),true,'')$$,'42501','admin client cannot invoke job RPC');
set local role service_role;
set local request.jwt.claim.role = 'service_role';
select pg_temp.denied($$select public.review_job('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000002',true,'')$$,'42501','job reviewer must be admin');
select public.review_job('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001',true,'Checked');
select pg_temp.ok((select status='published' and published_at is not null from public.jobs where id='10000000-0000-0000-0000-000000000004'),'review publishes job');
select pg_temp.ok((select count(*)=1 from public.job_reviews where approved),'job approval audited');
select pg_temp.denied($$select public.review_job('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001',false,'Too late')$$,'P0001','cannot review job twice');
select pg_temp.denied($$select public.review_job((select id from public.jobs where title='Edited'),'00000000-0000-0000-0000-000000000001',false,'')$$,'P0001','rejection requires reason');
select public.review_job((select id from public.jobs where title='Edited'),'00000000-0000-0000-0000-000000000001',false,'Missing details');
select pg_temp.ok((select status='rejected' from public.jobs where title='Edited'),'review rejects job');
select pg_temp.ok((select count(*)=1 from public.job_reviews where not approved and reason='Missing details'),'rejection audited with reason');
insert into public.jobs(id,employer_id,title,company_name,description,status,expires_at) values
 ('10000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000003','Stale','Demo','Description','pending',now()-interval '1 day');
select pg_temp.denied($$select public.review_job('10000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000001',true,'')$$,'P0001','cannot publish expired job');
update public.profiles set role='job_seeker' where id='00000000-0000-0000-0000-000000000003';
update public.jobs set expires_at=null where id='10000000-0000-0000-0000-000000000005';
select pg_temp.denied($$select public.review_job('10000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000001',true,'')$$,'P0001','cannot publish for demoted employer');
set local role anon;
set local request.jwt.claim.role = 'anon';
set local request.jwt.claim.sub = '';
select pg_temp.denied('select * from public.job_reviews','42501','anonymous cannot read moderation audit');
select pg_temp.ok((select count(*)=1 from public.jobs where id='10000000-0000-0000-0000-000000000004'),'approved job becomes public');
select pg_temp.ok((select count(*)=0 from public.jobs where title='Edited'),'rejected job not public');
set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.ok((select count(*)=0 from public.job_reviews),'candidate cannot read audit');
select pg_temp.denied($$insert into public.job_reviews(job_id,reviewer_id,approved) values('10000000-0000-0000-0000-000000000004',auth.uid(),true)$$,'42501','client cannot forge audit');
reset role;
select pg_temp.ok((select count(*)=8 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity),'all eight tables have RLS');
insert into auth.users(id,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000010','{"account_type":"employer","company_name":"  Demo signup company  ","full_name":"Nikola Đurić","role":"admin"}'),
 ('00000000-0000-0000-0000-000000000011','{"account_type":"job_seeker","full_name":"Ana Novak","role":"employer"}');
select pg_temp.ok((select role='job_seeker' and full_name='Nikola Đurić' from public.profiles where id='00000000-0000-0000-0000-000000000010'),'employer signup never promotes account');
select pg_temp.ok((select company_name='Demo signup company' and status='pending' and reviewed_by is null from public.employer_account_requests where user_id='00000000-0000-0000-0000-000000000010'),'employer signup creates pending request');
select pg_temp.ok((select role='job_seeker' and full_name='Ana Novak' from public.profiles where id='00000000-0000-0000-0000-000000000011'),'candidate signup preserves safe role');
select pg_temp.ok((select count(*)=0 from public.employer_account_requests where user_id='00000000-0000-0000-0000-000000000011'),'candidate signup does not request employer access');
select pg_temp.denied($$insert into auth.users(id,raw_user_meta_data) values('00000000-0000-0000-0000-000000000012','{"account_type":"employer","company_name":" "}')$$,'22023','employer signup requires company');
select pg_temp.ok((select count(*)=0 from auth.users where id='00000000-0000-0000-0000-000000000012'),'invalid signup rolls back auth user');
select pg_temp.ok((select count(*)=0 from public.profiles where id='00000000-0000-0000-0000-000000000012'),'invalid signup rolls back profile');
alter table public.jobs alter column work_start_date drop default;
set local role service_role;
set local request.jwt.claim.role = 'service_role';
update public.profiles set role='employer' where id='00000000-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select pg_temp.denied($$insert into public.jobs(employer_id,title,company_name,description) values(auth.uid(),'No dates','Demo','Description')$$,'42501','new employer job requires start date');
insert into public.jobs(employer_id,title,company_name,description,work_start_date,salary_min,salary_max)
 values(auth.uid(),'Monthly pay','Demo','Description','2027-01-01',1000,1500);
select pg_temp.ok((select work_end_date is null and salary_min=1000 from public.jobs where title='Monthly pay'),'monthly job accepts optional end date');
insert into public.jobs(employer_id,title,company_name,description,employment_type,salary_period,hourly_rate,work_start_date,work_end_date)
 values(auth.uid(),'Student pay','Demo','Description','Studentski ugovor','hourly',6.50,'2027-01-01','2027-06-30'),
 (auth.uid(),'Pupil pay','Demo','Description','Učenički ugovor','hourly',7,'2027-01-01',null);
select pg_temp.ok((select count(*)=2 from public.jobs where title in ('Student pay','Pupil pay') and hourly_rate is not null and salary_min is null),'student and pupil rates saved separately');
select pg_temp.denied($$insert into public.jobs(employer_id,title,company_name,description,work_start_date,work_end_date) values(auth.uid(),'Bad dates','Demo','Description','2027-06-01','2027-01-01')$$,'23514','end cannot precede start');
select pg_temp.denied($$insert into public.jobs(employer_id,title,company_name,description,employment_type,salary_period,work_start_date) values(auth.uid(),'Missing rate','Demo','Description','Studentski ugovor','hourly','2027-01-01')$$,'23514','student rate required');
select pg_temp.denied($$insert into public.jobs(employer_id,title,company_name,description,employment_type,salary_period,hourly_rate,salary_min,work_start_date) values(auth.uid(),'Mixed pay','Demo','Description','Učenički ugovor','hourly',6.50,1000,'2027-01-01')$$,'23514','cannot mix hourly rate and monthly salary');
select pg_temp.denied($$insert into public.jobs(employer_id,title,company_name,description,hourly_rate,work_start_date) values(auth.uid(),'Wrong type','Demo','Description',6.50,'2027-01-01')$$,'23514','employment contract cannot use student rate');
select pg_temp.denied($$update public.jobs set hourly_rate=-1 where title='Student pay'$$,'23514','negative hourly rate rejected');
set local role service_role;
set local request.jwt.claim.role = 'service_role';
update public.jobs set status='published' where title='Monthly pay';
set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
update public.jobs set title='Edited published',salary_min=1100 where title='Monthly pay';
select pg_temp.ok((select status='published' and salary_min=1100 from public.jobs where title='Edited published'),'employer edits own published job without reapproval');
select pg_temp.denied($$update public.jobs set status='pending' where title='Edited published'$$,'42501','editing cannot change publication status');
select pg_temp.denied($$update public.jobs set employer_id='00000000-0000-0000-0000-000000000004' where title='Edited published'$$,'42501','editing cannot transfer owner');
set local role service_role;
set local request.jwt.claim.role = 'service_role';
update public.profiles set role='employer' where id='00000000-0000-0000-0000-000000000004';
set local role authenticated;
set local request.jwt.claim.role = 'authenticated';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
with changed as (update public.jobs set title='Stolen job' where title='Edited published' returning id)
 select pg_temp.ok((select count(*)=0 from changed),'employer cannot edit another employer job');
reset role;
select count(*) as passed_checks from results;
rollback;
