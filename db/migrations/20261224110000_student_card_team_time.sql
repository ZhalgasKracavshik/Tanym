-- Друг видит, когда у ученика есть время на команду.
--
-- Поле «Когда есть время на команду» ученик заполнял, но его не видел никто:
-- student_card это поле не отдавала. Теперь отдаёт, и только другу.
-- Телефон и уровень подготовки карточка по-прежнему не возвращает.
--
-- Колонка стоит последней: версия сайта, которая о ней не знает, работает как
-- раньше. Набор колонок у функции меняется, поэтому её приходится удалить и
-- создать заново вместе с правами.
--
-- Откат: то же самое с телом функции из 20261129140000_friends.sql.

drop function if exists public.student_card(uuid, text);

create function public.student_card(target uuid, code text default null)
returns table (
  id uuid, name text, grade int, avatar_color text, avatar_photo_path text, cover_style text,
  interests text[], member_since timestamptz, relation text, friends_since timestamptz,
  bio text, social_links jsonb, events_visible boolean, friend_code text, availability text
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
           case when code is not null and p.friend_code = code then code end,
           case when rel = 'friends' then p.availability end
    from public.profiles p
    where p.id = target and p.role = 'student'
      and (p.id = me or p.discoverable or rel <> 'none' or (code is not null and p.friend_code = code));
end;
$$;

revoke execute on function public.student_card(uuid, text) from public, anon;
grant execute on function public.student_card(uuid, text) to authenticated;
