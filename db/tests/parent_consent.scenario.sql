-- Сценарий согласия родителя. Запуск после school_recommendations.scenario.sql:
--   psql -d t -f db/migrations/20261214100000_parent_consent.sql -f db/tests/parent_consent.scenario.sql
\set ON_ERROR_STOP 0
set role authenticated;
-- a — владелец, c — учитель, b — ученик 10 Ә, d — родитель
set test.uid='00000000-0000-0000-0000-00000000000a';
select public.create_consent_request();                                 -- students_only
set test.uid='00000000-0000-0000-0000-00000000000b';
select count(*) as before from public.my_consent();                     -- 0
select public.create_consent_request() = public.create_consent_request() as same_code;  -- t
select public.confirm_consent(public.create_consent_request(), 'Мама');  -- parent_only
reset role;
create temp table c as select code from public.consent_requests;
grant select on c to anon, authenticated;
set role anon;
set test.uid = '';
select public.school_summary();                                         -- permission denied
select child_name, grade, school_name, confirmed from public.consent_preview((select lower(code) from c));
select public.confirm_consent((select code from c), 'М');               -- bad_parent_name
select public.confirm_consent('ZZZZZZZZ', 'Мама Айгерим');               -- consent_link_invalid
select public.confirm_consent((select code from c), '  Мама   Айгерим ');
select count(*) as preview_after from public.consent_preview((select code from c)); -- 0: ссылка погашена
set role authenticated;
set test.uid='00000000-0000-0000-0000-00000000000b';
select method, parent_name from public.my_consent();                   -- parent_link, «Мама Айгерим»
select public.create_consent_request();                                 -- already_confirmed
set test.uid='00000000-0000-0000-0000-00000000000c';
select public.mark_class_consent(10::smallint, 'Ә');                    -- school_owner_only
set test.uid='00000000-0000-0000-0000-00000000000a';
select public.mark_class_consent(10::smallint, 'Ә') as marked;          -- 0: уже есть
select grade, class_letter, students, consented from public.school_summary();
select count(*) from public.parent_consents;                            -- permission denied
select public.school_weekly_stats();                                    -- permission denied
reset role;
select school_name, students, consented, recommendations_week from public.school_weekly_stats();
