'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Button, Skeleton } from '@/components/ui';
import { districtFor } from '@/lib/city';
import { pluralRu } from '@/lib/plural';
import {
  LEVEL_TITLES,
  PLACE_TITLES,
  achievementPoints,
  type AchievementLevel,
  type AchievementPlace,
} from '@/lib/portfolio';
import { safeExternalUrl } from '@/lib/safeUrl';
import { createClient } from '@/lib/supabase/client';
import { copy } from '../../city/copy';

type Submission = {
  id: string;
  student_id: string;
  title: string;
  category: string;
  level: AchievementLevel;
  place: AchievementPlace;
  happened_on: string;
  description: string;
  organizer: string | null;
  proof_url: string | null;
  proof_path: string | null;
  created_at: string;
};

type Page = { item: Submission | null; student?: string; count: number };
type Decision = 'approved' | 'rejected';

const date = new Intl.DateTimeFormat('ru-KZ', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Almaty',
});

function proofLink(url: string | null) {
  const href = safeExternalUrl(url);
  if (!href) return null;
  const parsed = new URL(href);
  return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed : null;
}

// Загружаем только открываемую заявку и имя её автора. Файл запрашивается
// отдельно и только при переходе по ссылке, с повторной проверкой роли.
async function readPage(index: number): Promise<Page> {
  const db = createClient();
  const { data, count, error } = await db
    .from('portfolio_achievements')
    .select(
      'id,student_id,title,category,level,place,happened_on,description,organizer,proof_url,proof_path,created_at,status',
      { count: 'exact' },
    )
    .eq('status', 'pending')
    .order('created_at')
    .order('id')
    .range(index, index);
  if (error) throw error;
  const item = data?.[0] as Submission | undefined;
  if (!item) return { count: count ?? 0, item: null };
  const profile = await db.from('profiles').select('name').eq('id', item.student_id).maybeSingle();
  if (profile.error) throw profile.error;
  return { item, student: profile.data?.name, count: count ?? 1 };
}

