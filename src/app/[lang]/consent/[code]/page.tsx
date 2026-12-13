'use client';

/**
 * Согласие родителя: /consent/<код>.
 *
 * Ребёнок пересылает ссылку маме или папе. Аккаунт родителю не нужен:
 * он читает, что именно мы храним, пишет своё имя и подтверждает.
 * consent_preview и confirm_consent открыты гостю; код одноразовый и живёт неделю.
 */

import Link from '@/lib/navigation';
import { use, useEffect, useState } from 'react';
import { confirmConsent, fetchConsentPreview, type ConsentPreview } from '@/lib/supabase/schools';
import { describeSchoolError, isSchoolCode, normalizeSchoolCode } from '@/lib/schools';
import { Icon } from '@/components/Icon';
import { Button, EmptyState, Skeleton } from '@/components/ui';

export default function ConsentPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = use(params);
  const code = normalizeSchoolCode(rawCode);
  const [preview, setPreview] = useState<ConsentPreview | null | undefined>(isSchoolCode(code) ? undefined : null);
  const [name, setName] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!isSchoolCode(code)) return;
    let cancelled = false;
    fetchConsentPreview(code).then((result) => {
      if (!cancelled) setPreview(result);
    });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (preview === undefined) {
    return (
      <Frame>
        <Skeleton className="h-72 w-full" />
      </Frame>
    );
  }

  if (preview === null) {
    return (
      <Frame>
        <EmptyState
          icon="lock"
          title="Ссылка не работает"
          description="Она действует неделю и только один раз. Попросите ребёнка прислать новую: она в приложении, на странице «Мой путь»."
        />
      </Frame>
    );
  }

  if (done || preview.confirmed) {
    return (
      <Frame>
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-ok-soft text-ok">
            <Icon name="check" size={22} />
          </span>
          <h1 className="mt-3 text-lg font-bold text-ink-900">Спасибо, согласие записано</h1>
          <p className="mt-1 text-sm text-ink-3">
            {preview.childName} увидит это в приложении. Отозвать согласие можно в любой момент: напишите нам, и мы удалим аккаунт.
          </p>
        </div>
      </Frame>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!agree) {
      setError('Отметьте согласие.');
      return;
    }
    setBusy(true);
    const result = await confirmConsent(code, name);
    setBusy(false);
    if (!result.ok) {
      setError(describeSchoolError(result.error));
      return;
    }
    setDone(true);
  }

  const who = [preview.childName, preview.grade ? `${preview.grade} класс` : null, preview.schoolName].filter(Boolean).join(', ');

  return (
    <Frame>
      <form onSubmit={submit} className="rounded-[var(--radius-card)] border border-line bg-surface p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-3">Согласие родителя</p>
        <h1 className="mt-1 text-xl font-bold tracking-[-0.01em] text-ink-900">{who}</h1>
        <p className="mt-2 text-sm text-ink-2">
          Ваш ребёнок пользуется AltynJol: это афиша олимпиад, конкурсов и курсов с напоминаниями о дедлайнах. Пользоваться бесплатно.
        </p>

        <div className="mt-4 rounded-xl bg-surface-2 p-4 text-sm text-ink-2">
          <p className="font-semibold text-ink-900">Что мы храним</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>имя, почту, класс и школу, если ребёнок в неё вступил;</li>
            <li>какие события он сохранил и куда подал заявку;</li>
            <li>ответы на задания архива, если он их решает.</li>
          </ul>
          <p className="mt-3">
            Учителя школы видят только числа по классам и рекомендации, которые сами дали. Данные не продаём и не показываем рекламу.
          </p>
        </div>

        <label className="mt-5 block text-sm font-semibold text-ink-900" htmlFor="parent-name">
          Ваше имя
        </label>
        <input
          id="parent-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          autoComplete="name"
          placeholder="Например, Айгуль Серикова"
          className="mt-1.5 h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] text-ink-900 outline-none focus:border-brand"
        />

        <label className="mt-4 flex items-start gap-3 text-sm text-ink-2">
          <input type="checkbox" checked={agree} onChange={(event) => setAgree(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-brand)]" />
          <span>
            Я родитель или законный представитель и согласен(на) на обработку этих данных ребёнка. <Link href="/privacy" className="underline">Политика конфиденциальности</Link>
          </span>
        </label>

        {error && <p className="mt-3 text-sm font-semibold text-hot">{error}</p>}
        <Button type="submit" loading={busy} className="mt-5 w-full">
          Подтвердить
        </Button>
      </form>
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">{children}</div>;
}
