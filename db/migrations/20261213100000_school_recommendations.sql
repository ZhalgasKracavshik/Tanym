-- Польза школы без нагрузки: «Рекомендовать классу» и сводка для завуча.
--
-- - Учитель или владелец школы одним нажатием рекомендует событие из афиши
--   всей школе, параллели или классу (school_recommendations). Ученик видит
--   рекомендацию наверху «Моего пути» с именем учителя.
-- - Сводка (school_summary) — только числа по классам: сколько учеников,
--   сколько сохранили события, сколько подали заявку. Имён учеников и их
--   событий здесь нет: школе для пилота достаточно чисел.
-- - school_preview теперь отдаёт и school_id: страница /s/<код> сравнивает
--   школу по id, а не по названию (у двух школ оно может совпасть).
--
-- Таблица клиенту закрыта целиком, всё через функции ниже.

-- 1. school_preview с id --------------------------------------------------

drop function if exists public.school_preview(text);
create function public.school_preview(p_code text)
returns table (school_id uuid, school_name text, city text, kind text, students int)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, s.city, i.kind,
         (select count(*)::int from public.school_members m where m.school_id = s.id and m.role = 'student')
    from public.school_invites i
    join public.schools s on s.id = i.school_id
   where i.code = upper(btrim(p_code)) and i.revoked_at is null;
$$;

revoke all on function public.school_preview(text) from public;
grant execute on function public.school_preview(text) to anon, authenticated;

-- 2. Рекомендации ----------------------------------------------------------

create table if not exists public.school_recommendations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  event_id uuid not null references public.published_events(id) on delete cascade,
  -- null — вся школа; grade без литеры — вся параллель.
  grade smallint check (grade is null or grade between 1 and 12),
  class_letter text check (class_letter is null or class_letter ~ '^[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]{1,2}$'),
  note text check (note is null or char_length(note) <= 200),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (class_letter is null or grade is not null)
);

create unique index if not exists school_recommendations_target
  on public.school_recommendations (school_id, event_id, (coalesce(grade, 0)), (coalesce(class_letter, '')));

alter table public.school_recommendations enable row level security;
revoke all on public.school_recommendations from anon, authenticated;

-- Школа, где текущий пользователь — активный учитель или владелец.
create or replace function public.my_staff_school_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.school_id from public.school_members m
   where m.user_id = auth.uid() and m.status = 'active' and m.role in ('teacher', 'owner');
$$;

revoke all on function public.my_staff_school_id() from public, anon;
grant execute on function public.my_staff_school_id() to authenticated;

