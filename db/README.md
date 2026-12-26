# База данных Tanym (Supabase)

Проект Supabase: `tanym` (`beouaegvpexdprrbtkyw`).

## Где лежит схема

63 миграции до пилота применены в Supabase напрямую и в репозиторий не выгружались.
Их полные тексты хранятся в самой базе:

```sql
select version, name, array_to_string(statements, E';\n')
from supabase_migrations.schema_migrations
order by version;
```

Первая — `20260820093042_init_schema`, последняя до пилота — `20260904220106_achievement_organizer_and_proof_url`.

Новые миграции с пилота лежат в `db/migrations/`, имя файла — `<версия>_<имя>.sql`.
Каждая идемпотентна (`drop ... if exists` перед `create`), её можно применить повторно.

## Миграции пилота

Их нужно применить **до** деплоя кода из ветки пилота: код читает новые колонки и таблицы.

| Файл | Что делает |
| --- | --- |
| `20261006100000_pilot_open_student_registration.sql` | Ученик регистрируется с любой почтой. Учитель — только со школьного домена. `class_id` при создании профиля обязан быть пустым. Самостоятельная регистрация центров выключена. |
| `20261006100100_pilot_storage_hardening.sql` | Бакет сканов грамот становится приватным. Загрузка во все бакеты разрешена только в папку `<uid>/`. |
| `20261006100200_pilot_views_and_functions.sql` | Вьюхи работают с правами читающего, рейтинг идёт через `leaderboard_progress()`. У `anon` отозваны лишние права. |
| `20261006100300_pilot_event_moderation_and_saves.sql` | `published_events.status` (модерация событий учителей), CHECK-ограничения, таблица `event_saves` («Мои события»). |
| `20261006100400_pilot_event_saves_policies.sql` | Доводка предыдущей миграции: в SQL Editor не применился её хвост, у `event_saves` не было политик и прав. |
| `20261006100500_pilot_public_events.sql` | Гость читает одобренные события (афиша без входа). |
| `20261006100600_pilot_teacher_requests_and_event_proposals.sql` | Заявка «Я учитель» (`request_teacher_role`), её видно в `admin_list_users`. Предложить событие на проверку может любой вошедший. |
| `20261013100000_pilot_event_sources_applications_reminders.sql` | У события поля «источник» (`source_url`) и «сверено» (`verified_at`, ставит только админ). У `event_saves` статус: сохранил → подал заявку → участвовал. Журнал напоминаний `deadline_reminders`. |
| `20261013110000_pilot_weekly_digest.sql` | Журнал еженедельного дайджеста `weekly_digests`: одно письмо на ученика в неделю. |
| `20261102100000_pilot_trigger_function_execute.sql` | Триггерная функция `guard_event_verified_at` убрана из `/rest/v1/rpc` (замечание линтера). |
| `20261102110000_pilot_event_rejection_reason.sql` | Причина отказа (`rejection_reason`) у предложенного события: её пишет админ, видит автор. |
| `20261102120000_pilot_admin_mfa.sql` | Админ действует только со вторым фактором (TOTP, `aal2`): restrictive-политики на запись, `admin_set_role` и `admin_list_users` требуют код. Потерян телефон — см. комментарий в файле. |
| `20261102130000_pilot_digest_posts.sql` | Журнал постов дайджеста в Telegram: один пост на неделю. |
| `20261102140000_pilot_event_review_integrity.sql` | Версия события (`updated_at`): одобряется ровно то, что видел админ. Отклонённое автор исправляет и отправляет снова. Не больше 10 предложений в сутки. |
| `20261102150000_pilot_updated_at_clock.sql` | `updated_at` — реальное время правки (`clock_timestamp`). |
| `20261102160000_pilot_profiles_privacy.sql` | Чужие профили видят только админ, учитель своего класса и все — профили учителей/админов; личные колонки (расписание, соцсети, цели) никому, кроме владельца. «Проверено» у объявления ставит только админ. |
| `20261127100000_roles_like_ulagat.sql` | Роли как в Ulagat: ученик, родитель (по одноразовому коду от ребёнка, `family_bonds`/`parent_invites`), учитель и модератор (назначает админ), админ. Модератор модерирует события, объявления и материалы, работает только с 2FA. Коды класса и заявка «Я учитель» отключены. Материалы учителя в архиве — через модерацию (`status`). |
| `20261212100000_schools.sql` | Школы — необязательный слой: `schools`, `school_members` (один человек — одна школа, класс выбирает сам ученик), `school_invites` (ссылки для учеников и учителей). Всё меняется только функциями: `create_school` (учитель+), `join_school`, `set_my_class`, `leave_school`, `my_school`, `school_preview` (открыта гостю), `school_teachers`, `review_school_teacher`, `rotate_school_invite`, `set_school_trust`. Сценарий проверки: `db/tests/schools.*.sql`. Применена к `tanym` 2026-12-12; Advisors: `school_preview` открыта anon намеренно (название школы до входа). |
| `20261213100000_school_recommendations.sql` | «Рекомендовать классу» (`school_recommendations`, только через функции `recommend_event`, `remove_recommendation`, `my_recommendations`, `school_recommendations_list`) и сводка для завуча `school_summary` — только числа по классам, без имён. `school_preview` отдаёт `school_id`. Сценарий: `db/tests/school_recommendations.scenario.sql`. Применена 12.12.2026. |
| `20261214100000_parent_consent.sql` | Согласие родителя: ссылка `/consent/<код>` без аккаунта (`create_consent_request`, `consent_preview`, `confirm_consent`), отметка класса владельцем школы (`mark_class_consent`), колонка `consented` в `school_summary`, недельная статистика школ для крона (`school_weekly_stats`, только service_role) и журнал `school_reports`. Сценарий: `db/tests/parent_consent.scenario.sql`. Применена 12.12.2026. |
| `20261224100000_staff_publish_listings_and_covers.sql` | Модератор публикует объявления, прикладывает обложки и одобряет события с датой «сроки сверены»: три старых правила остались без его роли. **Ещё не применена.** |
| `20261224110000_student_card_team_time.sql` | Друг видит, когда у ученика есть время на команду: `student_card` отдаёт `availability` (только другу; телефон и уровень не отдаёт никому). **Ещё не применена.** |
| `20261224120000_event_plans_and_push.sql` | «План до старта»: `event_plans` (дни и отмеченные шаги, видит только владелец). Уведомления на телефон: `push_subscriptions` (служебная, без политик) и функции `save_push_subscription`, `remove_push_subscription`. До применения план хранится в браузере ученика, а уведомления не включаются. **Ещё не применена.** |

