'use client';

/**
 * Люди платформы: кто есть и с какой ролью.
 *
 * Роль меняется не обычным UPDATE, а вызовом admin_set_role в базе. Право
 * писать в колонку role не выдано никому из вошедших намеренно: иначе
 * ученик присвоил бы себе админа одной строкой в консоли браузера. Функция
 * сама проверяет, что вызывающий — администратор, и отказывается снимать
 * роль с последнего из них, иначе школа осталась бы без модерации.
 *
 * Удаления пользователя здесь нет. Удалить ученика — значит потерять его
 * портфолио, прогресс и его записи в чужих лентах; для школы это почти
 * всегда не то, что нужно, а нужно «перевести» или «выпустить». Пока такой
 * операции нет, лучше не давать кнопку, которая делает необратимое не то.
 */

import { Suspense, useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { SchoolAuthGate } from '@/components/SchoolAuthGate';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { createClient } from '@/lib/supabase/client';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { Avatar } from '@/components/Avatar';
import { Alert, Badge, Skeleton } from '@/components/ui';
import { AdminShell, Section, type DataRow } from '../parts';
import { ASSIGNABLE_ROLES, ROLE_LABELS } from '@/lib/roles';

const ROLE_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(ROLE_LABELS).map(([role, label]) => [role, label.ru]),
);

/*
  Родитель и центр здесь не назначаются: родитель связывается с ребёнком
  кодом, центры на пилоте выключены, и admin_set_role их не принимает.
*/
const ROLES = ASSIGNABLE_ROLES;

const ROLE_HINT: Record<(typeof ASSIGNABLE_ROLES)[number], string> = {
  student: '',
  teacher: 'Учитель предлагает события и материалы в архив — их проверяет модератор.',
  moderator: 'Модератор проверяет события, объявления и материалы. Вход только с 2FA.',
  admin: '',
};

function UsersPanel() {
  const { profile: me } = useSchoolAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  /*
    Список берётся функцией admin_list_users, а не обычным select.

    Причина — почта. Имена совпадают: в базе одновременно жили два профиля
    «Влад Итан», ученик и учитель, и различить их в панели было нечем.
    Администратор видел роль рядом с именем и относил её не к тому
    человеку. Почта лежит в auth.users, куда клиенту хода нет и быть не
    должно, поэтому функция с правами владельца и проверкой роли внутри.
  */
  const [users, setUsers] = useState<DataRow[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    createClient()
      .rpc('admin_list_users')
      .then(({ data }) => {
        if (!cancelled) setUsers((data as DataRow[] | null) ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  async function setRole(id: string, role: string) {
    // Админ видит почты всех детей и публикует всем — такое не выдают одним случайным нажатием.
    if (role === 'admin' && !window.confirm('Сделать этого человека администратором? Он получит доступ ко всем данным и модерации.')) {
      return;
    }
    if (role === 'moderator' && !window.confirm(`${ROLE_HINT.moderator} Назначить?`)) return;
    setBusyId(id);
    setError(null);
    const { error: rpcError } = await createClient().rpc('admin_set_role', {
      target_id: id,
      new_role: role,
    });
    setBusyId(null);
    if (rpcError) {
      setError(
        /mfa_required/.test(rpcError.message)
          ? 'Нужен код второго фактора — обновите страницу и введите его.'
          : /последнего администратора/.test(rpcError.message)
            ? 'Нельзя снять роль с последнего администратора.'
            : 'Роль не изменилась. Попробуйте ещё раз.',
      );
      return;
    }
    setRefreshKey((key) => key + 1);
  }

  /* Поиск по имени, почте и роли. */
  const needle = query.trim().toLowerCase();
  const filtered = (users ?? []).filter((row) => {
    // Ищем и по почте: она единственная не повторяется у тёзок.
    const haystack = [String(row.name ?? ''), String(row.email ?? ''), ROLE_LABEL[String(row.role)] ?? '']
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });

  return (
    <div>
      {error && (
        <div className="mb-6">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}

      <label className="block">
        <span className="text-sm font-semibold text-ink-800">Поиск</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Имя, почта или роль"
          className="mt-2 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-2 px-4 py-2.5 text-sm outline-none transition-colors duration-150 focus:border-brand-400 focus-visible:ring-2 focus-visible:ring-brand-500"
        />
      </label>

      <Section title={`Участники${users ? ` · ${users.length}` : ''}`}>
        {users === null ? (
          <Skeleton className="h-24 w-full" />
        ) : filtered.length === 0 ? (
          <p className="text-sm text-ink-500">Никого не нашлось.</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {filtered.map((row) => {
              const role = String(row.role);
              const isMe = row.id === me?.id;

              return (
                <li key={row.id} className="flex flex-wrap items-center gap-3 py-3">
                  <Avatar
                    name={String(row.name ?? '')}
                    colorId={row.avatar_color as string | null}
                    photoUrl={avatarPhotoUrl(row.avatar_photo_path as string | null)}
                    size={36}
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink-900">
                      {String(row.name ?? 'Без имени')}
                      {isMe && (
                        <Badge tone="brand" className="ml-2 align-middle">
                          вы
                        </Badge>
                      )}
                    </p>
                    {/*
                      Почта — отдельной строкой и первой после имени:
                      именно она отвечает на вопрос «это точно тот
                      человек?», а роль и класс уже уточняют.
                    */}
                    <p className="truncate text-xs text-ink-500">{String(row.email ?? '')}</p>
                    <p className="text-xs text-ink-400">
                      {ROLE_LABEL[role] ?? role}
                      {row.grade ? ` · ${String(row.grade)} класс` : ''}
                    </p>
                  </div>

                  {/*
                    Свою роль сменить нельзя: администратор, случайно
                    разжаловавший сам себя, теряет доступ к этой же странице
                    и вернуть его сможет только через SQL.
                  */}
                  {isMe ? (
                    <span className="text-xs text-ink-400">свою роль менять нельзя</span>
                  ) : role === 'parent' || role === 'center' ? (
                    <span className="text-xs text-ink-400">{role === 'parent' ? 'связан с ребёнком по коду' : 'роль больше не выдаётся'}</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {ROLES.map((option) => (
                        <button
                          key={option}
                          disabled={busyId === row.id || role === option}
                          onClick={() => setRole(row.id, option)}
                          className={`rounded-[var(--radius-pill)] border px-3 py-1.5 text-xs font-semibold transition-all duration-150 disabled:cursor-default focus-visible:ring-2 focus-visible:ring-brand-500 ${
                            role === option
                              ? 'border-brand-300 bg-brand-50 text-brand-700'
                              : 'border-ink-200 bg-surface text-ink-500 hover:border-brand-200 hover:text-brand-600 disabled:opacity-50'
                          }`}
                        >
                          {ROLE_LABEL[option]}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

export default function AdminUsersPage() {
  const { state } = useStore();

  return (
    <AdminShell adminOnly title="Люди" description="Участники и роли. Учителя и модератора назначает только админ.">
      <Suspense fallback={null}>
        <SchoolAuthGate requireRole="admin" language={state.language}>
          {() => <UsersPanel />}
        </SchoolAuthGate>
      </Suspense>
    </AdminShell>
  );
}
