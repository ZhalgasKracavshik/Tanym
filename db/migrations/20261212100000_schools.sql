-- Школы: необязательный слой поверх открытой платформы.
--
-- Платформа по-прежнему открыта любому школьнику: регистрация без школы,
-- афиша, архив и «Мой путь» работают как раньше. Школа подключается одной
-- ссылкой (или QR с ней), и от учителей и завуча не требуется ни списков,
-- ни ручного одобрения учеников:
-- - учитель (роль teacher, admin или moderator) создаёт школу и становится
--   её владельцем; ему сразу выдаются две ссылки — для учеников и для учителей;
-- - ученик открывает ссылку, входит и сам выбирает класс («9 Б») — так
--   списки классов собираются без учителя;
-- - учитель по своей ссылке попадает в «ожидает», владелец подтверждает одним
--   нажатием (или включает «доверять ссылке», и тогда подтверждать не нужно);
--   подтверждённый получает роль teacher;
-- - ученик в любой момент меняет класс или выходит из школы; его события,
--   друзья и всё остальное остаются при нём.
--
-- Один человек — одна школа (primary key по user_id). Старые classes/class_id
-- не трогаем: они выключены миграцией roles_like_ulagat.
--
-- Все изменения — только через функции ниже. Клиенту таблицы открыты лишь на
-- чтение и только в пределах своей школы.

-- 1. Таблицы ---------------------------------------------------------------

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 3 and 160),
  city text check (city is null or char_length(city) <= 80),
  created_by uuid references auth.users(id) on delete set null,
  trust_teacher_link boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.school_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  role text not null check (role in ('student', 'teacher', 'owner')),
  status text not null default 'active' check (status in ('active', 'pending')),
  grade smallint check (grade is null or grade between 1 and 12),
  class_letter text check (class_letter is null or class_letter ~ '^[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]{1,2}$'),
  joined_at timestamptz not null default now(),
  -- Владелец всегда активен; ученик в школе всегда с параллелью.
  check (role <> 'owner' or status = 'active'),
  check (role <> 'student' or grade is not null)
);

create index if not exists school_members_school_idx on public.school_members (school_id, role, grade, class_letter);

create table if not exists public.school_invites (
  code text primary key,
  school_id uuid not null references public.schools(id) on delete cascade,
  kind text not null check (kind in ('student', 'teacher')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

-- Одна действующая ссылка каждого вида на школу.
create unique index if not exists school_invites_one_active
  on public.school_invites (school_id, kind) where revoked_at is null;

alter table public.schools enable row level security;
alter table public.school_members enable row level security;
alter table public.school_invites enable row level security;

revoke all on public.schools, public.school_members, public.school_invites from anon, authenticated;
grant select on public.schools, public.school_members to authenticated;
-- school_invites клиенту закрыта: коды выдаёт my_school().

-- 2. Помощники -------------------------------------------------------------

create or replace function public.my_school_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.school_id from public.school_members m
   where m.user_id = auth.uid() and m.status = 'active';
$$;

-- Учитель или владелец своей школы (активный).
create or replace function public.is_school_staff(p_school uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.school_members m
     where m.user_id = auth.uid() and m.school_id = p_school
       and m.status = 'active' and m.role in ('teacher', 'owner')
  );
$$;

revoke all on function public.my_school_id() from public, anon;
revoke all on function public.is_school_staff(uuid) from public, anon;
grant execute on function public.my_school_id() to authenticated;
grant execute on function public.is_school_staff(uuid) to authenticated;

-- Код ссылки: 8 знаков без похожих символов (0/O, 1/I/L), из криптостойкого генератора.
create or replace function public.new_school_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  -- Байты uuid v4 из криптостойкого генератора; 6-й и 8-й несут версию, их пропускаем.
  raw bytea := uuid_send(gen_random_uuid());
  picks constant int[] := array[0, 1, 2, 3, 4, 5, 10, 11];
  result text := '';
  i int;
begin
  for i in 0..7 loop
    result := result || substr(alphabet, (get_byte(raw, picks[i + 1]) % length(alphabet)) + 1, 1);
  end loop;
  return result;
end;
$$;

revoke all on function public.new_school_code() from public, anon, authenticated;

-- 3. Политики чтения -------------------------------------------------------

drop policy if exists "members read their school" on public.schools;
create policy "members read their school"
  on public.schools for select to authenticated
  using (
    id = (select public.my_school_id())
    or exists (select 1 from public.school_members m where m.user_id = (select auth.uid()) and m.school_id = schools.id)
    or (select public.is_staff())
  );

drop policy if exists "members read own row, school staff read the school" on public.school_members;
create policy "members read own row, school staff read the school"
  on public.school_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_school_staff(school_members.school_id))
    or (select public.is_staff())
  );

