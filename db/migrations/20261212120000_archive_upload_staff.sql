-- Модератор может опубликовать материал архива, но не мог загрузить его PDF.
--
-- Форма /archive/community/new открыта всей администрации (is_staff:
-- moderator и admin), и вставка строки в archive_materials разрешена
-- is_staff() (миграция roles_like_ulagat). А политика загрузки файла в
-- бакет archive-materials осталась со времён пилота и пускала только
-- teacher и admin — у модератора загрузка падала с общей ошибкой.
--
-- Идемпотентна: можно применить повторно.

drop policy if exists "teachers upload own archive materials" on storage.objects;
create policy "teachers upload own archive materials"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'archive-materials'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role in ('teacher', 'moderator', 'admin')
    )
  );
