-- Модератор публикует объявления, прикладывает фото и сверяет сроки.
--
-- roles_like_ulagat дала модератору события, очередь и архив, но три старых
-- правила остались без него: загрузка обложек (бакет card-covers),
-- публикация объявления и сторож даты «сроки сверены». Форма у модератора
-- открывалась, а отправка всегда заканчивалась отказом базы; так же
-- отклонялось и одобрение события вместе с датой.
--
-- Второй фактор не трогаем: запись модератора и дальше проходит через
-- restrictive-политику «admin writes need mfa (insert)».
--
-- Откат: удалить «staff publish listings», вернуть «members upload own
-- card covers» из 20261006100100_pilot_storage_hardening.sql и
-- guard_event_verified_at() из 20261013100000.

drop policy if exists "staff publish listings" on public.published_listings;
create policy "staff publish listings"
  on public.published_listings for insert to authenticated
  with check ((select auth.uid()) = admin_id and (select public.is_staff()));

drop policy if exists "members upload own card covers" on storage.objects;
create policy "members upload own card covers"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'card-covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
       where p.id = (select auth.uid()) and p.role in ('student', 'teacher', 'moderator', 'admin')
    )
  );

-- Одобрить или опубликовать событие можно, только сверив сроки с
-- первоисточником, поэтому дату в этот момент ставит сама база, кто бы из
-- сотрудников ни решал. Автору дата по-прежнему недоступна. Права на саму
-- функцию остаются прежними: create or replace их не меняет.
create or replace function public.guard_event_verified_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Сервер и SQL Editor работают без пользователя.
  if auth.uid() is null then
    return new;
  end if;
  if public.is_staff() then
    if new.status = 'approved' and (tg_op = 'INSERT' or old.status is distinct from 'approved') then
      new.verified_at := (now() at time zone 'Asia/Almaty')::date;
    end if;
    return new;
  end if;
  if new.verified_at is distinct from (case when tg_op = 'UPDATE' then old.verified_at else null end) then
    raise exception 'verified_at can be set by staff only';
  end if;
  return new;
end;
$$;
