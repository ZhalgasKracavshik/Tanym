-- «План до старта» и уведомления на телефон.
--
-- event_plans — что решил ученик: удобные дни недели, день составления и
-- отмеченные шаги. Даты шагов считает код (src/lib/eventPlan.ts) от сроков
-- события. Видит план только владелец: ни друзья, ни родитель, ни школа.
--
-- push_subscriptions — адреса браузеров для уведомлений. Служебная таблица:
-- RLS без политик, читает её только крон ключом сервиса. Браузер добавляет и
-- убирает свой адрес двумя функциями.
--
-- Идемпотентна. Откат:
--   drop function if exists public.save_push_subscription(text, text, text, text);
--   drop function if exists public.remove_push_subscription(text);
--   drop table if exists public.push_subscriptions, public.event_plans;

create table if not exists public.event_plans (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references public.published_events(id) on delete cascade,
  days smallint[] not null,
  done text[] not null default '{}',
  started_on date not null default (now() at time zone 'Asia/Almaty')::date,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id),
  constraint event_plans_days_check
    check (cardinality(days) between 1 and 7 and days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  constraint event_plans_done_check
    check (cardinality(done) <= 8
      and done <@ array['read', 'collect', 'apply', 'practice1', 'practice2', 'practice3', 'practice4', 'ready'])
);

create index if not exists event_plans_event_id_idx on public.event_plans (event_id);

alter table public.event_plans enable row level security;
revoke all on public.event_plans from anon, authenticated;
grant select, delete on public.event_plans to authenticated;
grant insert (user_id, event_id, days, done, started_on) on public.event_plans to authenticated;
grant update (days, done, started_on) on public.event_plans to authenticated;

drop policy if exists "users read own plans" on public.event_plans;
create policy "users read own plans"
  on public.event_plans for select to authenticated
  using ((select auth.uid()) = user_id);

-- План бывает только у сохранённого события, а сохранить можно только одобренное.
drop policy if exists "users plan saved events" on public.event_plans;
create policy "users plan saved events"
  on public.event_plans for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.event_saves s
      where s.user_id = (select auth.uid()) and s.event_id = event_plans.event_id
    )
  );

drop policy if exists "users update own plans" on public.event_plans;
create policy "users update own plans"
  on public.event_plans for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "users remove own plans" on public.event_plans;
create policy "users remove own plans"
  on public.event_plans for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  lang text not null default 'ru',
  created_at timestamptz not null default now(),
  -- День последнего уведомления: крон занимает его до отправки, поэтому
  -- второй запуск в тот же день ничего не пришлёт.
  last_sent_on date,
  constraint push_subscriptions_lang_check check (lang in ('ru', 'kk', 'en')),
  constraint push_subscriptions_keys_check
    check (p256dh ~ '^[A-Za-z0-9_-]{40,200}$' and auth ~ '^[A-Za-z0-9_-]{16,64}$'),
  -- По этому адресу ходит наш сервер, поэтому только службы самих браузеров
  -- (тот же список в src/lib/pushEndpoint.ts).
  constraint push_subscriptions_endpoint_check
    check (length(endpoint) <= 1000 and endpoint ~
      '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com))/')
);

create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_lang text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  -- Адрес принадлежит браузеру, а не человеку: на общем компьютере он
  -- переходит к тому, кто вошёл последним, иначе уведомления получал бы другой.
  insert into public.push_subscriptions as s (endpoint, user_id, p256dh, auth, lang)
  values (p_endpoint, me, p_p256dh, p_auth, p_lang)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang,
        last_sent_on = case when s.user_id = excluded.user_id then s.last_sent_on end;
  -- Пять последних устройств на человека.
  delete from public.push_subscriptions d
   where d.user_id = me
     and d.endpoint <> p_endpoint
     and d.endpoint not in (
       select k.endpoint from public.push_subscriptions k
        where k.user_id = me and k.endpoint <> p_endpoint
        order by k.created_at desc limit 4
     );
end;
$$;

create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
end;
$$;

revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
revoke execute on function public.remove_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;
