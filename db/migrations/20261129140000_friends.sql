-- Друзья: ученики добавляют друг друга, чтобы видеть, кто идёт на ту же олимпиаду.
--
-- Решения по приватности (пользователи — несовершеннолетние):
--  * дружат только ученики;
--  * найти можно поиском по имени среди учеников и по личной ссылке;
--    из поиска можно скрыться (profiles.discoverable), тогда — только по ссылке;
--  * не-друг видит минимум: имя, класс, аватар, интересы. «О себе», соцсети
--    и события — только друзьям; события — если владелец не выключил
--    (profiles.friends_see_events);
--  * связанный родитель видит список друзей ребёнка (имена и классы),
--    но не их профили и события.
--
-- Чужие строки profiles ученику по-прежнему не видны (RLS не меняется):
-- всё, что нужно для карточек, отдают функции security definer, и каждая
-- сама решает, какие поля отдать.

alter table public.profiles
  add column if not exists discoverable boolean not null default true,
  add column if not exists friends_see_events boolean not null default true,
  add column if not exists friend_code text;

-- Личный код для ссылки-приглашения: 8 символов, у каждого свой.
update public.profiles
  set friend_code = substr(md5(gen_random_uuid()::text), 1, 8)
  where friend_code is null;
alter table public.profiles alter column friend_code set default substr(md5(gen_random_uuid()::text), 1, 8);
create unique index if not exists profiles_friend_code_key on public.profiles (friend_code);

grant update (discoverable, friends_see_events) on public.profiles to authenticated;
grant insert (discoverable, friends_see_events) on public.profiles to authenticated;

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (requester_id <> addressee_id)
);

-- Одна связь на пару, в какую бы сторону ни шла заявка.
create unique index if not exists friendships_pair_key
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_addressee_idx on public.friendships (addressee_id, status);

alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;

-- Свои связи видны участникам; родителю — только принятая дружба ребёнка.
drop policy if exists "participants and parents read friendships" on public.friendships;
create policy "participants and parents read friendships" on public.friendships
  for select to authenticated
  using (
    (select auth.uid()) in (requester_id, addressee_id)
    or (
      status = 'accepted'
      and exists (
        select 1 from public.family_bonds b
        where b.parent_id = (select auth.uid()) and b.child_id in (friendships.requester_id, friendships.addressee_id)
      )
    )
  );
-- Изменения — только через функции ниже: там проверки ролей и частоты.

