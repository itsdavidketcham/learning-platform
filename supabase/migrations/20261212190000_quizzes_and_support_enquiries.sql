create table if not exists public.custom_quizzes (
  id uuid primary key default gen_random_uuid(),
  subject_slug text not null check (subject_slug in ('mathematics', 'life-sciences')),
  grade smallint not null check (grade in (10, 11, 12)),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 1000),
  questions jsonb not null check (
    jsonb_typeof(questions) = 'array'
    and jsonb_array_length(questions) between 1 and 50
  ),
  is_published boolean not null default false,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists custom_quizzes_subject_grade_updated_idx
  on public.custom_quizzes (subject_slug, grade, updated_at desc);

alter table public.custom_quizzes enable row level security;
revoke all on public.custom_quizzes from anon, authenticated;
grant select, insert, update, delete on public.custom_quizzes to authenticated;

drop policy if exists "Authors can read authorised quizzes" on public.custom_quizzes;
create policy "Authors can read authorised quizzes"
  on public.custom_quizzes for select to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = custom_quizzes.subject_slug
        and permission.can_create_quizzes
        and (select public.current_user_role()) = 'tutor'
    )
  );

  drop policy if exists "Admins and authorised tutors can create quizzes" on public.custom_quizzes;
create policy "Admins and authorised tutors can create quizzes"
  on public.custom_quizzes for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      (select public.current_user_role()) = 'admin'
      or exists (
        select 1
        from public.tutor_subject_permissions permission
        where permission.tutor_id = (select auth.uid())
          and permission.subject_slug = custom_quizzes.subject_slug
          and permission.can_create_quizzes
          and (select public.current_user_role()) = 'tutor'
      )
    )
  );

  drop policy if exists "Admins and authorised tutors can update quizzes" on public.custom_quizzes;
create policy "Admins and authorised tutors can update quizzes"
  on public.custom_quizzes for update to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = custom_quizzes.subject_slug
        and permission.can_create_quizzes
        and (select public.current_user_role()) = 'tutor'
    )
  )
  with check (
    (select public.current_user_role()) = 'admin'
    or exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = custom_quizzes.subject_slug
        and permission.can_create_quizzes
        and (select public.current_user_role()) = 'tutor'
    )
  );

  drop policy if exists "Admins and authorised tutors can delete quizzes" on public.custom_quizzes;
create policy "Admins and authorised tutors can delete quizzes"
  on public.custom_quizzes for delete to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = custom_quizzes.subject_slug
        and permission.can_create_quizzes
        and (select public.current_user_role()) = 'tutor'
    )
  );

