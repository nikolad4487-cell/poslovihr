-- Run once after the earlier migrations. Signup intent never grants privileges.
begin;
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare company text;
begin
  insert into public.profiles(id,full_name)
  values(new.id,coalesce(new.raw_user_meta_data ->> 'full_name',''));
  if new.raw_user_meta_data ->> 'account_type' = 'employer' then
    company := btrim(coalesce(new.raw_user_meta_data ->> 'company_name',''));
    if length(company) < 2 or length(company) > 200 then
      raise exception 'Employer company name must contain 2 to 200 characters' using errcode='22023';
    end if;
    insert into public.employer_account_requests(user_id,company_name) values(new.id,company);
  end if;
  return new;
end $$;
revoke all on function public.handle_new_user() from public,anon,authenticated;
commit;
