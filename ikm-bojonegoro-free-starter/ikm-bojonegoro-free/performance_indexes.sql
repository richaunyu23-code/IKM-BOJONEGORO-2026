-- Safe to run repeatedly on an existing Supabase project.
-- These indexes support the app's survey, response-history, and photo queries.
create index if not exists surveys_status_created_at_idx
  on public.surveys (status, created_at desc);

create index if not exists surveys_created_at_id_idx
  on public.surveys (created_at desc, id);

create index if not exists survey_responses_created_at_id_idx
  on public.survey_responses (created_at, id);

create index if not exists survey_responses_survey_created_at_id_idx
  on public.survey_responses (survey_id, created_at, id);

create index if not exists survey_responses_surveyor_created_at_id_idx
  on public.survey_responses (surveyor_id, created_at, id);

create index if not exists survey_documentations_response_created_at_idx
  on public.survey_documentations (survey_response_id, created_at desc);

analyze public.surveys;
analyze public.survey_responses;
analyze public.survey_documentations;
