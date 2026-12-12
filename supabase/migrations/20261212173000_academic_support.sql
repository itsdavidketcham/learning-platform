create table if not exists public.academic_questions (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users (id) on delete cascade,
  assigned_tutor_id uuid references auth.users (id) on delete set null,
  subject_slug text not null check (subject_slug in ('mathematics', 'life-sciences')),
  topic text not null check (char_length(btrim(topic)) between 1 and 120),
  question text not null check (char_length(btrim(question)) between 1 and 5000),
  status text not null default 'open' check (status in ('open', 'assigned', 'answered', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists academic_questions_learner_updated_idx
  on public.academic_questions (learner_id, updated_at desc);
create index if not exists academic_questions_tutor_updated_idx
  on public.academic_questions (assigned_tutor_id, updated_at desc);

create table if not exists public.academic_replies (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.academic_questions (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  attachment_path text check (
    attachment_path is null or attachment_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9._-]+$'
  ),
  created_at timestamptz not null default now()
);

create index if not exists academic_replies_question_created_idx
  on public.academic_replies (question_id, created_at);

alter table public.academic_questions enable row level security;
alter table public.academic_replies enable row level security;

revoke all on public.academic_questions, public.academic_replies from anon, authenticated;
grant select, insert on public.academic_questions to authenticated;
grant update (assigned_tutor_id, status) on public.academic_questions to authenticated;
grant select, insert on public.academic_replies to authenticated;

create policy "Participants can read academic questions"
  on public.academic_questions for select to authenticated
  using (
    learner_id = (select auth.uid())
    or assigned_tutor_id = (select auth.uid())
    or (select public.current_user_role()) = 'admin'
  );

create policy "Students can submit their own academic questions"
  on public.academic_questions for insert to authenticated
  with check (
    learner_id = (select auth.uid())
    and assigned_tutor_id is null
    and status = 'open'
    and (select public.current_user_role()) = 'student'
  );

create policy "Admins can assign academic questions"
  on public.academic_questions for update to authenticated
  using ((select public.current_user_role()) = 'admin')
  with check ((select public.current_user_role()) = 'admin');

create policy "Participants can read academic replies"
  on public.academic_replies for select to authenticated
  using (
    exists (
      select 1
      from public.academic_questions q
      where q.id = question_id
        and (
          q.learner_id = (select auth.uid())
          or q.assigned_tutor_id = (select auth.uid())
          or (select public.current_user_role()) = 'admin'
        )
    )
  );

create policy "Conversation participants can add replies"
  on public.academic_replies for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1
      from public.academic_questions q
      where q.id = question_id
        and q.status <> 'closed'
        and (
          (q.learner_id = (select auth.uid()) and (select public.current_user_role()) = 'student')
          or (q.assigned_tutor_id = (select auth.uid()) and (select public.current_user_role()) = 'tutor')
          or (select public.current_user_role()) = 'admin'
        )
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academic-attachments',
  'academic-attachments',
  false,
  20971520,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Conversation participants can read academic attachments" on storage.objects;
create policy "Conversation participants can read academic attachments"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'academic-attachments'
    and exists (
      select 1
      from public.academic_questions q
      where q.id::text = (storage.foldername(name))[1]
        and (
          q.learner_id = (select auth.uid())
          or q.assigned_tutor_id = (select auth.uid())
          or (select public.current_user_role()) = 'admin'
        )
    )
  );

drop policy if exists "Conversation participants can upload academic attachments" on storage.objects;
create policy "Conversation participants can upload academic attachments"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'academic-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (
      select 1
      from public.academic_questions q
      where q.id::text = (storage.foldername(name))[1]
        and (
          (q.learner_id = (select auth.uid()) and (select public.current_user_role()) = 'student')
          or (q.assigned_tutor_id = (select auth.uid()) and (select public.current_user_role()) = 'tutor')
          or (select public.current_user_role()) = 'admin'
        )
    )
  );

drop policy if exists "Users can remove their own academic attachments" on storage.objects;
create policy "Users can remove their own academic attachments"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'academic-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (
      select 1
      from public.academic_questions q
      where q.id::text = (storage.foldername(name))[1]
        and (
          q.learner_id = (select auth.uid())
          or q.assigned_tutor_id = (select auth.uid())
          or (select public.current_user_role()) = 'admin'
        )
    )
  );
