-- Роли как в Ulagat, без школьных: ученик, родитель, учитель, модератор, админ.
--
-- Ulagat сделан под одну школу (там ещё «парламент» и завуч-модератор с
-- расписанием). Здесь платформа открыта всем школьникам Казахстана, поэтому
-- берём ту же модель без школьной части:
-- - student   — при регистрации;
-- - parent    — регистрируется по одноразовому коду от ребёнка (24 часа),
--               видит его сохранённые события и дедлайны, ничего не публикует;
-- - teacher   — назначает админ (заявки «Я учитель» больше нет);
-- - moderator — модерирует события, объявления и материалы архива, но не
--               управляет пользователями; как и админ, работает только с 2FA;
-- - admin     — всё, включая роли.
-- Роль center остаётся в CHECK только ради старой строки; назначить её нельзя.
--
-- Заодно:
-- - коды класса отключены (create_own_class / join_class_by_code), правило
--   чтения профилей больше не смотрит на класс — ученик, ставший учителем,
--   не видит бывших одноклассников;
-- - материалы архива от учителя уходят на модерацию (раньше публиковались
--   сразу всем ученикам).

-- 1. Роли ----------------------------------------------------------------

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
    check (role in ('student', 'parent', 'teacher', 'moderator', 'admin', 'center'));

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'moderator'));
$$;

revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

-- 2FA теперь обязательна всему персоналу: restrictive-политики из
-- pilot_admin_mfa вызывают эту функцию и сразу начинают касаться модератора.
create or replace function public.admin_without_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2'
     and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'moderator'));
$$;

