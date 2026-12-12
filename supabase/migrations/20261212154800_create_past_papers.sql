create table if not exists public.past_papers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  subject_slug text not null check (subject_slug in ('mathematics', 'life-sciences')),
  grade smallint not null check (grade in (10, 11, 12)),
  year smallint not null check (year between 2000 and 2100),
  session text not null check (
    session in ('March', 'May/June', 'August/September', 'November', 'Supplementary', 'Other')
  ),
  paper_number text check (paper_number is null or char_length(paper_number) <= 30),
  paper_type text not null check (paper_type in ('question-paper', 'memorandum')),
  storage_path text not null unique,
  source_url text check (source_url is null or source_url ~ '^https?://'),
  uploaded_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists past_papers_subject_grade_year_idx
  on public.past_papers (subject_slug, grade, year desc);
create index if not exists past_papers_session_type_idx
  on public.past_papers (session, paper_type);

alter table public.past_papers enable row level security;

revoke all on public.past_papers from anon, authenticated;
grant select on public.past_papers to anon, authenticated;
grant insert, update, delete on public.past_papers to authenticated;

drop policy if exists "Anyone can read past papers" on public.past_papers;
create policy "Anyone can read past papers"
  on public.past_papers
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Admins can add past papers" on public.past_papers;
create policy "Admins can add past papers"
  on public.past_papers
  for insert
  to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (select public.current_user_role()) = 'admin'
  );

drop policy if exists "Admins can update past papers" on public.past_papers;
create policy "Admins can update past papers"
  on public.past_papers
  for update
  to authenticated
  using ((select public.current_user_role()) = 'admin')
  with check ((select public.current_user_role()) = 'admin');

drop policy if exists "Admins can delete past papers" on public.past_papers;
create policy "Admins can delete past papers"
  on public.past_papers
  for delete
  to authenticated
  using ((select public.current_user_role()) = 'admin');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('past-papers', 'past-papers', true, 20971520, array['application/pdf'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins can upload their own past papers" on storage.objects;
create policy "Admins can upload their own past papers"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'past-papers'
    and (select public.current_user_role()) = 'admin'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Admins can remove their own past papers" on storage.objects;
create policy "Admins can remove their own past papers"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'past-papers'
    and (select public.current_user_role()) = 'admin'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