export function AchievementQueue() {
  const [index, setIndex] = useState(0);
  const [version, setVersion] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    readPage(index)
      .then((result) => {
        if (cancelled) return;
        if (!result.item && index > 0) {
          // Последнюю заявку могли разобрать в другой вкладке.
          setIndex(0);
          return;
        }
        setPage(result);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [index, version]);

  function open(next: number, message = '') {
    setPage(null);
    setLoadFailed(false);
    setIndex(next);
    setNotice(message);
    setVersion((v) => v + 1);
  }

  return (
    <section aria-labelledby="city-queue" className="rounded-[var(--radius-card)] bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-[var(--radius-control)] bg-surface-2 p-2.5 text-gold-ink">
          <Icon name="medal" size={22} />
        </span>
        <h2 id="city-queue" className="mr-auto text-lg font-bold text-ink-900">
          Достижения учеников
          {page && page.count > 0 && (
            <span className="ml-2 rounded-full bg-surface-2 px-2 py-1 text-sm tabular-nums">{page.count}</span>
          )}
        </h2>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => open(0)}>
          Обновить очередь
        </Button>
      </div>
      {notice && (
        <p role="status" className="mt-3 text-sm font-semibold text-ok">
          {notice}
        </p>
      )}
      {loadFailed ? (
        <p role="alert" className="mt-3 text-sm text-hot">
          Не удалось загрузить достижения. Проверьте связь и обновите очередь.
        </p>
      ) : !page ? (
        <Skeleton className="mt-4 h-10 w-full" />
      ) : !page.item ? (
        <p className="mt-3 text-sm text-ink-3">Новых достижений на проверке нет.</p>
      ) : (
        <>
          <ReviewCard
            key={page.item.id}
            item={page.item}
            student={page.student}
            busy={busy}
            setBusy={setBusy}
            onDone={(message) => open(Math.max(0, Math.min(index, page.count - 2)), message)}
          />
          {page.count > 1 && (
            <div className="mt-3 flex items-center justify-center gap-3 border-t border-line pt-3 text-sm tabular-nums">
              <Button
                size="sm"
                variant="secondary"
                aria-label="Предыдущая заявка"
                disabled={busy || index === 0}
                onClick={() => open(index - 1)}
              >
                <Icon name="chevron-left" size={16} />
              </Button>
              {index + 1} из {page.count}
              <Button
                size="sm"
                variant="secondary"
                aria-label="Следующая заявка"
                disabled={busy || index + 1 >= page.count}
                onClick={() => open(index + 1)}
              >
                <Icon name="chevron-right" size={16} />
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ReviewCard({
  item,
  student,
  busy,
  setBusy,
  onDone,
}: {
  item: Submission;
  student?: string;
  busy: boolean;
  setBusy: (value: boolean) => void;
  onDone: (message: string) => void;
}) {
  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const saving = useRef(false);
  const approve = decision === 'approved';
  const district = districtFor(item.category, item.title);
  const points = achievementPoints(item.level, item.place);
  const pointsLabel = points + ' ' + pluralRu(points, 'балл', 'балла', 'баллов');
  const url = proofLink(item.proof_url);
  const hasProof = Boolean(item.proof_path || url);
  const valid = approve ? hasProof : note.trim().length >= 3 && note.trim().length <= 400;

  async function commit() {
    if (!decision || !valid || saving.current) return;
    saving.current = true;
    setBusy(true);
    setProblem('');
    try {
      // Условие pending не даёт второму решению перезаписать первое.
      // Баллы и автора решения устанавливает база.
      const { data, error } = await createClient()
        .from('portfolio_achievements')
        .update({ status: decision, review_note: approve ? null : note.trim() })
        .eq('id', item.id)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        setProblem('Заявка уже рассмотрена или недоступна. Обновите очередь.');
        return;
      }
      window.dispatchEvent(new Event('city-review-complete'));
      onDone(
        approve
          ? 'Достижение подтверждено. Начислено ' + pointsLabel + '.'
          : 'Заявка отклонена. Ученик увидит причину в своих заявках.',
      );
    } catch {
      setProblem('Не удалось сохранить решение. Проверьте соединение и вход с 2FA, затем повторите попытку.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <article className="mt-4 grid items-start gap-4 border-t border-line pt-4 [overflow-wrap:anywhere] lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <p className="text-sm text-ink-3">
          <strong className="text-ink-900">{student || 'Имя ученика недоступно'}</strong>
          {' · Заявка от '}
          {date.format(new Date(item.created_at))}
        </p>
        <h3 className="mt-2 text-xl font-bold leading-snug text-ink-900">{item.title}</h3>
        <p className="mt-1 text-sm text-ink-2">
          {date.format(new Date(item.happened_on))}
          {item.organizer && ' · ' + item.organizer}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[copy.ru.topics[district], LEVEL_TITLES[item.level].ru, PLACE_TITLES[item.place].ru].map((label) => (
            <span
              key={label}
              className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-ink-2"
            >
              {label}
            </span>
          ))}
        </div>
        {item.description && (
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-2">{item.description}</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {item.proof_path && (
            <a
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-surface-2 px-3 text-sm font-semibold hover:underline"
              href={'/api/city/proof/' + encodeURIComponent(item.id)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon name="file" size={17} /> Открыть файл <Icon name="external" size={14} />
            </a>
          )}
          {url && (
            <a
              className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-[var(--radius-control)] bg-surface-2 px-3 py-2 text-sm font-semibold hover:underline"
              href={url.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Icon name="link" size={17} className="shrink-0" />
              <span>{url.host}</span>
              <Icon name="external" size={14} className="shrink-0" />
            </a>
          )}
        </div>
        {!hasProof && <p className="text-sm text-hot">Нет файла или доступной ссылки для проверки.</p>}
      </div>
      <div className="rounded-[var(--radius-control)] bg-surface-2 p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-ink-900">
          <Icon name="building" size={18} /> {copy.ru.sites[district]}
          <span className="ml-auto shrink-0 text-gold-ink">+{pointsLabel}</span>
        </div>
        {!decision ? (
          <>
            <p className="mt-2 text-sm text-ink-2">
              Сверьте имя, дату, уровень и результат с подтверждением ученика.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button disabled={!hasProof} onClick={() => setDecision('approved')}>
                Одобрить
              </Button>
              <Button variant="ghost" onClick={() => setDecision('rejected')}>
                Отклонить
              </Button>
            </div>
          </>
        ) : (
          <div className="mt-3">
            {approve ? (
              <p className="text-sm text-ink-2">
                Подтвердить достижение и начислить {pointsLabel}? Город ученика обновится.
              </p>
            ) : (
              <label className="block text-sm font-semibold text-ink-900">
                Причина отказа для ученика
                <textarea
                  className="mt-2 block w-full rounded-[var(--radius-control)] border border-line bg-surface p-3 text-sm font-normal"
                  rows={3}
                  value={note}
                  disabled={busy}
                  maxLength={400}
                  minLength={3}
                  required
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Укажите, что исправить или приложить"
                />
                <span className="mt-1 block text-xs font-normal text-ink-3">
                  От 3 до 400 символов · {note.trim().length}/400
                </span>
              </label>
            )}
            {problem && (
              <p role="alert" className="mt-2 text-sm text-hot">
                {problem}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant={approve ? 'primary' : 'danger'} loading={busy} disabled={!valid} onClick={commit}>
                {approve ? 'Подтвердить' : 'Отклонить заявку'}
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setDecision(null);
                  setProblem('');
                }}
              >
                Отмена
              </Button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
