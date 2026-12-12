-- Согласие родителя и недельный отчёт школе.
--
-- Ученики — несовершеннолетние, поэтому согласие на обработку их данных
-- даёт родитель. Два пути, оба без нагрузки на учителей:
--
-- - Ученик в «Моём пути» берёт ссылку /consent/<код> и пересылает родителю.
--   Родителю не нужен аккаунт: он открывает ссылку, пишет своё имя и
--   подтверждает (confirm_consent доступна и гостю).
-- - Если школа уже собрала бумажные согласия (так обычно и бывает), владелец
--   школы одной кнопкой отмечает класс: mark_class_consent.
--
-- Без согласия платформа не закрывается: пилот не должен ломаться из-за того,
-- что родитель не ответил. Ученик видит напоминание, школа видит число
-- согласий по каждому классу в сводке.
--
-- school_reports — журнал недельного письма владельцу школы (крон
-- weekly-digest), чтобы повторный запуск не отправил второе письмо.

-- 1. Таблицы ----------------------------------------------------------------

create table if not exists public.parent_consents (
  student_id uuid primary key references auth.users(id) on delete cascade,
  method text not null check (method in ('parent_link', 'school')),
  parent_name text check (parent_name is null or char_length(parent_name) between 2 and 80),
  school_id uuid references public.schools(id) on delete set null,
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz not null default now()
);

