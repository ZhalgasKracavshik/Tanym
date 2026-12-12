-- Ученик может скрыть список друзей от родителей (настройки → приватность).
-- По умолчанию родитель видит имена и классы друзей ребёнка; при выключенном
-- флаге ни политика чтения friendships, ни child_friends их не отдают.

alter table public.profiles add column if not exists friends_visible_to_parents boolean not null default true;
grant update (friends_visible_to_parents) on public.profiles to authenticated;
grant insert (friends_visible_to_parents) on public.profiles to authenticated;

create or replace function public.child_shows_friends(child uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select friends_visible_to_parents from public.profiles where id = child), false); $$;
revoke execute on function public.child_shows_friends(uuid) from public, anon;
grant execute on function public.child_shows_friends(uuid) to authenticated;

drop policy if exists "participants and parents read friendships" on public.friendships;
create policy "participants and parents read friendships" on public.friendships
  for select to authenticated
  using (
    (select auth.uid()) in (requester_id, addressee_id)
    or (
      status = 'accepted'
      and exists (
        select 1 from public.family_bonds b
        where b.parent_id = (select auth.uid())
          and b.child_id in (friendships.requester_id, friendships.addressee_id)
          and public.child_shows_friends(b.child_id)
      )
    )
  );

create or replace function public.child_friends(child uuid)
returns table (id uuid, name text, grade int, avatar_color text)
language sql stable security definer set search_path = public
as $$
  select p.id, p.name, p.grade::int, p.avatar_color
  from public.friendships f
  join public.profiles p on p.id = case when f.requester_id = child then f.addressee_id else f.requester_id end
  where f.status = 'accepted' and child in (f.requester_id, f.addressee_id)
    and exists (select 1 from public.family_bonds b where b.parent_id = auth.uid() and b.child_id = child)
    and public.child_shows_friends(child)
  order by p.name;
$$;
