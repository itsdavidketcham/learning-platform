alter table public.profiles
  add column if not exists avatar_id text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_avatar_id_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_avatar_id_check
      check (avatar_id is null or avatar_id in (
        'ama', 'neo', 'lindi', 'zola', 'jay', 'sam', 'tumi', 'kai'
      ));
  end if;
end
$$;

grant update (display_name, avatar_id) on public.profiles to authenticated;

create table if not exists public.tutor_subject_permissions (
  tutor_id uuid not null references auth.users (id) on delete cascade,
  subject_slug text not null check (subject_slug in ('mathematics', 'life-sciences')),
  can_manage_content boolean not null default false,
  can_create_quizzes boolean not null default false,
  can_view_performance boolean not null default false,
  assigned_by uuid not null references auth.users (id) on delete restrict,
  updated_at timestamptz not null default now(),
  primary key (tutor_id, subject_slug)
);

alter table public.tutor_subject_permissions enable row level security;
revoke all on public.tutor_subject_permissions from anon, authenticated;
grant select, insert, update, delete on public.tutor_subject_permissions to authenticated;

drop policy if exists "Tutors can read their subject permissions" on public.tutor_subject_permissions;
create policy "Tutors can read their subject permissions"
  on public.tutor_subject_permissions for select to authenticated
  using (tutor_id = (select auth.uid()) and (select public.current_user_role()) = 'tutor');

drop policy if exists "Admins can manage tutor subject permissions" on public.tutor_subject_permissions;
create policy "Admins can manage tutor subject permissions"
  on public.tutor_subject_permissions for all to authenticated
  using ((select public.current_user_role()) = 'admin')
  with check (
    (select public.current_user_role()) = 'admin'
    and (select role from public.profiles where id = tutor_id) = 'tutor'
  );

drop policy if exists "Assigned tutors can add past papers" on public.past_papers;
create policy "Assigned tutors can add past papers"
  on public.past_papers for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (select public.current_user_role()) = 'tutor'
    and exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = past_papers.subject_slug
        and permission.can_manage_content
    )
  );

drop policy if exists "Assigned tutors can update their past papers" on public.past_papers;
create policy "Assigned tutors can update their past papers"
  on public.past_papers for update to authenticated
  using (
    uploaded_by = (select auth.uid())
    and (select public.current_user_role()) = 'tutor'
    and exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = past_papers.subject_slug
        and permission.can_manage_content
    )
  )
  with check (
    uploaded_by = (select auth.uid())
    and (select public.current_user_role()) = 'tutor'
    and exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = past_papers.subject_slug
        and permission.can_manage_content
    )
  );

drop policy if exists "Assigned tutors can remove their past papers" on public.past_papers;
create policy "Assigned tutors can remove their past papers"
  on public.past_papers for delete to authenticated
  using (
    uploaded_by = (select auth.uid())
    and (select public.current_user_role()) = 'tutor'
    and exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = past_papers.subject_slug
        and permission.can_manage_content
    )
  );

drop policy if exists "Assigned tutors can upload subject papers" on storage.objects;
create policy "Assigned tutors can upload subject papers"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'past-papers'
    and (select public.current_user_role()) = 'tutor'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = (storage.foldername(name))[2]
        and permission.can_manage_content
    )
  );

drop policy if exists "Assigned tutors can remove subject papers" on storage.objects;
create policy "Assigned tutors can remove subject papers"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'past-papers'
    and (select public.current_user_role()) = 'tutor'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.tutor_subject_permissions permission
      where permission.tutor_id = (select auth.uid())
        and permission.subject_slug = (storage.foldername(name))[2]
        and permission.can_manage_content
    )
  );

create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.current_user_role()) is distinct from 'admin' then
    raise exception 'Administrator permission is required.';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'Administrators cannot change their own role.';
  end if;
  if p_role is null or p_role not in ('student', 'tutor', 'admin') then
    raise exception 'The requested role is not supported.';
  end if;

  update public.profiles
  set role = p_role
  where id = p_user_id;

  if not found then
    raise exception 'The requested user profile does not exist.';
  end if;
  return true;
end;
$$;

revoke all on function public.admin_set_user_role(uuid, text) from public, anon;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;

create or replace function public.admin_list_users()
returns table (
  user_id uuid,
  email text,
  display_name text,
  role text,
  avatar_id text,
  registered_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select public.current_user_role()) is distinct from 'admin' then
    raise exception 'Administrator permission is required.';
  end if;

  return query
  select u.id, coalesce(u.email, '')::text, p.display_name, p.role, p.avatar_id, u.created_at
  from auth.users u
  join public.profiles p on p.id = u.id
  order by u.created_at desc;
end;
$$;

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
