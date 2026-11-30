-- Jalankan di Supabase SQL Editor setelah membuat project.
-- Untuk akun pertama: buat user di Authentication > Users, lalu insert profile role admin secara manual.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null check (role in ('admin','surveyor')) default 'surveyor',
  created_at timestamptz not null default now()
);

create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  questions jsonb not null default '[]'::jsonb,
  status text not null check (status in ('draft','published','closed')) default 'draft',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys(id),
  surveyor_id uuid not null references public.profiles(id),
  respondent_name text not null check (char_length(btrim(respondent_name)) between 1 and 150), respondent_address text not null check (char_length(btrim(respondent_address)) between 1 and 500), answers jsonb not null,
  latitude double precision,
  longitude double precision,
  location_accuracy double precision,
  location_source text check (location_source in ('gps','manual')),
  created_at timestamptz not null default now(),
  check (latitude is null or latitude between -90 and 90),
  check (longitude is null or longitude between -180 and 180)
);

create table if not exists public.survey_documentations (
  id uuid primary key default gen_random_uuid(),
  survey_response_id uuid not null references public.survey_responses(id) on delete cascade,
  file_path text not null,
  caption text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.surveys enable row level security;
alter table public.survey_responses enable row level security;
alter table public.survey_documentations enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin') $$;

create policy "profile read own or admin" on public.profiles for select
using (id=auth.uid() or public.is_admin());
create policy "admin manage profiles" on public.profiles for all
using (public.is_admin()) with check (public.is_admin());

create policy "surveyors read published surveys, admin all" on public.surveys for select
using (status='published' or public.is_admin());
create policy "admin create surveys" on public.surveys for insert
with check (public.is_admin());
create policy "admin update surveys" on public.surveys for update
using (public.is_admin()) with check (public.is_admin());
create policy "admin delete surveys" on public.surveys for delete
using (public.is_admin());

create policy "surveyor insert own response" on public.survey_responses for insert
with check (surveyor_id=auth.uid() and exists(select 1 from public.surveys s where s.id=survey_id and s.status='published'));
create policy "surveyor read own response or admin" on public.survey_responses for select
using (surveyor_id=auth.uid() or public.is_admin());
create policy "admin delete survey responses" on public.survey_responses for delete
using (public.is_admin());

create policy "documentation insert own response" on public.survey_documentations for insert
with check (exists(select 1 from public.survey_responses r where r.id=survey_response_id and r.surveyor_id=auth.uid()));
create policy "documentation read own response or admin" on public.survey_documentations for select
using (exists(select 1 from public.survey_responses r where r.id=survey_response_id and r.surveyor_id=auth.uid()) or public.is_admin());
create policy "admin delete survey documentation metadata" on public.survey_documentations for delete
using (public.is_admin());

-- Storage bucket private. Max 1 MB per file; images only.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('ikm-documentation','ikm-documentation',false,1048576,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "surveyor upload own documentation" on storage.objects for insert
with check (
  bucket_id='ikm-documentation'
  and (storage.foldername(name))[1]=auth.uid()::text
);
create policy "admin delete survey documentation files" on storage.objects for delete
using (bucket_id='ikm-documentation' and public.is_admin());
create policy "surveyor read own documentation or admin" on storage.objects for select
using (
  bucket_id='ikm-documentation'
  and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin())
);
