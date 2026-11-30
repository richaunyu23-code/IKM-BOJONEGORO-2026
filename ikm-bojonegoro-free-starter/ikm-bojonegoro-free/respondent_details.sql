-- Run in Supabase SQL Editor before deploying the frontend update.
-- Existing responses are preserved; the constraints apply to new or updated rows.
alter table public.survey_responses
  add column if not exists respondent_name text,
  add column if not exists respondent_address text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.survey_responses'::regclass
      and conname='survey_responses_respondent_name_check'
  ) then
    alter table public.survey_responses
      add constraint survey_responses_respondent_name_check
      check (respondent_name is not null and char_length(btrim(respondent_name)) between 1 and 150)
      not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid='public.survey_responses'::regclass
      and conname='survey_responses_respondent_address_check'
  ) then
    alter table public.survey_responses
      add constraint survey_responses_respondent_address_check
      check (respondent_address is not null and char_length(btrim(respondent_address)) between 1 and 500)
      not valid;
  end if;
end
$$;