create table if not exists public.consent_requests (
  code text primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists consent_requests_student on public.consent_requests (student_id);

create table if not exists public.school_reports (
  school_id uuid not null references public.schools(id) on delete cascade,
  week_start date not null,
  sent_at timestamptz not null default now(),
  primary key (school_id, week_start)
);

alter table public.parent_consents enable row level security;
alter table public.consent_requests enable row level security;
alter table public.school_reports enable row level security;
revoke all on public.parent_consents from anon, authenticated;
revoke all on public.consent_requests from anon, authenticated;
revoke all on public.school_reports from anon, authenticated;

-- 2. Ученик ------------------------------------------------------------------

-- Статус своего согласия: null — ещё нет.
create or replace function public.my_consent()
returns table (method text, parent_name text, confirmed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.method, c.parent_name, c.confirmed_at
    from public.parent_consents c
   where c.student_id = auth.uid();
$$;

revoke all on function public.my_consent() from public, anon;
grant execute on function public.my_consent() to authenticated;

-- Ссылка для родителя: одна живая на ученика, неделя срока. Повторный вызов
-- в пределах суток отдаёт ту же ссылку, чтобы ученик не плодил коды.
create or replace function public.create_consent_request()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing text;
  new_code text;
  tries int := 0;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'student') then
    raise exception 'students_only';
  end if;
  if exists (select 1 from public.parent_consents c where c.student_id = auth.uid()) then
    raise exception 'already_confirmed';
  end if;

  select r.code into existing from public.consent_requests r
   where r.student_id = auth.uid() and r.expires_at > now() and r.created_at > now() - interval '1 day'
   order by r.created_at desc limit 1;
  if existing is not null then
    return existing;
  end if;

  delete from public.consent_requests r where r.student_id = auth.uid();
  loop
    new_code := public.new_school_code();
    exit when not exists (select 1 from public.consent_requests r where r.code = new_code);
    tries := tries + 1;
    if tries > 5 then
      raise exception 'code_collision';
    end if;
  end loop;

  insert into public.consent_requests (code, student_id, expires_at)
  values (new_code, auth.uid(), now() + interval '7 days');
  return new_code;
end;
$$;

revoke all on function public.create_consent_request() from public, anon;
grant execute on function public.create_consent_request() to authenticated;

-- 3. Родитель (можно без аккаунта) -----------------------------------------

-- Что видит родитель по ссылке: только имя ребёнка (без фамилии), класс и школу.
create or replace function public.consent_preview(p_code text)
returns table (child_name text, grade smallint, school_name text, confirmed boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select split_part(btrim(p.name), ' ', 1),
         coalesce(m.grade, p.grade),
         s.name,
         exists (select 1 from public.parent_consents c where c.student_id = r.student_id)
    from public.consent_requests r
    join public.profiles p on p.id = r.student_id
    left join public.school_members m on m.user_id = r.student_id and m.role = 'student'
    left join public.schools s on s.id = m.school_id
   where r.code = upper(btrim(p_code)) and r.expires_at > now();
$$;

revoke all on function public.consent_preview(text) from public;
grant execute on function public.consent_preview(text) to anon, authenticated;

create or replace function public.confirm_consent(p_code text, p_parent_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req record;
  clean_name text := btrim(regexp_replace(coalesce(p_parent_name, ''), '\s+', ' ', 'g'));
begin
  select * into req from public.consent_requests r
   where r.code = upper(btrim(p_code)) and r.expires_at > now();
  if req is null then
    raise exception 'consent_link_invalid';
  end if;
  if char_length(clean_name) < 2 or char_length(clean_name) > 80 then
    raise exception 'bad_parent_name';
  end if;
  -- Ученик не подтверждает сам за себя, если открыл ссылку в своём аккаунте.
  if auth.uid() is not null and auth.uid() = req.student_id then
    raise exception 'parent_only';
  end if;

  insert into public.parent_consents (student_id, method, parent_name, confirmed_by)
  values (req.student_id, 'parent_link', clean_name, auth.uid())
  on conflict (student_id) do nothing;

  delete from public.consent_requests r where r.student_id = req.student_id;
end;
$$;

revoke all on function public.confirm_consent(text, text) from public;
grant execute on function public.confirm_consent(text, text) to anon, authenticated;

-- 4. Школа -------------------------------------------------------------------

-- Владелец школы подтверждает, что бумажные согласия класса собраны.
-- Отмечает только учеников без согласия; возвращает, сколько отметил.
create or replace function public.mark_class_consent(p_grade smallint, p_letter text default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
  clean_letter text := nullif(upper(btrim(coalesce(p_letter, ''))), '');
  marked int;
begin
  select m.school_id into sid from public.school_members m
   where m.user_id = auth.uid() and m.role = 'owner' and m.status = 'active';
  if sid is null then
    raise exception 'school_owner_only';
  end if;
  if p_grade is null or p_grade < 1 or p_grade > 12 then
    raise exception 'bad_grade';
  end if;

  insert into public.parent_consents (student_id, method, school_id, confirmed_by)
  select m.user_id, 'school', sid, auth.uid()
    from public.school_members m
   where m.school_id = sid and m.role = 'student'
     and m.grade = p_grade
     and m.class_letter is not distinct from clean_letter
  on conflict (student_id) do nothing;
  get diagnostics marked = row_count;
  return marked;
end;
$$;

revoke all on function public.mark_class_consent(smallint, text) from public, anon;
grant execute on function public.mark_class_consent(smallint, text) to authenticated;

-- Сводка теперь считает и согласия. Тип результата меняется, поэтому drop.
drop function if exists public.school_summary();
create function public.school_summary()
returns table (
  grade smallint,
  class_letter text,
  students int,
  with_saves int,
  applied int,
  joined_week int,
  consented int
)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (select public.my_staff_school_id() as sid),
  per_student as (
    select m.user_id, m.grade, m.class_letter, m.joined_at,
           exists (select 1 from public.event_saves s where s.user_id = m.user_id) as has_saves,
           exists (select 1 from public.event_saves s where s.user_id = m.user_id and s.status in ('applied', 'participated')) as has_applied,
           exists (select 1 from public.parent_consents c where c.student_id = m.user_id) as has_consent
      from mine
      join public.school_members m on m.school_id = mine.sid and m.role = 'student'
  )
  select ps.grade, ps.class_letter, count(*)::int,
         count(*) filter (where ps.has_saves)::int,
         count(*) filter (where ps.has_applied)::int,
         count(*) filter (where ps.joined_at > now() - interval '7 days')::int,
         count(*) filter (where ps.has_consent)::int
    from per_student ps
   group by ps.grade, ps.class_letter
   order by ps.grade, ps.class_letter nulls first;
$$;

revoke all on function public.school_summary() from public, anon;
grant execute on function public.school_summary() to authenticated;

-- 5. Недельный отчёт владельцу (вызывает только сервер) ----------------------

-- По одной строке на школу: владелец и итоговые числа. Имён учеников нет.
create or replace function public.school_weekly_stats()
returns table (
  school_id uuid,
  school_name text,
  owner_id uuid,
  students int,
  joined_week int,
  with_saves int,
  applied int,
  consented int,
  recommendations_week int
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, o.user_id,
         count(m.user_id)::int,
         count(m.user_id) filter (where m.joined_at > now() - interval '7 days')::int,
         count(m.user_id) filter (where exists (select 1 from public.event_saves e where e.user_id = m.user_id))::int,
         count(m.user_id) filter (where exists (select 1 from public.event_saves e where e.user_id = m.user_id and e.status in ('applied', 'participated')))::int,
         count(m.user_id) filter (where exists (select 1 from public.parent_consents c where c.student_id = m.user_id))::int,
         (select count(*)::int from public.school_recommendations r where r.school_id = s.id and r.created_at > now() - interval '7 days')
    from public.schools s
    join public.school_members o on o.school_id = s.id and o.role = 'owner' and o.status = 'active'
    left join public.school_members m on m.school_id = s.id and m.role = 'student'
   group by s.id, s.name, o.user_id;
$$;

revoke all on function public.school_weekly_stats() from public, anon, authenticated;
grant execute on function public.school_weekly_stats() to service_role;