-- 4. Функции ---------------------------------------------------------------

-- Что за школа за ссылкой. Доступно гостю: страница /s/<код> показывает
-- название до входа. Ничего, кроме названия, города и вида ссылки.
create or replace function public.school_preview(p_code text)
returns table (school_name text, city text, kind text, students int)
language sql
stable
security definer
set search_path = ''
as $$
  select s.name, s.city, i.kind,
         (select count(*)::int from public.school_members m where m.school_id = s.id and m.role = 'student')
    from public.school_invites i
    join public.schools s on s.id = i.school_id
   where i.code = upper(btrim(p_code)) and i.revoked_at is null;
$$;

revoke all on function public.school_preview(text) from public;
grant execute on function public.school_preview(text) to anon, authenticated;

-- Создать школу. Может учитель, модератор или админ, если он ещё не в школе.
create or replace function public.create_school(p_name text, p_city text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_role text;
  new_id uuid;
  clean_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  clean_city text := nullif(btrim(regexp_replace(coalesce(p_city, ''), '\s+', ' ', 'g')), '');
begin
  select p.role into my_role from public.profiles p where p.id = auth.uid();
  if my_role is null or my_role not in ('teacher', 'moderator', 'admin') then
    raise exception 'teachers_only';
  end if;
  if exists (select 1 from public.school_members m where m.user_id = auth.uid()) then
    raise exception 'already_in_school';
  end if;
  if char_length(clean_name) < 3 or char_length(clean_name) > 160 then
    raise exception 'bad_name';
  end if;
  if (select count(*) from public.schools s where s.created_by = auth.uid() and s.created_at > now() - interval '1 day') >= 3 then
    raise exception 'rate_limited';
  end if;

  insert into public.schools (name, city, created_by)
  values (clean_name, left(clean_city, 80), auth.uid())
  returning id into new_id;

  insert into public.school_members (user_id, school_id, role, status)
  values (auth.uid(), new_id, 'owner', 'active');

  insert into public.school_invites (code, school_id, kind) values (public.new_school_code(), new_id, 'student');
  insert into public.school_invites (code, school_id, kind) values (public.new_school_code(), new_id, 'teacher');

  return new_id;
end;
$$;

revoke all on function public.create_school(text, text) from public, anon;
grant execute on function public.create_school(text, text) to authenticated;

-- Присоединиться по ссылке.
-- Ученическая ссылка: только для учеников, класс выбирает сам (p_grade обязателен).
-- Учительская: ученик или учитель; ждёт подтверждения владельца, если школа
-- не доверяет ссылке. Переход из другой школы — смена школы.
-- Возвращает статус: 'active' или 'pending'.
create or replace function public.join_school(p_code text, p_grade smallint default null, p_letter text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite record;
  trust boolean;
  my_role text;
  current_row record;
  clean_letter text := nullif(upper(btrim(coalesce(p_letter, ''))), '');
  new_status text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select i.school_id, i.kind into invite from public.school_invites i
   where i.code = upper(btrim(p_code)) and i.revoked_at is null;
  if not found then
    raise exception 'invite_invalid';
  end if;

  select p.role into my_role from public.profiles p where p.id = auth.uid();
  select * into current_row from public.school_members m where m.user_id = auth.uid();

  -- Владелец не уходит в другую школу молча: сначала передать или удалить свою.
  if current_row.role = 'owner' and current_row.school_id <> invite.school_id then
    raise exception 'owner_cannot_switch';
  end if;

  if invite.kind = 'student' then
    if my_role is distinct from 'student' then
      raise exception 'students_only';
    end if;
    if p_grade is null or p_grade < 1 or p_grade > 12 then
      raise exception 'bad_grade';
    end if;
    if clean_letter is not null and clean_letter !~ '^[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]{1,2}$' then
      raise exception 'bad_letter';
    end if;

    insert into public.school_members (user_id, school_id, role, status, grade, class_letter)
    values (auth.uid(), invite.school_id, 'student', 'active', p_grade, clean_letter)
    on conflict (user_id) do update
      set school_id = excluded.school_id, role = 'student', status = 'active',
          grade = excluded.grade, class_letter = excluded.class_letter,
          joined_at = case when public.school_members.school_id = excluded.school_id
                           then public.school_members.joined_at else now() end;

    -- Класс в профиле — по нему подбирается афиша и дайджест.
    update public.profiles set grade = p_grade where id = auth.uid();
    return 'active';
  end if;

  -- Учительская ссылка.
  if my_role is null or my_role not in ('student', 'teacher', 'moderator', 'admin') then
    raise exception 'teachers_only';
  end if;
  if current_row.school_id = invite.school_id and current_row.role in ('teacher', 'owner') then
    return current_row.status;
  end if;
  -- Ученик, случайно открывший учительскую ссылку, не должен вылететь из
  -- своего класса: сначала выйти из школы явно.
  if current_row.role = 'student' then
    raise exception 'leave_first';
  end if;

  select s.trust_teacher_link into trust from public.schools s where s.id = invite.school_id;
  new_status := case when trust then 'active' else 'pending' end;

  insert into public.school_members (user_id, school_id, role, status)
  values (auth.uid(), invite.school_id, 'teacher', new_status)
  on conflict (user_id) do update
    set school_id = excluded.school_id, role = 'teacher', status = excluded.status,
        grade = null, class_letter = null, joined_at = now();

  if new_status = 'active' and my_role = 'student' then
    update public.profiles set role = 'teacher', class_id = null where id = auth.uid();
  end if;
  return new_status;
end;
$$;

revoke all on function public.join_school(text, smallint, text) from public, anon;
grant execute on function public.join_school(text, smallint, text) to authenticated;

-- Сменить свой класс внутри школы.
create or replace function public.set_my_class(p_grade smallint, p_letter text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_letter text := nullif(upper(btrim(coalesce(p_letter, ''))), '');
begin
  if p_grade is null or p_grade < 1 or p_grade > 12 then
    raise exception 'bad_grade';
  end if;
  if clean_letter is not null and clean_letter !~ '^[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]{1,2}$' then
    raise exception 'bad_letter';
  end if;
  update public.school_members
     set grade = p_grade, class_letter = clean_letter
   where user_id = auth.uid() and role = 'student';
  if not found then
    raise exception 'not_in_school';
  end if;
  update public.profiles set grade = p_grade where id = auth.uid();
end;
$$;

revoke all on function public.set_my_class(smallint, text) from public, anon;
grant execute on function public.set_my_class(smallint, text) to authenticated;

-- Выйти из школы. Владелец выйти не может, пока в школе есть другие учителя
-- или ученики: иначе школа останется без хозяина.
create or replace function public.leave_school()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_row record;
begin
  select * into current_row from public.school_members m where m.user_id = auth.uid();
  if not found then
    return;
  end if;
  if current_row.role = 'owner' then
    if exists (select 1 from public.school_members m where m.school_id = current_row.school_id and m.user_id <> auth.uid()) then
      raise exception 'owner_has_members';
    end if;
    delete from public.schools where id = current_row.school_id;
    return;
  end if;
  delete from public.school_members where user_id = auth.uid();
end;
$$;

revoke all on function public.leave_school() from public, anon;
grant execute on function public.leave_school() to authenticated;

-- Моя школа одним запросом: школа, моя строка и (учителю и владельцу) ссылки.
create or replace function public.my_school()
returns table (
  school_id uuid,
  school_name text,
  city text,
  my_role text,
  my_status text,
  grade smallint,
  class_letter text,
  trust_teacher_link boolean,
  student_code text,
  teacher_code text,
  students int,
  teachers int,
  pending_teachers int
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, s.city, m.role, m.status, m.grade, m.class_letter, s.trust_teacher_link,
         case when m.status = 'active' and m.role in ('teacher', 'owner') then
           (select i.code from public.school_invites i where i.school_id = s.id and i.kind = 'student' and i.revoked_at is null)
         end,
         case when m.role = 'owner' then
           (select i.code from public.school_invites i where i.school_id = s.id and i.kind = 'teacher' and i.revoked_at is null)
         end,
         (select count(*)::int from public.school_members x where x.school_id = s.id and x.role = 'student'),
         (select count(*)::int from public.school_members x where x.school_id = s.id and x.role in ('teacher', 'owner') and x.status = 'active'),
         case when m.role = 'owner' then
           (select count(*)::int from public.school_members x where x.school_id = s.id and x.role = 'teacher' and x.status = 'pending')
         end
    from public.school_members m
    join public.schools s on s.id = m.school_id
   where m.user_id = auth.uid();
$$;

revoke all on function public.my_school() from public, anon;
grant execute on function public.my_school() to authenticated;

-- Учителя школы (для владельца): имя и статус. Имена учеников здесь не отдаём.
create or replace function public.school_teachers()
returns table (user_id uuid, name text, role text, status text, joined_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sid uuid;
begin
  select m.school_id into sid from public.school_members m
   where m.user_id = auth.uid() and m.role = 'owner';
  if sid is null then
    raise exception 'owner_only';
  end if;
  return query
    select m.user_id, p.name, m.role, m.status, m.joined_at
      from public.school_members m
      join public.profiles p on p.id = m.user_id
     where m.school_id = sid and m.role in ('teacher', 'owner')
     order by (m.status = 'pending') desc, m.joined_at;
end;
$$;

revoke all on function public.school_teachers() from public, anon;
grant execute on function public.school_teachers() to authenticated;

-- Владелец подтверждает учителя (approve = true) или убирает его (false).
create or replace function public.review_school_teacher(p_user uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
  their_role text;
begin
  select m.school_id into sid from public.school_members m
   where m.user_id = auth.uid() and m.role = 'owner';
  if sid is null then
    raise exception 'owner_only';
  end if;
  if p_user = auth.uid() then
    raise exception 'not_self';
  end if;
  if not exists (select 1 from public.school_members m where m.user_id = p_user and m.school_id = sid and m.role = 'teacher') then
    raise exception 'not_found';
  end if;

  if not p_approve then
    delete from public.school_members where user_id = p_user and school_id = sid;
    return;
  end if;

  update public.school_members set status = 'active' where user_id = p_user and school_id = sid;
  select p.role into their_role from public.profiles p where p.id = p_user;
  if their_role = 'student' then
    update public.profiles set role = 'teacher', class_id = null where id = p_user;
  end if;
end;
$$;

revoke all on function public.review_school_teacher(uuid, boolean) from public, anon;
grant execute on function public.review_school_teacher(uuid, boolean) to authenticated;

-- Владелец: перевыпустить ссылку (старая перестаёт работать) и «доверять ссылке».
create or replace function public.rotate_school_invite(p_kind text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
  new_code text := public.new_school_code();
begin
  if p_kind not in ('student', 'teacher') then
    raise exception 'bad_kind';
  end if;
  select m.school_id into sid from public.school_members m
   where m.user_id = auth.uid() and m.role = 'owner';
  if sid is null then
    raise exception 'owner_only';
  end if;
  update public.school_invites set revoked_at = now()
   where school_id = sid and kind = p_kind and revoked_at is null;
  insert into public.school_invites (code, school_id, kind) values (new_code, sid, p_kind);
  return new_code;
end;
$$;

revoke all on function public.rotate_school_invite(text) from public, anon;
grant execute on function public.rotate_school_invite(text) to authenticated;

create or replace function public.set_school_trust(p_trust boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
begin
  select m.school_id into sid from public.school_members m
   where m.user_id = auth.uid() and m.role = 'owner';
  if sid is null then
    raise exception 'owner_only';
  end if;
  update public.schools set trust_teacher_link = coalesce(p_trust, false) where id = sid;
end;
$$;

revoke all on function public.set_school_trust(boolean) from public, anon;
grant execute on function public.set_school_trust(boolean) to authenticated;
