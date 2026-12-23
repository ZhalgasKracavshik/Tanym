-- Модератор публикует объявления и прикладывает фото.
--
-- roles_like_ulagat дала модератору события, очередь и архив, но две старые
-- политики остались со списком ролей без него: загрузка обложек
-- (бакет card-covers) и публикация объявления. Форма у модератора
-- открывалась, а отправка всегда заканчивалась отказом базы.
--
-- Второй фактор не трогаем: запись модератора и дальше проходит через
-- restrictive-политику «admin writes need mfa (insert)».
--
-- Откат: удалить «staff publish listings» и вернуть «members upload own
-- card covers» из 20261006100100_pilot_storage_hardening.sql.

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
