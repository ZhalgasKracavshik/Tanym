-- Сценарий «Рекомендовать классу» и сводки. Запуск после schools.scenario.sql:
--   psql -d t -f db/migrations/20261213100000_school_recommendations.sql -f db/tests/school_recommendations.scenario.sql
\set ON_ERROR_STOP 0
set role authenticated;
-- a — владелец, c — учитель (подтверждён в schools.scenario), b — ученик 10 Ә
set test.uid='00000000-0000-0000-0000-00000000000b';
select public.recommend_event('eeeeeeee-0000-4000-8000-000000000001'); -- school_staff_only
select count(*) as student_list from public.school_summary();             -- 0 строк
set test.uid='00000000-0000-0000-0000-00000000000a';
select public.recommend_event('eeeeeeee-0000-4000-8000-000000000002');    -- event_not_found
select public.recommend_event('eeeeeeee-0000-4000-8000-000000000001', null, 'Б'); -- bad_letter
select public.recommend_event('eeeeeeee-0000-4000-8000-000000000001', 10::smallint, null, 'Всем десятым') is not null as rec_10;
select public.recommend_event('eeeeeeee-0000-4000-8000-000000000001', 10::smallint, null, 'Обновили') is not null as rec_10_again;
select public.recommend_event('eeeeeeee-0000-4000-8000-000000000001', 9::smallint, 'Б') is not null as rec_9b;
select public.recommend_event('eeeeeeee-0000-4000-8000-000000000003') is not null as rec_past;
set test.uid='00000000-0000-0000-0000-00000000000b';
select note, teacher_name, grade from public.my_recommendations();          -- одна: 10, «Обновили»
reset role;
insert into public.event_saves values ('00000000-0000-0000-0000-00000000000b', 'eeeeeeee-0000-4000-8000-000000000001', 'applied');
set role authenticated;
set test.uid='00000000-0000-0000-0000-00000000000c';
select title, grade, class_letter, targeted, saved, applied from public.school_recommendations_list() order by grade nulls first;
select * from public.school_summary();
select public.remove_recommendation(id) from public.school_recommendations_list() where grade = 9;
select count(*) as left_recs from public.school_recommendations_list();
select count(*) from public.school_recommendations;                         -- permission denied
set test.uid='00000000-0000-0000-0000-00000000000d';
select count(*) as parent_recs from public.my_recommendations();
reset role;