create or replace function public.recommend_event(
  p_event uuid,
  p_grade smallint default null,
  p_letter text default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := public.my_staff_school_id();
  clean_letter text := nullif(upper(btrim(coalesce(p_letter, ''))), '');
  clean_note text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')), '');
  new_id uuid;
begin
  if sid is null then
    raise exception 'school_staff_only';
  end if;
  if not exists (select 1 from public.published_events e where e.id = p_event and e.status = 'approved') then
    raise exception 'event_not_found';
  end if;
  if p_grade is not null and (p_grade < 1 or p_grade > 12) then
    raise exception 'bad_grade';
  end if;
  if clean_letter is not null and (p_grade is null or clean_letter !~ '^[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]{1,2}$') then
    raise exception 'bad_letter';
  end if;
  if char_length(clean_note) > 200 then
    raise exception 'note_too_long';
  end if;
  if (select count(*) from public.school_recommendations r
       where r.created_by = auth.uid() and r.created_at > now() - interval '1 day') >= 50 then
    raise exception 'rate_limited';
  end if;

  insert into public.school_recommendations (school_id, event_id, grade, class_letter, note, created_by)
  values (sid, p_event, p_grade, clean_letter, clean_note, auth.uid())
  on conflict (school_id, event_id, (coalesce(grade, 0)), (coalesce(class_letter, '')))
  do update set note = excluded.note, created_by = excluded.created_by, created_at = now()
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.recommend_event(uuid, smallint, text, text) from public, anon;
grant execute on function public.recommend_event(uuid, smallint, text, text) to authenticated;

create or replace function public.remove_recommendation(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := public.my_staff_school_id();
begin
  if sid is null then
    raise exception 'school_staff_only';
  end if;
  delete from public.school_recommendations where id = p_id and school_id = sid;
end;
$$;

revoke all on function public.remove_recommendation(uuid) from public, anon;
grant execute on function public.remove_recommendation(uuid) to authenticated;

-- Ученику: рекомендации его школы для его класса, по событиям, где регистрация ещё идёт.
create or replace function public.my_recommendations()
returns table (id uuid, event_id uuid, note text, teacher_name text, grade smallint, class_letter text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.event_id, r.note, p.name, r.grade, r.class_letter, r.created_at
    from public.school_members m
    join public.school_recommendations r on r.school_id = m.school_id
    join public.published_events e on e.id = r.event_id and e.status = 'approved'
    left join public.profiles p on p.id = r.created_by
   where m.user_id = auth.uid() and m.role = 'student'
     and (r.grade is null or r.grade = m.grade)
     and (r.class_letter is null or r.class_letter = m.class_letter)
     and e.registration_deadline >= (now() at time zone 'Asia/Almaty')::date
   order by r.created_at desc
   limit 20;
$$;

revoke all on function public.my_recommendations() from public, anon;
grant execute on function public.my_recommendations() to authenticated;

-- Учителю: рекомендации школы и отклик — числа, без имён.
create or replace function public.school_recommendations_list()
returns table (
  id uuid,
  event_id uuid,
  title text,
  registration_deadline date,
  grade smallint,
  class_letter text,
  note text,
  teacher_name text,
  created_at timestamptz,
  targeted int,
  saved int,
  applied int
)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (select public.my_staff_school_id() as sid)
  select r.id, r.event_id, e.title, e.registration_deadline, r.grade, r.class_letter, r.note, p.name, r.created_at,
         count(m.user_id)::int,
         count(s.user_id)::int,
         count(s.user_id) filter (where s.status in ('applied', 'participated'))::int
    from mine
    join public.school_recommendations r on r.school_id = mine.sid
    join public.published_events e on e.id = r.event_id
    left join public.profiles p on p.id = r.created_by
    left join public.school_members m
      on m.school_id = r.school_id and m.role = 'student'
     and (r.grade is null or r.grade = m.grade)
     and (r.class_letter is null or r.class_letter = m.class_letter)
    left join public.event_saves s on s.user_id = m.user_id and s.event_id = r.event_id
   group by r.id, e.id, p.name
   order by r.created_at desc
   limit 50;
$$;

revoke all on function public.school_recommendations_list() from public, anon;
grant execute on function public.school_recommendations_list() to authenticated;

-- 3. Сводка для завуча: по классам, только числа --------------------------

create or replace function public.school_summary()
returns table (grade smallint, class_letter text, students int, with_saves int, applied int, joined_week int)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (select public.my_staff_school_id() as sid),
  per_student as (
    select m.user_id, m.grade, m.class_letter, m.joined_at,
           exists (select 1 from public.event_saves s where s.user_id = m.user_id) as has_saves,
           exists (select 1 from public.event_saves s where s.user_id = m.user_id and s.status in ('applied', 'participated')) as has_applied
      from mine
      join public.school_members m on m.school_id = mine.sid and m.role = 'student'
  )
  select ps.grade, ps.class_letter, count(*)::int,
         count(*) filter (where ps.has_saves)::int,
         count(*) filter (where ps.has_applied)::int,
         count(*) filter (where ps.joined_at > now() - interval '7 days')::int
    from per_student ps
   group by ps.grade, ps.class_letter
   order by ps.grade, ps.class_letter nulls first;
$$;

revoke all on function public.school_summary() from public, anon;
grant execute on function public.school_summary() to authenticated;