create or replace function public.get_published_quiz(p_quiz_id uuid)
returns table (
  quiz_id uuid,
  subject_slug text,
  grade smallint,
  title text,
  description text,
  questions jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    quiz.id,
    quiz.subject_slug,
    quiz.grade,
    quiz.title,
    quiz.description,
    coalesce(
      (
        select jsonb_agg(question.value - 'answer_index' - 'explanation' order by question.ordinality)
        from jsonb_array_elements(quiz.questions) with ordinality as question(value, ordinality)
      ),
      '[]'::jsonb
    )
  from public.custom_quizzes quiz
  where quiz.id = p_quiz_id
    and quiz.is_published
    and auth.uid() is not null
    and (select public.current_user_role()) = 'student'
$$;

revoke all on function public.get_published_quiz(uuid) from public, anon;
grant execute on function public.get_published_quiz(uuid) to authenticated;

create or replace function public.list_published_quizzes()
returns table (
  quiz_id uuid,
  subject_slug text,
  grade smallint,
  title text,
  description text
)
language sql
stable
security definer
set search_path = ''
as $$
  select quiz.id, quiz.subject_slug, quiz.grade, quiz.title, quiz.description
  from public.custom_quizzes quiz
  where quiz.is_published
    and auth.uid() is not null
    and (select public.current_user_role()) = 'student'
  order by quiz.subject_slug, quiz.grade, quiz.title
$$;

revoke all on function public.list_published_quizzes() from public, anon;
grant execute on function public.list_published_quizzes() to authenticated;

create or replace function public.submit_custom_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb
)
returns table (
  attempt_id uuid,
  score integer,
  question_count integer,
  review jsonb,
  completed_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quiz public.custom_quizzes%rowtype;
  v_question jsonb;
  v_options jsonb;
  v_answer integer;
  v_answer_numeric numeric;
  v_correct_answer integer;
  v_score integer := 0;
  v_index integer := 0;
  v_review jsonb := '[]'::jsonb;
  v_attempt_id uuid := gen_random_uuid();
  v_completed_at timestamptz := now();
  v_question_count integer;
begin
  if auth.uid() is null or (select public.current_user_role()) is distinct from 'student' then
    raise exception 'A learner account is required to submit a quiz.';
  end if;

  select * into v_quiz
  from public.custom_quizzes
  where id = p_quiz_id and is_published;

  if not found then
    raise exception 'This quiz is unavailable.';
  end if;

  v_question_count := jsonb_array_length(v_quiz.questions);
  if jsonb_typeof(p_answers) is distinct from 'array' then
    raise exception 'Submit one answer for every quiz question.';
  end if;
  if jsonb_array_length(p_answers) <> v_question_count then
    raise exception 'Submit one answer for every quiz question.';
  end if;

  for v_question in select value from jsonb_array_elements(v_quiz.questions)
  loop
    v_options := v_question -> 'options';
    if jsonb_typeof(v_options) is distinct from 'array'
      or jsonb_array_length(v_options) < 2
      or jsonb_array_length(v_options) > 6
      or jsonb_typeof(v_question -> 'prompt') is distinct from 'string'
      or char_length(btrim(v_question ->> 'prompt')) = 0
      or jsonb_typeof(v_question -> 'answer_index') is distinct from 'number' then
      raise exception 'This quiz contains an invalid question.';
    end if;
    if exists (
      select 1
      from jsonb_array_elements(v_options) as option_item(value)
      where jsonb_typeof(option_item.value) is distinct from 'string'
        or char_length(btrim(option_item.value #>> '{}')) = 0
    ) then
      raise exception 'This quiz contains an invalid answer option.';
    end if;
    v_answer_numeric := (v_question ->> 'answer_index')::numeric;
    if v_answer_numeric <> trunc(v_answer_numeric)
      or v_answer_numeric < 0
      or v_answer_numeric >= jsonb_array_length(v_options) then
      raise exception 'This quiz contains an invalid correct answer.';
    end if;
    v_correct_answer := v_answer_numeric::integer;
    if jsonb_typeof(p_answers -> v_index) is distinct from 'number' then
      raise exception 'A quiz answer is invalid.';
    end if;
    v_answer_numeric := (p_answers ->> v_index)::numeric;
    if v_answer_numeric <> trunc(v_answer_numeric)
      or v_answer_numeric < 0
      or v_answer_numeric >= jsonb_array_length(v_options) then
      raise exception 'A quiz answer is invalid.';
    end if;
    v_answer := v_answer_numeric::integer;
    if v_answer = v_correct_answer then
      v_score := v_score + 1;
    end if;
    v_review := v_review || jsonb_build_array(jsonb_build_object(
      'correct', v_answer = v_correct_answer,
      'correct_answer', v_correct_answer,
      'explanation', coalesce(v_question ->> 'explanation', '')
    ));
    v_index := v_index + 1;
  end loop;

  insert into public.assessment_attempts (
    id, user_id, assessment_slug, subject_slug, score, question_count, completed_at
  ) values (
    v_attempt_id, (select auth.uid()), 'custom-' || v_quiz.id::text,
    v_quiz.subject_slug, v_score, v_question_count, v_completed_at
  );

  return query select v_attempt_id, v_score, v_question_count, v_review, v_completed_at;
end;
$$;

revoke all on function public.submit_custom_quiz_attempt(uuid, jsonb) from public, anon;
grant execute on function public.submit_custom_quiz_attempt(uuid, jsonb) to authenticated;

drop policy if exists "Admins can view all attempts" on public.assessment_attempts;
create policy "Admins can view all attempts"
  on public.assessment_attempts for select to authenticated
  using ((select public.current_user_role()) = 'admin');

create or replace function public.tutor_get_performance_summary()
returns table (
  subject_slug text,
  attempt_count bigint,
  total_score bigint,
  total_questions bigint,
  latest_attempt_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or (select public.current_user_role()) is distinct from 'tutor' then
    raise exception 'Tutor permission is required.';
  end if;

  return query
  select
    attempt.subject_slug,
    count(*)::bigint,
    coalesce(sum(attempt.score), 0)::bigint,
    coalesce(sum(attempt.question_count), 0)::bigint,
    max(attempt.completed_at)
  from public.assessment_attempts attempt
  join public.tutor_subject_permissions permission
    on permission.subject_slug = attempt.subject_slug
   and permission.tutor_id = (select auth.uid())
   and permission.can_view_performance
  group by attempt.subject_slug;
end;
$$;

revoke all on function public.tutor_get_performance_summary() from public, anon;
grant execute on function public.tutor_get_performance_summary() to authenticated;

create table if not exists public.support_enquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  sender_email text not null check (char_length(btrim(sender_email)) between 3 and 320),
  subject text not null check (char_length(btrim(subject)) between 1 and 120),
  message text not null check (char_length(btrim(message)) between 1 and 5000),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists support_enquiries_created_idx
  on public.support_enquiries (created_at desc);

alter table public.support_enquiries enable row level security;
revoke all on public.support_enquiries from anon, authenticated;
grant select, insert, update on public.support_enquiries to authenticated;

drop policy if exists "Users can submit support enquiries" on public.support_enquiries;
create policy "Users can submit support enquiries"
  on public.support_enquiries for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.current_user_role()) in ('student', 'tutor', 'admin')
  );

  drop policy if exists "Users can read their own support enquiries" on public.support_enquiries;
create policy "Users can read their own support enquiries"
  on public.support_enquiries for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.current_user_role()) = 'admin'
  );

  drop policy if exists "Admins can resolve support enquiries" on public.support_enquiries;
create policy "Admins can resolve support enquiries"
  on public.support_enquiries for update to authenticated
  using ((select public.current_user_role()) = 'admin')
  with check ((select public.current_user_role()) = 'admin');
