-- Аудит безопасности (декабрь 2026): три точечные дыры на уровне строк.
-- Идемпотентна: можно применить повторно.
--
-- 1. student_progress читал ЛЮБОЙ вошедший ученик (политика называлась
--    «progress is publicly readable»: own OR is_school_member()). Это снимок
--    прогресса каждого ученика — баллы, серии, владение навыками — открытый
--    всем одноклассникам и вообще всем ученикам платформы (IDOR на чтение).
--    В коде эту таблицу читает только сам ученик (ProgressSync); учитель и
--    рейтинг давно смотрят verified_progress. Оставляем: сам ученик, его
--    учитель по классу и staff.
--
-- 2. portfolio_achievements: ученик при вставке мог заполнить reviewed_by и
--    reviewed_at — заявка выглядела «проверенной админом» ещё до проверки.
--
-- 3. mutual_friends(target): любой ученик по uuid узнавал общих друзей
--    человека, который скрыл себя из поиска. Теперь только если цель
--    находится в поиске или уже связана с вызывающим (друг/заявка).

begin;

-- 1 ------------------------------------------------------------------------
drop policy if exists "progress is publicly readable" on public.student_progress;
drop policy if exists "progress readable by owner, class teacher and staff" on public.student_progress;
create policy "progress readable by owner, class teacher and staff"
  on public.student_progress
  for select
  to authenticated
  using (
    student_id = (select auth.uid())
    or (select public.is_staff())
    or exists (
      select 1
        from public.profiles teacher
        join public.profiles student on student.id = student_progress.student_id
       where teacher.id = (select auth.uid())
         and teacher.role = 'teacher'
         and teacher.class_id is not null
         and student.class_id = teacher.class_id
    )
  );

-- Обновлять — только свою строку и не переносить её на чужой student_id.
drop policy if exists "students update their own progress" on public.student_progress;
create policy "students update their own progress"
  on public.student_progress
  for update
  to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

-- 2 ------------------------------------------------------------------------
drop policy if exists "students submit their own achievements" on public.portfolio_achievements;
create policy "students submit their own achievements"
  on public.portfolio_achievements
  for insert
  to public
  with check (
    auth.uid() = student_id
    and status = 'pending'
    and points = 0
    and reviewed_by is null
    and reviewed_at is null
    and exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'student')
  );

-- 3 ------------------------------------------------------------------------
create or replace function public.mutual_friends(target uuid)
returns table (id uuid, name text, avatar_color text, avatar_photo_path text)
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select case when requester_id = auth.uid() then addressee_id else requester_id end as fid
    from public.friendships where status = 'accepted' and auth.uid() in (requester_id, addressee_id)
  ), theirs as (
    select case when requester_id = target then addressee_id else requester_id end as fid
    from public.friendships where status = 'accepted' and target in (requester_id, addressee_id)
  )
  select p.id, p.name, p.avatar_color, p.avatar_photo_path
  from public.profiles p
  where public.is_student(auth.uid())
    and (
      exists (select 1 from public.profiles t where t.id = target and t.discoverable)
      or public.friend_relation(auth.uid(), target) <> 'none'
    )
    and p.id in (select fid from mine intersect select fid from theirs)
  order by p.name limit 10;
$$;

revoke all on function public.mutual_friends(uuid) from public, anon;
grant execute on function public.mutual_friends(uuid) to authenticated;

commit;