create or replace function public.friend_relation(me uuid, other uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce((
    select case
      when f.status = 'accepted' then 'friends'
      when f.requester_id = me then 'outgoing'
      else 'incoming'
    end
    from public.friendships f
    where least(f.requester_id, f.addressee_id) = least(me, other)
      and greatest(f.requester_id, f.addressee_id) = greatest(me, other)
  ), 'none');
$$;

create or replace function public.is_student(uid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = uid and role = 'student'); $$;

/* Заявка. Если встречная уже есть — это принятие. code — для добавления по ссылке
   к тому, кто скрыт из поиска. */
create or replace function public.friend_request(target uuid, code text default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  rel text;
  reachable boolean;
begin
  if me is null or not public.is_student(me) then raise exception 'not_student'; end if;
  if target = me then raise exception 'self'; end if;
  select (p.discoverable or (code is not null and p.friend_code = code)) into reachable
    from public.profiles p where p.id = target and p.role = 'student';
  if reachable is null then raise exception 'not_found'; end if;

  rel := public.friend_relation(me, target);
  if rel = 'incoming' then
    update public.friendships set status = 'accepted', accepted_at = now()
      where requester_id = target and addressee_id = me;
    return 'friends';
  end if;
  if rel <> 'none' then return rel; end if;
  if not reachable then raise exception 'not_found'; end if;

  -- Защита от рассылки заявок всем подряд.
  if (select count(*) from public.friendships
        where requester_id = me and status = 'pending' and created_at > now() - interval '1 day') >= 30 then
    raise exception 'rate_limited';
  end if;

  insert into public.friendships (requester_id, addressee_id) values (me, target);
  return 'outgoing';
end;
$$;

create or replace function public.friend_respond(other uuid, accept boolean)
returns text
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if accept then
    update public.friendships set status = 'accepted', accepted_at = now()
      where requester_id = other and addressee_id = me and status = 'pending';
    return public.friend_relation(me, other);
  end if;
  delete from public.friendships where requester_id = other and addressee_id = me and status = 'pending';
  return 'none';
end;
$$;

-- Отменить свою заявку или удалить из друзей.
create or replace function public.friend_remove(other uuid)
returns void
language sql security definer set search_path = public
as $$
  delete from public.friendships
  where least(requester_id, addressee_id) = least(auth.uid(), other)
    and greatest(requester_id, addressee_id) = greatest(auth.uid(), other);
$$;

/* Поиск по имени среди учеников; с пустой строкой — «Можешь знать»:
   тот же класс или общие интересы. Скрытые из поиска не попадают. */
create or replace function public.search_students(q text default '', only_grade int default null)
returns table (
  id uuid, name text, grade int, avatar_color text, avatar_photo_path text,
  interests text[], relation text, shared int
)
language sql stable security definer set search_path = public
as $$
  with me as (select p.id, p.grade, p.interests from public.profiles p where p.id = auth.uid() and p.role = 'student')
  select p.id, p.name, p.grade::int, p.avatar_color, p.avatar_photo_path, p.interests,
         public.friend_relation(me.id, p.id) as relation,
         coalesce(array_length(array(select unnest(p.interests) intersect select unnest(me.interests)), 1), 0) as shared
  from public.profiles p, me
  where p.role = 'student' and p.id <> me.id and p.discoverable
    and (only_grade is null or p.grade = only_grade)
    and (
      (length(trim(q)) >= 2 and p.name ilike '%' || replace(replace(trim(q), '%', ''), '_', '') || '%')
      or (length(trim(q)) < 2 and (p.grade = me.grade or p.interests && me.interests))
    )
  order by (p.grade = me.grade) desc, shared desc, p.name
  limit 30;
$$;

-- Мои друзья и заявки в обе стороны.
create or replace function public.my_friends()
returns table (
  id uuid, name text, grade int, avatar_color text, avatar_photo_path text,
  interests text[], relation text, since timestamptz
)
language sql stable security definer set search_path = public
as $$
  select p.id, p.name, p.grade::int, p.avatar_color, p.avatar_photo_path, p.interests,
         case when f.status = 'accepted' then 'friends'
              when f.requester_id = auth.uid() then 'outgoing' else 'incoming' end,
         coalesce(f.accepted_at, f.created_at)
  from public.friendships f
  join public.profiles p on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where auth.uid() in (f.requester_id, f.addressee_id)
  order by p.name;
$$;

/* Карточка ученика. Не-другу — минимум; другу — ещё «О себе», соцсети
   и признак, что события открыты. Скрытого из поиска открывает только
   ссылка (code) или уже существующая связь. */
create or replace function public.student_card(target uuid, code text default null)
returns table (
  id uuid, name text, grade int, avatar_color text, avatar_photo_path text, cover_style text,
  interests text[], member_since timestamptz, relation text, friends_since timestamptz,
  bio text, social_links jsonb, events_visible boolean, friend_code text
)
language plpgsql stable security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  rel text;
begin
  if me is null or not public.is_student(me) then return; end if;
  rel := public.friend_relation(me, target);
  return query
    select p.id, p.name, p.grade::int, p.avatar_color, p.avatar_photo_path, p.cover_style,
           p.interests, p.created_at, rel,
           (select f.accepted_at from public.friendships f
             where f.status = 'accepted'
               and least(f.requester_id, f.addressee_id) = least(me, target)
               and greatest(f.requester_id, f.addressee_id) = greatest(me, target)),
           case when rel = 'friends' then p.bio end,
           case when rel = 'friends' then p.social_links end,
           rel = 'friends' and p.friends_see_events,
           case when code is not null and p.friend_code = code then code end
    from public.profiles p
    where p.id = target and p.role = 'student'
      and (p.id = me or p.discoverable or rel <> 'none' or (code is not null and p.friend_code = code));
end;
$$;

-- Ссылка-приглашение: код → ученик (только для вошедшего ученика).
create or replace function public.student_by_code(code text)
returns uuid
language sql stable security definer set search_path = public
as $$
  select p.id from public.profiles p
  where p.friend_code = code and p.role = 'student' and public.is_student(auth.uid());
$$;

-- Общие друзья — для строки «Общие друзья: …».
create or replace function public.mutual_friends(target uuid)
returns table (id uuid, name text, avatar_color text, avatar_photo_path text)
language sql stable security definer set search_path = public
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
  where public.is_student(auth.uid()) and p.id in (select fid from mine intersect select fid from theirs)
  order by p.name limit 10;
$$;

-- Друзья ребёнка — для родителя: имена и классы, без профилей.
create or replace function public.child_friends(child uuid)
returns table (id uuid, name text, grade int, avatar_color text)
language sql stable security definer set search_path = public
as $$
  select p.id, p.name, p.grade::int, p.avatar_color
  from public.friendships f
  join public.profiles p on p.id = case when f.requester_id = child then f.addressee_id else f.requester_id end
  where f.status = 'accepted' and child in (f.requester_id, f.addressee_id)
    and exists (select 1 from public.family_bonds b where b.parent_id = auth.uid() and b.child_id = child)
  order by p.name;
$$;

-- Друг видит сохранённые события друга, если тот не закрыл их.
create or replace function public.friend_can_see_events(owner uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = owner and p.friends_see_events)
     and public.friend_relation(auth.uid(), owner) = 'friends';
$$;

drop policy if exists "friends read saves" on public.event_saves;
create policy "friends read saves" on public.event_saves
  for select to authenticated
  using (public.friend_can_see_events(user_id));

-- Внутренние помощники: вызываются только из функций выше (от имени владельца).
-- Открыть их пользователю значило бы дать проверить, дружат ли два других ученика.
revoke execute on function public.friend_relation(uuid, uuid), public.is_student(uuid) from public, anon, authenticated;

revoke execute on function public.friend_request(uuid, text), public.friend_respond(uuid, boolean), public.friend_remove(uuid),
  public.search_students(text, int), public.my_friends(), public.student_card(uuid, text), public.student_by_code(text),
  public.mutual_friends(uuid), public.child_friends(uuid), public.friend_can_see_events(uuid) from public, anon;
grant execute on function public.friend_request(uuid, text), public.friend_respond(uuid, boolean), public.friend_remove(uuid),
  public.search_students(text, int), public.my_friends(), public.student_card(uuid, text), public.student_by_code(text),
  public.mutual_friends(uuid), public.child_friends(uuid), public.friend_can_see_events(uuid) to authenticated;
