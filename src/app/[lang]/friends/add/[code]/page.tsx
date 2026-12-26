'use client';

/**
 * Ссылка-приглашение: /friends/add/<код>.
 *
 * Код ведёт на страницу ученика с кнопкой «Добавить в друзья», даже если он
 * скрыт из поиска: код и есть его разрешение. Гостя прокси сначала отправит
 * на вход и вернёт сюда же.
 */

import { use, useEffect, useState } from 'react';
import { LoadFailed } from '@/components/LoadFailed';
import { useStore } from '@/components/StoreProvider';
import { ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import type { Dict } from '@/lib/i18n';
import { useRouter } from '@/lib/navigation';
import { studentByCode } from '@/lib/supabase/friends';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

const TEXT: Dict<{ broken: string; brokenText: string; toFriends: string; role: string; roleText: string; home: string }> = {
  ru: {
    broken: 'Ссылка не работает',
    brokenText: 'Возможно, её скопировали не полностью. Попроси прислать ещё раз.',
    toFriends: 'К друзьям',
    role: 'Дружат только ученики',
    roleText: 'Эта ссылка приглашает ученика в друзья. Она откроется, если войти как ученик.',
    home: 'На главную',
  },
  kk: {
    broken: 'Сілтеме жұмыс істемейді',
    brokenText: 'Ол толық көшірілмеген болуы мүмкін. Қайта жіберуін сұра.',
    toFriends: 'Достарға',
    role: 'Тек оқушылар дос бола алады',
    roleText: 'Бұл сілтеме оқушыны достыққа шақырады. Оқушы ретінде кірсе ашылады.',
    home: 'Басты бетке',
  },
  en: {
    broken: 'This link does not work',
    brokenText: 'It may have been copied only in part. Ask for it again.',
    toFriends: 'To friends',
    role: 'Friends are for students',
    roleText: 'This link invites a student to be friends. It opens when you log in as a student.',
    home: 'To the home page',
  },
};

export default function FriendInvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { state } = useStore();
  const t = TEXT[state.language];
  const router = useRouter();
  const { profile, loading } = useSchoolAuth();
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const isStudent = profile?.role === 'student';

  useEffect(() => {
    if (!isStudent) return;
    let cancelled = false;
    void studentByCode(code).then((id) => {
      if (cancelled) return;
      if (id === 'failed') setProblem('failed');
      else if (id) router.replace(id === profile?.id ? '/friends' : `/u/${id}?code=${encodeURIComponent(code)}`);
      else setProblem('missing');
    });
    return () => {
      cancelled = true;
    };
  }, [code, isStudent, profile?.id, router, attempt]);

  if (loading || (isStudent && !problem)) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-3 pt-15 sm:px-6 lg:py-6 lg:pt-18">
        <Skeleton className="h-[300px] rounded-[28px]" />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      {problem === 'failed' ? (
        <LoadFailed
          as="h1"
          onRetry={() => {
            setProblem(null);
            setAttempt((value) => value + 1);
          }}
        />
      ) : (
        <EmptyState
          as="h1"
          icon="users"
          title={isStudent ? t.broken : t.role}
          description={isStudent ? t.brokenText : t.roleText}
          action={<ButtonLink href={isStudent ? '/friends' : '/dashboard'}>{isStudent ? t.toFriends : t.home}</ButtonLink>}
        />
      )}
    </div>
  );
}
