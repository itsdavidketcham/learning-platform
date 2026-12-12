create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_slug text not null check (subject_slug in ('mathematics', 'life-sciences')),
  topic text check (topic is null or char_length(btrim(topic)) between 1 and 120),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds between 1 and 43200),
  status text not null default 'completed' check (status in ('completed', 'cancelled')),
  created_at timestamptz not null default now(),
  check (ended_at > started_at),
  check (duration_seconds <= extract(epoch from (ended_at - started_at)))
);

create index if not exists study_sessions_user_ended_idx
  on public.study_sessions (user_id, ended_at desc);
create index if not exists study_sessions_user_subject_ended_idx
  on public.study_sessions (user_id, subject_slug, ended_at desc);

create table if not exists public.study_goals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  daily_goal_minutes integer not null default 60 check (daily_goal_minutes between 10 and 600),
  weekly_goal_minutes integer not null default 300 check (weekly_goal_minutes between 30 and 3600),
  updated_at timestamptz not null default now()
);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  studied text not null default '' check (char_length(studied) <= 5000),
  learned text not null default '' check (char_length(learned) <= 5000),
  struggled text not null default '' check (char_length(struggled) <= 5000),
  revise text not null default '' check (char_length(revise) <= 5000),
  tomorrow_goal text not null default '' check (char_length(tomorrow_goal) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

create table if not exists public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  assessment_slug text not null check (char_length(btrim(assessment_slug)) between 1 and 120),
  subject_slug text not null check (subject_slug in ('mathematics', 'life-sciences')),
  score integer not null check (score >= 0),
  question_count integer not null check (question_count > 0 and score <= question_count),
  completed_at timestamptz not null default now()
);

create index if not exists journal_entries_user_date_idx
  on public.journal_entries (user_id, entry_date desc);
create index if not exists assessment_attempts_user_completed_idx
  on public.assessment_attempts (user_id, completed_at desc);

alter table public.study_sessions enable row level security;
alter table public.study_goals enable row level security;
alter table public.journal_entries enable row level security;
alter table public.assessment_attempts enable row level security;

revoke all on public.study_sessions, public.study_goals, public.journal_entries, public.assessment_attempts from anon, authenticated;
grant select, insert on public.study_sessions to authenticated;
grant select, insert, update on public.study_goals to authenticated;
grant select, insert, update, delete on public.journal_entries to authenticated;
grant select, insert on public.assessment_attempts to authenticated;

create policy "Learners can read their own study sessions"
  on public.study_sessions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Learners can add their own study sessions"
  on public.study_sessions for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Learners can read their own study goals"
  on public.study_goals for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Learners can create their own study goals"
  on public.study_goals for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Learners can update their own study goals"
  on public.study_goals for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Learners can read their own journal entries"
  on public.journal_entries for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Learners can create their own journal entries"
  on public.journal_entries for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Learners can update their own journal entries"
  on public.journal_entries for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Learners can delete their own journal entries"
  on public.journal_entries for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Learners can read their own assessment attempts"
  on public.assessment_attempts for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Learners can save their own assessment attempts"
  on public.assessment_attempts for insert to authenticated
  with check (user_id = (select auth.uid()));

create or replace function public.save_my_journal_entry(
  p_entry_date date,
  p_studied text,
  p_learned text,
  p_struggled text,
  p_revise text,
  p_tomorrow_goal text,
  p_updated_at timestamptz,
  p_expected_updated_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_saved boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required to save a journal entry.';
  end if;

  insert into public.journal_entries (
    user_id, entry_date, studied, learned, struggled, revise, tomorrow_goal, updated_at
  )
  values (
    (select auth.uid()), p_entry_date, p_studied, p_learned, p_struggled, p_revise, p_tomorrow_goal, p_updated_at
  )
  on conflict (user_id, entry_date) do update
  set
    studied = excluded.studied,
    learned = excluded.learned,
    struggled = excluded.struggled,
    revise = excluded.revise,
    tomorrow_goal = excluded.tomorrow_goal,
    updated_at = excluded.updated_at
  where public.journal_entries.updated_at is not distinct from p_expected_updated_at
    or (
      public.journal_entries.updated_at = excluded.updated_at
      and public.journal_entries.studied is not distinct from excluded.studied
      and public.journal_entries.learned is not distinct from excluded.learned
      and public.journal_entries.struggled is not distinct from excluded.struggled
      and public.journal_entries.revise is not distinct from excluded.revise
      and public.journal_entries.tomorrow_goal is not distinct from excluded.tomorrow_goal
    )
  returning true into v_saved;

  if not coalesce(v_saved, false) then
    raise exception 'The journal entry changed on another device. Review both versions before saving.'
      using errcode = '40001';
  end if;

  return true;
end;
$$;

revoke all on function public.save_my_journal_entry(date, text, text, text, text, text, timestamptz, timestamptz)
  from public, anon;
grant execute on function public.save_my_journal_entry(date, text, text, text, text, text, timestamptz, timestamptz)
  to authenticated;

create or replace function public.get_my_study_metrics(
  p_today_start timestamptz,
  p_week_start timestamptz
)
returns table (
  total_seconds bigint,
  today_seconds bigint,
  week_seconds bigint,
  last_session_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce(sum(duration_seconds), 0)::bigint,
    coalesce(sum(duration_seconds) filter (where ended_at >= p_today_start), 0)::bigint,
    coalesce(sum(duration_seconds) filter (where ended_at >= p_week_start), 0)::bigint,
    max(ended_at)
  from public.study_sessions
  where user_id = (select auth.uid())
    and status = 'completed'
$$;

revoke all on function public.get_my_study_metrics(timestamptz, timestamptz) from public, anon;
grant execute on function public.get_my_study_metrics(timestamptz, timestamptz) to authenticated;

create or replace function public.get_my_study_activity(
  p_from timestamptz,
  p_timezone text
)
returns table (
  activity_date date,
  subject_slug text,
  duration_seconds bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (ended_at at time zone p_timezone)::date,
    study_sessions.subject_slug,
    sum(study_sessions.duration_seconds)::bigint
  from public.study_sessions
  where study_sessions.user_id = (select auth.uid())
    and study_sessions.status = 'completed'
    and study_sessions.ended_at >= p_from
  group by (ended_at at time zone p_timezone)::date, study_sessions.subject_slug
  order by (ended_at at time zone p_timezone)::date desc, study_sessions.subject_slug
$$;

revoke all on function public.get_my_study_activity(timestamptz, text) from public, anon;
grant execute on function public.get_my_study_activity(timestamptz, text) to authenticated;

create or replace function public.get_my_study_streak(p_timezone text)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  with study_days as (
    select distinct (ended_at at time zone p_timezone)::date as activity_date
    from public.study_sessions
    where user_id = (select auth.uid())
      and status = 'completed'
      and (ended_at at time zone p_timezone)::date <= (now() at time zone p_timezone)::date
  ),
  latest as (
    select max(activity_date) as activity_date from study_days
  ),
  recent_streak as (
    select count(*)::integer as day_count
    from (
      select
        study_days.activity_date,
        row_number() over (order by study_days.activity_date desc) as position
      from study_days
      cross join latest
      where study_days.activity_date <= latest.activity_date
    ) ranked
    cross join latest
    where latest.activity_date - ranked.activity_date = ranked.position - 1
  )
  select case
    when latest.activity_date >= (now() at time zone p_timezone)::date - 1
      then recent_streak.day_count
    else 0
  end
  from latest
  cross join recent_streak
$$;

revoke all on function public.get_my_study_streak(text) from public, anon;
grant execute on function public.get_my_study_streak(text) to authenticated;
