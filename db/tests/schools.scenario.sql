-- Сценарий: создание школы, вход ученика и учителя, запреты. Запуск — см. schools.stub.sql.
\set ON_ERROR_STOP 0
set role authenticated;
-- parent/student cannot create
set test.uid='00000000-0000-0000-0000-00000000000b';
select public.create_school('Школа 1');
-- teacher creates
set test.uid='00000000-0000-0000-0000-00000000000a';
select public.create_school('  Школа-лицей   №5 ', 'Астана') is not null as created;
select school_name, my_role, student_code ~ '^[A-Z2-9]{8}$' sc, teacher_code is not null tc, students from public.my_school();
select student_code as sc, teacher_code as tc from public.my_school() \gset
-- anon preview
reset role; set role anon; set test.uid='';
select * from public.school_preview(:'sc');
select * from public.school_members; -- denied
reset role; set role authenticated;
-- student joins
set test.uid='00000000-0000-0000-0000-00000000000b';
select public.join_school(:'sc', 13::smallint, 'б');
select public.join_school(:'sc', 9::smallint, 'б');
select grade, class_letter, student_code, teacher_code from public.my_school();
select count(*) as visible_rows from public.school_members;
select public.set_my_class(10::smallint, 'ә');
select public.school_teachers();
select public.join_school(:'tc'); -- student via teacher link -> pending
select my_role, my_status from public.my_school();
-- parent cannot join
set test.uid='00000000-0000-0000-0000-00000000000d';
select public.join_school(:'sc', 9::smallint);
select public.join_school(:'tc');
-- c joins via teacher link
set test.uid='00000000-0000-0000-0000-00000000000c';
select public.join_school(:'tc');
-- owner reviews
set test.uid='00000000-0000-0000-0000-00000000000a';
select name, status from public.school_teachers();
select count(*) as owner_sees from public.school_members;
select public.review_school_teacher('00000000-0000-0000-0000-00000000000c', true);
select public.review_school_teacher('00000000-0000-0000-0000-00000000000b', false);
select public.rotate_school_invite('student') <> :'sc' as rotated;
select count(*) from public.school_preview(:'sc') as old_code_rows;
select public.leave_school();
reset role;
select id, role, grade from profiles order by id;
select user_id, role, status, grade, class_letter from school_members;
