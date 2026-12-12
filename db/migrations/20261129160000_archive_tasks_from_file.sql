-- Задания из файла: учитель загружает PDF, задания для наставника
-- выписывает модель (/api/archive/extract), а не учитель вручную.
--   tasks_source      — откуда задания: набраны вручную или извлечены из файла;
--   extraction_status — как прошёл разбор файла: pending (идёт), done,
--                       empty (подходящих заданий не нашлось), failed,
--                       unavailable (модель выключена — материал остаётся файлом).
-- Пишет эти поля только сервер (service role), поэтому прав пользователям не добавляем.

alter table public.archive_materials
  add column if not exists tasks_source text not null default 'manual' check (tasks_source in ('manual', 'file')),
  add column if not exists extraction_status text check (extraction_status is null or extraction_status in ('pending', 'done', 'empty', 'failed', 'unavailable'));
