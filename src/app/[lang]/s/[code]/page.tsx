'use client';

/**
 * Ссылка школы: /s/<код>. Её вешают QR-плакатом и кидают в чат класса.
 *
 * Гость видит название школы ещё до входа (school_preview открыт anon) и
 * идёт на регистрацию; код ждёт в браузере, и после онбординга «Мой путь»
 * предложит закончить присоединение. Вошедший ученик выбирает класс и
 * присоединяется одним нажатием; учитель по учительской ссылке ждёт
 * подтверждения владельца школы.
 */

import Link from '@/lib/navigation';
import { use, useEffect, useState } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { fetchSchoolPreview, joinSchool, useMySchool, type SchoolPreview } from '@/lib/supabase/schools';
import {
  classLabel,
  describeSchoolError,
  isSchoolCode,
  normalizeSchoolCode,
  writePendingSchoolCode,
} from '@/lib/schools';
import { pluralRu } from '@/lib/plural';
import { ClassPicker, type ClassChoice } from '@/components/school/ClassPicker';
import { Icon } from '@/components/Icon';
import { Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';

export default function SchoolInvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = use(params);
  const code = normalizeSchoolCode(rawCode);
  const { profile, isSignedIn, loading, refresh } = useSchoolAuth();
  const { school: mine, reload } = useMySchool();
  const [preview, setPreview] = useState<SchoolPreview | null | undefined>(isSchoolCode(code) ? undefined : null);
  const [choice, setChoice] = useState<ClassChoice>({ grade: profile?.grade ?? null, letter: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<'active' | 'pending' | null>(null);

  useEffect(() => {
    if (!isSchoolCode(code)) return;
    let cancelled = false;
    fetchSchoolPreview(code).then((result) => {
      if (cancelled) return;
      setPreview(result);
      // Гость или ещё не прошедший онбординг: код ждёт в браузере.
      if (result) writePendingSchoolCode(code);
    });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (preview === undefined || loading) {
    return (
      <Frame>
        <Skeleton className="h-56 w-full" />
      </Frame>
    );
  }

  if (preview === null) {
    return (
      <Frame>
        <EmptyState
          icon="school"
          title="Ссылка не работает"
          description="Её перевыпустили или скопировали не полностью. Попросите у учителя новую."
          action={<ButtonLink href="/events" variant="secondary">Открыть афишу</ButtonLink>}
        />
      </Frame>
    );
  }

  const forTeachers = preview.kind === 'teacher';
  const next = encodeURIComponent(`/s/${code}`);
  const alreadyHere = mine && mine.schoolId === preview.schoolId && (forTeachers ? mine.role !== 'student' : mine.role === 'student');

  async function join() {
    setError(null);
    if (!forTeachers && (choice.grade == null || choice.letter === undefined)) {
      setError(choice.grade == null ? 'Выберите класс.' : describeSchoolError('bad_letter'));
      return;
    }
    setBusy(true);
    const result = forTeachers ? await joinSchool(code) : await joinSchool(code, choice.grade!, choice.letter ?? null);
    setBusy(false);
    if (!result.ok) {
      setError(describeSchoolError(result.error));
      return;
    }
    writePendingSchoolCode(null);
    setJoined(result.status);
    reload();
    void refresh(true);
  }

  let body: React.ReactNode;
  if (joined) {
    body = (
      <div className="text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-ok-soft text-ok">
          <Icon name="check" size={22} />
        </span>
        <h2 className="mt-3 text-lg font-bold text-ink-900">
          {joined === 'pending' ? 'Заявка отправлена' : forTeachers ? 'Вы учитель этой школы' : 'Готово, вы в школе'}
        </h2>
        <p className="mt-1 text-sm text-ink-3">
          {joined === 'pending'
            ? 'Владелец школы подтвердит её одним нажатием. Пока можно пользоваться афишей как обычно.'
            : forTeachers
              ? 'Ссылку для учеников найдёте в настройках, раздел «Школа».'
              : `Класс ${classLabel(choice.grade, choice.letter ?? null)}. Изменить его можно в настройках.`}
        </p>
        <ButtonLink href={forTeachers ? '/settings/school' : '/dashboard'} className="mt-5 w-full">
          {forTeachers ? 'Открыть раздел «Школа»' : 'На «Мой путь»'}
        </ButtonLink>
      </div>
    );
  } else if (!isSignedIn) {
    body = (
      <div className="space-y-2">
        <ButtonLink href={`/register?next=${next}`} className="w-full">
          Зарегистрироваться
        </ButtonLink>
        <ButtonLink href={`/login?next=${next}`} variant="secondary" className="w-full">
          У меня уже есть аккаунт
        </ButtonLink>
        <p className="pt-1 text-center text-xs text-ink-3">
          {forTeachers ? 'После входа владелец школы подтвердит вас.' : 'После входа выберете свой класс, и всё.'}
        </p>
      </div>
    );
  } else if (!profile || profile.role === 'parent' || profile.role === 'center') {
    body = (
      <p className="text-sm text-ink-2">
        {profile?.role === 'parent'
          ? 'Это ссылка для учеников и учителей. Родитель подключается кодом от ребёнка.'
          : 'Сначала закончите регистрацию: после неё мы вернём вас к этой школе.'}
      </p>
    );
  } else if (alreadyHere) {
    body = (
      <div>
        <p className="text-sm text-ink-2">
          {mine.role === 'student'
            ? `Вы уже в этой школе, класс ${classLabel(mine.grade, mine.classLetter)}.`
            : mine.status === 'pending'
              ? 'Заявка уже отправлена, ждём подтверждения владельца.'
              : 'Вы уже учитель этой школы.'}
        </p>
        <ButtonLink href="/settings/school" variant="secondary" className="mt-4 w-full">
          Настройки школы
        </ButtonLink>
      </div>
    );
  } else if (!forTeachers && profile.role !== 'student') {
    body = <p className="text-sm text-ink-2">{describeSchoolError('students_only')}</p>;
  } else {
    body = (
      <div>
        {mine && (
          <p className="mb-4 rounded-xl bg-surface-2 p-3 text-xs text-ink-2">
            Сейчас вы в школе «{mine.name}». {forTeachers ? '' : 'Присоединившись, перейдёте в новую.'}
          </p>
        )}
        {!forTeachers && <ClassPicker value={choice} onChange={setChoice} />}
        {forTeachers && (
          <p className="text-sm text-ink-2">
            Вы присоединитесь как учитель. Сможете рекомендовать классу олимпиады и видеть, кто подал заявку.
          </p>
        )}
        {error && <p className="mt-3 text-sm font-semibold text-hot">{error}</p>}
        <Button type="button" onClick={join} loading={busy} className="mt-5 w-full">
          {forTeachers ? 'Присоединиться как учитель' : 'Присоединиться'}
        </Button>
      </div>
    );
  }

  return (
    <Frame>
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-3">
          {forTeachers ? 'Приглашение для учителя' : 'Приглашение в школу'}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-[-0.01em] text-ink-900">{preview.name}</h1>
        <p className="mt-1 text-sm text-ink-3">
          {[preview.city, preview.students > 0 ? `уже ${preview.students} ${pluralRu(preview.students, 'ученик', 'ученика', 'учеников')}` : null].filter(Boolean).join(' · ')}
        </p>
        <div className="mt-5 border-t border-line pt-5">{body}</div>
      </div>
      <p className="mt-4 text-center text-xs text-ink-3">
        Учителя школы увидят, что вы в ней и в каком классе. Ответы в архиве и переписка остаются только вашими. <Link href="/privacy" className="underline">Подробнее</Link>
      </p>
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">{children}</div>;
}
