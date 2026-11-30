-- Run in Supabase SQL Editor before using the admin delete feature.
-- Only admins can delete individual survey responses and related documentation.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='public'
      and tablename='survey_responses'
      and policyname='admin delete survey responses'
  ) then
    create policy "admin delete survey responses" on public.survey_responses for delete
    using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='public'
      and tablename='survey_documentations'
      and policyname='admin delete survey documentation metadata'
  ) then
    create policy "admin delete survey documentation metadata" on public.survey_documentations for delete
    using (public.is_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='storage'
      and tablename='objects'
      and policyname='admin delete survey documentation files'
  ) then
    create policy "admin delete survey documentation files" on storage.objects for delete
    using (bucket_id='ikm-documentation' and public.is_admin());
  end if;
end
$$;
