'use client';

/**
 * Ссылка-приглашение: /friends/add/<код>.
 *
 * Код ведёт на профиль ученика с кнопкой «Добавить в друзья» — даже если он
 * скрыт из поиска (код и есть его разрешение). Гостя прокси сначала
 * отправит на вход и вернёт сюда же.
 */

import { use, useEffect, useState } from 'react';
import { useRouter } from '@/lib/navigation';
import { studentByCode } from '@/lib/supabase/friends';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { EmptyState, Skeleton } from '@/components/ui';

export default function FriendInvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const { profile, loading } = useSchoolAuth();
  const [missing, setMissing] = useState(false);
  const isStudent = profile?.role === 'student';

  useEffect(() => {
    if (!isStudent) return;
    let cancelled = false;
    studentByCode(code).then((id) => {
      if (cancelled) return;
      if (id) router.replace(id === profile?.id ? '/friends' : `/u/${id}?code=${encodeURIComponent(code)}`);
      else setMissing(true);
    });
    return () => {
      cancelled = true;
    };
  }, [code, isStudent, profile?.id, router]);

  if (loading || (isStudent && !missing)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <EmptyState
        icon="users"
        title={isStudent ? 'Ссылка не работает' : 'Друзья — для учеников'}
        description={isStudent ? 'Возможно, её скопировали не полностью. Попроси прислать ещё раз.' : 'Добавлять друзей могут только ученики.'}
      />
    </div>
  );
}