**Состояние на 2026-11-28:** все миграции из таблицы (включая `20261127100000`) применены к `tanym` через MCP `apply_migration` и проверены под ролями гостя, ученика, родителя, учителя, модератора и админа.
Миграции `100400`–`20261013110000`, отправленные через SQL Editor, до этого в базе не оказались.
Если запускаете файл в SQL Editor, после запуска проверьте результат запросом к `information_schema` или `pg_policies`.

Как применить (любой способ):

- **SQL Editor** в дашборде Supabase: вставить файлы по порядку и выполнить. Каждый файл вставляйте целиком и проверьте, что SQL Editor не обрезал хвост.
- **Supabase CLI**: `supabase db push` (если проект подключён через `supabase link`).
- **MCP** `apply_migration`: по одному файлу, имя миграции — часть имени файла после версии.

После применения проверьте **Advisors → Security** в дашборде.
Ошибки `security_definer_view` должны исчезнуть.

## Настройки, которые меняются только в дашборде

- **Authentication → Providers → Email → Confirm email** — **включить**. Проверено 2026-10-06: сейчас выключено (`mailer_autoconfirm: true`). Без подтверждения почты открытая регистрация пускает ботов и чужие адреса.
- **Authentication → Attack Protection → Leaked password protection** — включить (проверка пароля по HaveIBeenPwned).
- **Authentication → Rate Limits** — проверить лимиты на вход, регистрацию и письма. Вход идёт из браузера напрямую в Supabase, мимо сервера приложения, поэтому это единственный лимит на перебор паролей.
