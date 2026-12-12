-- Заглушка схемы Supabase для локальной проверки миграции schools на чистом Postgres:
--   createdb t && psql -d t -f db/tests/schools.stub.sql -f db/migrations/20261212100000_schools.sql
--   psql -d t -f db/tests/schools.scenario.sql   (ожидаемые ERROR в сценарии — проверки запретов)
create role anon; create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create table public.profiles(id uuid primary key references auth.users(id), role text not null, name text not null, grade smallint, class_id uuid);
create function public.is_staff() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('admin','moderator')) $$;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c'),('00000000-0000-0000-0000-00000000000d');
insert into profiles values ('00000000-0000-0000-0000-00000000000a','teacher','Учитель А',null,null),('00000000-0000-0000-0000-00000000000b','student','Ученик Б',null,null),('00000000-0000-0000-0000-00000000000c','student','Будущий учитель',null,null),('00000000-0000-0000-0000-00000000000d','parent','Родитель',null,null);