-- Назначение ролей: только админ, только с 2FA; класс при смене роли сбрасывается.
create or replace function public.admin_set_role(target_id uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Только администратор может менять роли';
  end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception 'mfa_required';
  end if;
  if new_role not in ('student', 'teacher', 'moderator', 'admin') then
    raise exception 'Недопустимая роль: %', new_role;
  end if;
  if new_role <> 'admin' and exists (
    select 1 from public.profiles where id = target_id and role = 'admin'
  ) and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'Нельзя снять роль с последнего администратора';
  end if;

  update public.profiles
     set role = new_role,
         teacher_requested_at = null,
         class_id = null
   where id = target_id;
end;
$$;

revoke execute on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.admin_set_role(uuid, text) to authenticated;

-- Самоназначение учителя по школьному домену — снято: учителя назначает админ.
drop policy if exists "teachers sign up from school domains" on public.profiles;

-- Заявка «Я учитель» и коды класса — выключены.
revoke execute on function public.request_teacher_role() from public, anon, authenticated;
revoke execute on function public.create_own_class(text) from public, anon, authenticated;
revoke execute on function public.join_class_by_code(text) from public, anon, authenticated;
revoke execute on function public.rename_own_class(text) from public, anon, authenticated;

-- 2. Родители --------------------------------------------------------------

create table if not exists public.family_bonds (
  parent_id uuid not null references auth.users(id) on delete cascade,
  child_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (parent_id, child_id)
);

alter table public.family_bonds enable row level security;
revoke all on public.family_bonds from anon, authenticated;
grant select, delete on public.family_bonds to authenticated;

drop policy if exists "family members read their bonds" on public.family_bonds;
create policy "family members read their bonds"
  on public.family_bonds for select to authenticated
  using (parent_id = (select auth.uid()) or child_id = (select auth.uid()));

drop policy if exists "family members remove their bonds" on public.family_bonds;
create policy "family members remove their bonds"
  on public.family_bonds for delete to authenticated
  using (parent_id = (select auth.uid()) or child_id = (select auth.uid()));

-- Коды приглашения: только через функции ниже, клиенту таблица закрыта.
create table if not exists public.parent_invites (
  code text primary key,
  child_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

alter table public.parent_invites enable row level security;
revoke all on public.parent_invites from anon, authenticated;

-- Ученик создаёт код для родителя: 8 символов, 24 часа, прежние неиспользованные гаснут.
create or replace function public.create_parent_invite()
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_code text;
  new_expires timestamptz := now() + interval '24 hours';
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'student') then
    raise exception 'students_only';
  end if;
  delete from public.parent_invites i where i.child_id = auth.uid() and i.used_at is null;
  -- gen_random_uuid берёт байты из криптостойкого генератора.
  new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.parent_invites (code, child_id, expires_at) values (new_code, auth.uid(), new_expires);
  return query select new_code, new_expires;
end;
$$;

revoke all on function public.create_parent_invite() from public, anon;
grant execute on function public.create_parent_invite() to authenticated;

-- Связать вошедшего родителя с ребёнком по коду. Если профиля ещё нет
-- (регистрация родителя) — создать его с ролью parent. Возвращает имя ребёнка.
create or replace function public.redeem_parent_invite(p_code text, p_name text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite record;
  my_role text;
  child_name text;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select * into invite from public.parent_invites i
   where i.code = upper(btrim(p_code)) and i.used_at is null and i.expires_at > now()
   for update;
  if not found then
    raise exception 'invite_invalid';
  end if;
  if invite.child_id = auth.uid() then
    raise exception 'invite_own';
  end if;

  select p.role into my_role from public.profiles p where p.id = auth.uid();
  if my_role is null then
    insert into public.profiles (id, role, name)
    values (auth.uid(), 'parent', left(coalesce(nullif(btrim(p_name), ''), 'Родитель'), 80));
  elsif my_role <> 'parent' then
    raise exception 'parents_only';
  end if;

  insert into public.family_bonds (parent_id, child_id) values (auth.uid(), invite.child_id)
  on conflict do nothing;
  update public.parent_invites set used_at = now() where code = invite.code;

  select p.name into child_name from public.profiles p where p.id = invite.child_id;
  return child_name;
end;
$$;

revoke all on function public.redeem_parent_invite(text, text) from public, anon;
grant execute on function public.redeem_parent_invite(text, text) to authenticated;

-- Родитель видит сохранённые события и статусы своих детей.
drop policy if exists "parents read their children's saves" on public.event_saves;
create policy "parents read their children's saves"
  on public.event_saves for select to authenticated
  using (exists (
    select 1 from public.family_bonds b
     where b.parent_id = (select auth.uid()) and b.child_id = event_saves.user_id
  ));

-- 3. Кто чей профиль видит ---------------------------------------------------

drop policy if exists "profiles readable by owner, staff and own teacher" on public.profiles;
drop policy if exists "profiles readable by owner, staff and family" on public.profiles;
create policy "profiles readable by owner, staff and family"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or role in ('teacher', 'moderator', 'admin')
    or (select public.is_staff())
    or exists (
      select 1 from public.family_bonds b
       where (b.parent_id = (select auth.uid()) and b.child_id = profiles.id)
          or (b.child_id = (select auth.uid()) and b.parent_id = profiles.id)
    )
  );

-- 4. Модератор: события, объявления --------------------------------------

drop policy if exists "staff read all events" on public.published_events;
create policy "staff read all events"
  on public.published_events for select to authenticated
  using ((select public.is_staff()));

drop policy if exists "staff review events" on public.published_events;
create policy "staff review events"
  on public.published_events for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

drop policy if exists "staff delete events" on public.published_events;
create policy "staff delete events"
  on public.published_events for delete to authenticated
  using ((select public.is_staff()));

drop policy if exists "staff publish events" on public.published_events;
create policy "staff publish events"
  on public.published_events for insert to authenticated
  with check (auth.uid() = admin_id and reviewed_by is null and (select public.is_staff()));

drop policy if exists "staff read all listings" on public.published_listings;
create policy "staff read all listings"
  on public.published_listings for select to authenticated
  using ((select public.is_staff()));

drop policy if exists "staff review listings" on public.published_listings;
create policy "staff review listings"
  on public.published_listings for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

drop policy if exists "staff delete listings" on public.published_listings;
create policy "staff delete listings"
  on public.published_listings for delete to authenticated
  using ((select public.is_staff()));

drop policy if exists "only admins mark listings verified" on public.published_listings;
create policy "only staff mark listings verified"
  on public.published_listings as restrictive for insert to authenticated
  with check (verified = false or (select public.is_staff()));

-- 5. Архив: материалы учителя — через модерацию --------------------------

alter table public.archive_materials
  add column if not exists status text not null default 'approved';
alter table public.archive_materials drop constraint if exists archive_materials_status_check;
alter table public.archive_materials
  add constraint archive_materials_status_check check (status in ('pending', 'approved', 'rejected'));

drop policy if exists "archive materials are publicly readable" on public.archive_materials;
drop policy if exists "approved materials, own and staff" on public.archive_materials;
create policy "approved materials, own and staff"
  on public.archive_materials for select
  using (status = 'approved' or teacher_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists "teachers and admins publish materials" on public.archive_materials;
drop policy if exists "teachers propose, staff publish materials" on public.archive_materials;
create policy "teachers propose, staff publish materials"
  on public.archive_materials for insert to authenticated
  with check (
    auth.uid() = teacher_id
    and (
      (select public.is_staff())
      or (status = 'pending' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'teacher'))
    )
  );

drop policy if exists "teachers and admins delete materials" on public.archive_materials;
drop policy if exists "authors and staff delete materials" on public.archive_materials;
create policy "authors and staff delete materials"
  on public.archive_materials for delete to authenticated
  using (auth.uid() = teacher_id or (select public.is_staff()));

drop policy if exists "staff review materials" on public.archive_materials;
create policy "staff review materials"
  on public.archive_materials for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
