-- Обложка профиля и отдельный переключатель дайджеста.
--
-- cover_style — одна из готовых обложек над аватаром на странице профиля
-- (макет «Профиль-витрина»). Своих картинок пока нет: только пресеты,
-- поэтому значение ограничено списком.
--
-- notify_digest — дайджест по понедельникам отдельно от писем о дедлайнах.
-- Раньше оба письма висели на notify_learning, и выключить подборку, не
-- потеряв напоминания о сроках, было нельзя.

alter table public.profiles
  add column if not exists cover_style text
    check (cover_style is null or cover_style in ('indigo', 'waves', 'circles', 'stars')),
  add column if not exists notify_digest boolean not null default true;

-- Права на колонки выдаются поштучно (телефон закрыт), поэтому новые — явно.
grant select (cover_style) on public.profiles to authenticated;
grant update (cover_style, notify_digest) on public.profiles to authenticated;
grant insert (cover_style, notify_digest) on public.profiles to authenticated;

-- Кто раньше выключил письма целиком (notify_learning = false), не должен
-- снова начать получать дайджест только потому, что флаг разделили.
update public.profiles set notify_digest = false where notify_learning = false;
