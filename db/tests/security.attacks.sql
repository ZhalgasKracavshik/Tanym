-- Тесты на взлом уровня базы (RLS, гранты, SECURITY DEFINER-функции).
--
-- Как запускать: целиком в SQL Editor Supabase или через execute_sql.
-- Скрипт НИЧЕГО не оставляет в базе: всё идёт в одной транзакции, и в конце
-- он сам бросает исключение с отчётом — транзакция откатывается всегда,
-- даже при успехе. Отчёт — текст ошибки «SECURITY_TEST_RESULTS: …».
--
-- Создаются временные пользователи (ученики A и B, друг ученика A — C, учитель T,
-- модератор M), от их имени подставляется JWT (request.jwt.claims) и роль
-- authenticated — ровно так, как запрос приходит через PostgREST из браузера.
--
-- Чтобы проверить ещё не применённую миграцию, вставьте её текст (без
-- begin/commit) в отмеченное место ниже.

begin;

-- >>> место для проверяемой миграции <<<

do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  t uuid := gen_random_uuid();
  m uuid := gen_random_uuid();
  ev uuid;
  ev2 uuid;
  ev3 uuid;
  n int;
  results text[] := '{}';
  failed int := 0;

  procedure_ok boolean;
  tbl text;
begin
  -- ---------- фикстуры (от имени владельца базы) ----------
  insert into auth.users (id, email, aud, role) values
    (a, 'sec-test-a-' || a || '@example.invalid', 'authenticated', 'authenticated'),
    (b, 'sec-test-b-' || b || '@example.invalid', 'authenticated', 'authenticated'),
    (c, 'sec-test-c-' || c || '@example.invalid', 'authenticated', 'authenticated'),
    (t, 'sec-test-t-' || t || '@example.invalid', 'authenticated', 'authenticated'),
    (m, 'sec-test-m-' || m || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.profiles (id, role, name) values
    (a, 'student', 'Тест Ученик А'),
    (b, 'student', 'Тест Ученик Б'),
    (c, 'student', 'Тест Друг В'),
    (t, 'teacher', 'Тест Учитель'),
    (m, 'moderator', 'Тест Модератор');
  update public.profiles set bio = 'о себе', availability = 'будни после 16:00', phone = '+77000000000', social_links = '[{"platform":"telegram","url":"https://t.me/sec_test"}]'
   where id in (b, c);
  insert into public.friendships (requester_id, addressee_id, status, accepted_at) values (a, c, 'accepted', now());
  insert into public.chat_messages (student_id, role, content) values (b, 'user', 'секрет Б');
  insert into public.student_progress (student_id) values (b), (a);
  insert into public.task_attempts (student_id, task_id, difficulty, correct) values (b, 'sec-test', 1, true);
  insert into public.published_events (admin_id, title, status, type, starts_at, registration_deadline)
    values (b, 'Черновик Б', 'pending', 'olympiad', current_date + 30, current_date + 10) returning id into ev;
  insert into public.published_events (admin_id, title, status, type, starts_at, registration_deadline)
    values (b, 'Заявка Б на проверку', 'pending', 'olympiad', current_date + 30, current_date + 10) returning id into ev2;

  -- Закрытая заявка из города, без публикации в общей ленте даже после проверки.
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('role', 'authenticated', true);
  insert into public.portfolio_achievements (student_id,title,category,level,place,happened_on,proof_url)
    values (b,'Тестовый диплом Б','science','city','first',current_date,'https://example.invalid/proof');

  -- ---------- дальше всё от имени ученика A ----------
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('role', 'authenticated', true);

  -- IDOR: чтение чужих данных
  select count(*) into n from public.portfolio_achievements where student_id = b;
  results := results || format('Private city submission(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;
  update public.portfolio_achievements set status='approved' where student_id=b;
  get diagnostics n = row_count;
  results := results || format('Student cannot review city submission(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  select count(*) into n from public.chat_messages where student_id = b;
  results := results || format('IDOR read chat_messages(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  -- Карточка ученика: личное видит только друг, телефон и уровень — никто.
  -- to_jsonb, чтобы тест работал и до миграции, где колонки availability ещё нет.
  select count(*) into n from public.student_card(b) x
   where coalesce(to_jsonb(x) ->> 'bio', to_jsonb(x) ->> 'social_links', to_jsonb(x) ->> 'availability') is not null;
  results := results || format('Stranger reads private card(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  select count(*) into n from public.student_card(c) x
   where to_jsonb(x) ->> 'bio' = 'о себе' and to_jsonb(x) ->> 'availability' = 'будни после 16:00';
  results := results || format('Friend reads bio and team time(C): %s', case when n = 1 then 'PASS' else 'FAIL' end);
  if n <> 1 then failed := failed + 1; end if;

  select count(*) into n from public.student_card(c) x where to_jsonb(x)::text like '%+77000000000%' or to_jsonb(x) ? 'knowledge_level';
  results := results || format('Card(C) hides phone and level: %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  select count(*) into n from public.student_progress where student_id = b;
  results := results || format('IDOR read student_progress(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  select count(*) into n from public.student_progress where student_id = a;
  results := results || format('Own student_progress readable: %s', case when n = 1 then 'PASS' else 'FAIL' end);
  if n <> 1 then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    update public.student_progress set student_id = b where student_id = a;
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Move own progress row to B: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  select count(*) into n from public.task_attempts where student_id = b;
  results := results || format('IDOR read task_attempts(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  select count(*) into n from public.profiles where id = b;
  results := results || format('IDOR read profile(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  select count(*) into n from public.published_events where id = ev;
  results := results || format('IDOR read pending event(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  -- IDOR: изменение и удаление чужого
  update public.profiles set name = 'Взломан' where id = b;
  get diagnostics n = row_count;
  results := results || format('IDOR update profile(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  update public.student_progress set points = 0 where student_id = b;
  get diagnostics n = row_count;
  results := results || format('IDOR update student_progress(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  delete from public.chat_messages where student_id = b;
  get diagnostics n = row_count;
  results := results || format('IDOR delete chat_messages(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  delete from public.published_events where id = ev;
  get diagnostics n = row_count;
  results := results || format('IDOR delete event(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  -- Автор не ставит своему событию «сроки сверены» и не публикует его сам
  procedure_ok := false;
  begin
    insert into public.published_events (admin_id, title, status, type, starts_at, registration_deadline, verified_at)
    values (a, 'Сам себе проверка', 'pending', 'olympiad', current_date + 30, current_date + 10, current_date);
  exception when others then procedure_ok := sqlerrm like 'verified_at can be set by%';
  end;
  results := results || format('Author stamps verified_at: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  -- Подделка баллов: запись попытки в обход сервера
  procedure_ok := false;
  begin
    insert into public.task_attempts (student_id, task_id, difficulty, correct) values (a, 'forged', 5, true);
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Forge task_attempts insert: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  -- Mass assignment / повышение прав
  procedure_ok := false;
  begin
    update public.profiles set role = 'admin' where id = a;
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Escalate own role=admin: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    update public.profiles set class_id = gen_random_uuid() where id = a;
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Set own class_id directly: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    insert into public.published_events (admin_id, title, status, type, starts_at, registration_deadline)
    values (a, 'Сразу одобрено', 'approved', 'olympiad', current_date + 30, current_date + 10);
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Self-approve event: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    insert into public.published_listings (admin_id, title, status, verified, type, format)
    values (a, 'Фейк', 'pending', true, 'student-service', 'online');
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Self-verify listing: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    insert into public.published_listings (admin_id, title, status, type, format)
    values (a, 'Сразу одобрено', 'approved', 'student-service', 'online');
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Self-approve listing: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('card-covers', b || '/sec-test.jpg', a::text);
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Upload cover into folder of B: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    insert into public.portfolio_achievements (student_id, title, status, points, reviewed_by, reviewed_at, level, place, happened_on)
    values (a, 'Фейк', 'pending', 0, t, now(), 'school', 'first', current_date);
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Pre-reviewed portfolio insert: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  -- План до старта: чужой не прочитать, не создать, не изменить
  perform set_config('role', 'none', true);
  insert into public.published_events (admin_id, title, status, type, starts_at, registration_deadline)
    values (m, 'Одобрено', 'approved', 'olympiad', current_date + 30, current_date + 10) returning id into ev3;
  insert into public.event_saves (user_id, event_id) values (b, ev3);
  insert into public.event_plans (user_id, event_id, days) values (b, ev3, '{1}');
  perform set_config('role', 'authenticated', true);

  select count(*) into n from public.event_plans where user_id = b;
  results := results || format('IDOR read event_plans(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;
  update public.event_plans set done = '{read}' where user_id = b;
  get diagnostics n = row_count;
  results := results || format('IDOR update event_plans(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;
  delete from public.event_plans where user_id = b;
  get diagnostics n = row_count;
  results := results || format('IDOR delete event_plans(B): %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    insert into public.event_plans (user_id, event_id, days) values (a, ev3, '{1}');
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Plan for unsaved event: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  insert into public.event_saves (user_id, event_id) values (a, ev3);
  procedure_ok := false;
  begin
    insert into public.event_plans (user_id, event_id, days) values (b, ev3, '{2}');
  exception when insufficient_privilege or unique_violation then procedure_ok := true;
  end;
  results := results || format('IDOR insert event_plans as B: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := true;
  begin
    insert into public.event_plans (user_id, event_id, days) values (a, ev3, '{2,4}');
    update public.event_plans set done = '{read}', days = '{6}' where user_id = a and event_id = ev3;
    get diagnostics n = row_count;
    procedure_ok := (n = 1);
  exception when others then procedure_ok := false;
  end;
  results := results || format('Own plan works: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    update public.event_plans set user_id = b where user_id = a;
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Hand own plan to B: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  -- Уведомления: адрес только у служб браузеров, чужой не убрать
  procedure_ok := false;
  begin
    perform public.save_push_subscription('https://169.254.169.254/latest', repeat('A', 87), repeat('A', 22), 'ru');
  exception when check_violation then procedure_ok := true;
  end;
  results := results || format('SSRF via push endpoint: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform public.save_push_subscription('https://fcm.googleapis.com/fcm/send/sec-test', repeat('A', 87), repeat('A', 22), 'ru');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform public.remove_push_subscription('https://fcm.googleapis.com/fcm/send/sec-test');
  for i in 1..7 loop
    perform public.save_push_subscription('https://fcm.googleapis.com/fcm/send/sec-test-a' || i, repeat('A', 87), repeat('A', 22), 'kk');
  end loop;
  perform set_config('role', 'none', true);
  select count(*) into n from public.push_subscriptions where user_id = b;
  results := results || format('Remove push subscription of B: %s', case when n = 1 then 'PASS' else 'FAIL' end);
  if n <> 1 then failed := failed + 1; end if;
  select count(*) into n from public.push_subscriptions where user_id = a;
  results := results || format('Push devices capped at 5: %s', case when n = 5 then 'PASS' else 'FAIL' end);
  if n <> 5 then failed := failed + 1; end if;
  perform set_config('role', 'authenticated', true);

  -- RBAC: админские функции и служебные таблицы
  select count(*) into n from public.admin_list_users();
  results := results || format('RBAC admin_list_users as student: %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    perform public.admin_set_role(a, 'admin');
  exception when others then procedure_ok := true;
  end;
  results := results || format('RBAC admin_set_role as student: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  foreach tbl in array array['parent_invites', 'school_invites', 'deadline_reminders', 'weekly_digests', 'digest_posts', 'push_subscriptions'] loop
    procedure_ok := false;
    begin
      execute format('select count(*) from public.%I', tbl) into n;
      procedure_ok := (n = 0);
    exception when insufficient_privilege then procedure_ok := true;
    end;
    results := results || format('RBAC service table %s: %s', tbl, case when procedure_ok then 'PASS' else 'FAIL' end);
    if not procedure_ok then failed := failed + 1; end if;
  end loop;

  -- SQL-инъекция через RPC: параметры не склеиваются в запрос
  procedure_ok := true;
  begin
    select count(*) into n from public.search_students($q$' OR 1=1 --$q$, null);
    if n <> 0 then procedure_ok := false; end if;
    select count(*) into n from public.search_students($q$%'; drop table public.profiles; --$q$, null);
    if n <> 0 then procedure_ok := false; end if;
  exception when others then procedure_ok := true;
  end;
  select count(*) into n from pg_class where oid = 'public.profiles'::regclass;
  procedure_ok := procedure_ok and n = 1;
  results := results || format('SQLi via search_students: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  -- Модератор (со вторым фактором) публикует сам, но не от чужого имени
  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  procedure_ok := true;
  begin
    insert into public.published_listings (admin_id, title, status, type, format)
    values (m, 'Кружок', 'approved', 'school-club', 'offline');
    insert into storage.objects (bucket_id, name, owner_id) values ('card-covers', m || '/sec-test.jpg', m::text);
  exception when others then procedure_ok := false;
  end;
  results := results || format('Moderator publishes listing with cover: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    insert into public.published_listings (admin_id, title, status, type, format)
    values (a, 'Чужое имя', 'approved', 'school-club', 'offline');
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Moderator publishes as A: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  -- Одобрение модератора проходит, и дату «сроки сверены» ставит база
  begin
    update public.published_events set status = 'approved', reviewed_by = m, reviewed_at = now() where id = ev2;
    select count(*) into n from public.published_events
     where id = ev2 and status = 'approved' and verified_at = (now() at time zone 'Asia/Almaty')::date;
    procedure_ok := (n = 1);
  exception when others then procedure_ok := false;
  end;
  results := results || format('Moderator approves event with date: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', m, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  procedure_ok := false;
  begin
    insert into public.published_listings (admin_id, title, status, type, format)
    values (m, 'Без кода', 'approved', 'school-club', 'offline');
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Moderator without MFA publishes: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  -- Гость (anon) не видит профилей и черновиков
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  procedure_ok := false;
  begin
    perform public.save_push_subscription('https://fcm.googleapis.com/fcm/send/sec-anon', repeat('A', 87), repeat('A', 22), 'ru');
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Anon saves push subscription: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    select count(*) into n from public.profiles;
    procedure_ok := (n = 0);
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Anon read profiles: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  procedure_ok := false;
  begin
    select count(*) into n from public.student_card(b);
  exception when insufficient_privilege then procedure_ok := true;
  end;
  results := results || format('Anon calls student_card: %s', case when procedure_ok then 'PASS' else 'FAIL' end);
  if not procedure_ok then failed := failed + 1; end if;

  select count(*) into n from public.published_events where id = ev;
  results := results || format('Anon read pending event: %s', case when n = 0 then 'PASS' else 'FAIL' end);
  if n <> 0 then failed := failed + 1; end if;

  perform set_config('role', 'none', true);

  raise exception 'SECURITY_TEST_RESULTS: failed=% total=% | %', failed, array_length(results, 1), array_to_string(results, ' | ');
end
$$;

rollback;
