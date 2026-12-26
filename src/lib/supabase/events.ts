'use client';

/**
 * Реальные события афиши из Supabase — общий код для /events и /dashboard
 * (виджет «ближайшая запись»). Раньше оба места читали захардкоженный
 * data/events.ts; после переноса афиши в базу id событий стали настоящими
 * UUID, и дашборд без этого хука искал бы событие по старому статическому
 * id, которого в базе уже нет.
 */

import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createClient } from './client';
import { useSchoolAuth } from './useSchoolAuth';
import { useStore } from '@/components/StoreProvider';
import { toast } from '@/components/ui/Toast';
import { haptic } from '@/lib/haptics';
import { usePathname } from '@/lib/navigation';
import type { Dict } from '@/lib/i18n';
import type { EventType, SchoolEvent } from '@/lib/events';
import { addDaysIso, almatyDateIso } from '@/lib/date';

export interface PublishedEventRow {
  id: string;
  type: EventType;
  title: string;
  organizer: string;
  description: string;
  starts_at: string;
  registration_deadline: string;
  location: string;
  online: boolean;
  grades: number[];
  subject_id: string | null;
  prize: string | null;
  free: boolean;
  cover_path: string | null;
  cover_paths: string[] | null;
  registration_url: string | null;
  created_at?: string;
  verified_at?: string | null;
  source_url?: string | null;
}

export function rowToEvent(row: PublishedEventRow): SchoolEvent {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    organizer: row.organizer,
    description: row.description,
    startsAt: row.starts_at,
    registrationDeadline: row.registration_deadline,
    location: row.location,
    online: row.online,
    grades: row.grades as SchoolEvent['grades'],
    subjectId: row.subject_id ?? undefined,
    prize: row.prize ?? undefined,
    free: row.free,
    registrationUrl: row.registration_url,
    createdAt: row.created_at,
    verifiedAt: row.verified_at ?? null,
    sourceUrl: row.source_url ?? null,
    /*
      cover_path остаётся как запасной источник: колонка была одиночной,
      и у событий, опубликованных до перехода на галерею, ссылка лежит
      именно там. Терять их из-за смены схемы незачем.
    */
    coverUrls: (row.cover_paths?.length ? row.cover_paths : [row.cover_path].filter(Boolean) as string[])
      .map((path) => createClient().storage.from('card-covers').getPublicUrl(path).data.publicUrl),
  };
}

/*
  Общий снимок афиши на вкладку. Афишу одновременно читают шапка, поиск,
  кабинет и сама страница: без общего снимка каждая делала свой запрос, а при
  возврате на страницу список снова собирался из пустоты. Снимок живёт минуту,
  старый показывается сразу и обновляется в фоне. На сервере не заполняется
  (запрос уходит только из эффекта), поэтому между пользователями не делится.
*/
const FRESH_MS = 60_000;
let snapshot: { at: number; events: SchoolEvent[] } | null = null;
let inflight: Promise<SchoolEvent[]> | null = null;
/** Последняя загрузка не удалась и показать нечего: пустая афиша и «нет связи» — разные экраны. */
let failed = false;

function loadPublishedEvents(force: boolean): Promise<SchoolEvent[]> {
  if (!force && snapshot && Date.now() - snapshot.at < FRESH_MS) return Promise.resolve(snapshot.events);
  if (inflight && !force) return inflight;
  /*
    Явный фильтр по статусу, хотя RLS и так прячет чужие заявки: автору
    и админу политика отдаёт ещё и неодобренное, а в общей афише его
    быть не должно. Заявки на проверке видны в /admin/moderation.
  */
  const request: Promise<SchoolEvent[]> = Promise.resolve(
    createClient()
      .from('published_events')
      .select('*')
      .eq('status', 'approved')
      /*
        Прошедшие старше полугода не грузим: PostgREST отдаёт максимум 1000
        строк, и при сортировке по сроку первыми отрезались бы как раз новые.
      */
      .gte('starts_at', addDaysIso(almatyDateIso(), -180))
      .order('registration_deadline', { ascending: true }),
  )
    .then(({ data, error }) => {
      // Сбой сети не стирает уже показанный список и не запоминается как «пусто».
      failed = Boolean(error) && !snapshot;
      if (error) {
        console.error('Афиша не загрузилась:', error.message);
        return snapshot?.events ?? [];
      }
      const events = (data ?? []).map(rowToEvent);
      snapshot = { at: Date.now(), events };
      return events;
    })
    .finally(() => {
      if (inflight === request) inflight = null;
    });
  inflight = request;
  return request;
}

/** Афиша изменилась: снимок обновится при следующем показе, а удалённого события в нём уже нет. */
export function eventsChanged(removedId?: string) {
  if (snapshot) snapshot = { at: 0, events: snapshot.events.filter((event) => event.id !== removedId) };
}

export function usePublishedEvents(refreshKey = 0, enabled = true) {
  return usePublishedEventsState(refreshKey, enabled).events;
}

/** Афиша вместе с состоянием загрузки: для страниц, где пустоту нельзя путать со сбоем сети. */
export function usePublishedEventsState(refreshKey = 0, enabled = true) {
  const [events, setEvents] = useState<SchoolEvent[] | null>(() => snapshot?.events ?? null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void loadPublishedEvents(refreshKey > 0 || attempt > 0).then((list) => {
      if (cancelled) return;
      setEvents(list);
      setError(failed);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey, attempt, enabled]);

  const retry = useCallback(() => {
    setEvents(null);
    setError(false);
    setAttempt((value) => value + 1);
  }, []);
  useRetryOnline(error, retry);

  return { events, error, retry };
}

/** Связь вернулась: повторяем сами, «Попробовать снова» нажимать не нужно. */
function useRetryOnline(failed: boolean, retry: () => void) {
  useEffect(() => {
    if (!failed) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [failed, retry]);
}

/**
 * «Мои события» — сохранённые учеником события, таблица event_saves.
 *
 * Источник правды — база. В браузере (state.eventRegistrations) лежит только
 * то, что гость попросил напомнить до входа: при первой загрузке после входа
 * эти события переезжают в базу и стираются из хранилища.
 *
 * ids === null — ещё грузим (или гость): кнопку сохранения не показываем,
 * чем показать её не в том состоянии. Список не пришёл — то же самое, и
 * error говорит странице, что пустоту нельзя выдавать за «ничего нет».
 */
/**
 * Статус сохранённого события: сохранил → подал заявку → участвовал.
 * Первый шаг новой логики достижений (docs/achievements-and-progress.md).
 */
export type SaveStatus = 'saved' | 'applied' | 'participated';

const SAVE_TEXT: Dict<{ saved: string; removed: string; undo: string; failed: string }> = {
  ru: {
    saved: 'Сохранено. Напомним за неделю и за день до срока',
    removed: 'Убрано из моих событий',
    undo: 'Вернуть',
    failed: 'Не получилось сохранить. Проверьте связь и попробуйте ещё раз.',
  },
  kk: {
    saved: 'Сақталды. Мерзімнен бір апта және бір күн бұрын еске саламыз',
    removed: 'Менің іс-шараларымнан алынды',
    undo: 'Қайтару',
    failed: 'Сақтау мүмкін болмады. Байланысты тексеріп, қайталап көріңіз.',
  },
  en: {
    saved: 'Saved. We will remind you a week and a day before the deadline',
    removed: 'Removed from my events',
    undo: 'Undo',
    failed: 'Could not save. Check your connection and try again.',
  },
};

function useSavedEventsState() {
  const { profile } = useSchoolAuth();
  const { state, hydrated, clearEventRegistrations } = useStore();
  const text = SAVE_TEXT[state.language];
  const userId = profile?.id ?? null;
  const leaving = /^\/(login|register)$/.test(usePathname());
  const [loaded, setLoaded] = useState<{
    userId: string;
    ids: Set<string>;
    statuses: Map<string, SaveStatus>;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Нужны один раз, при загрузке, поэтому ссылкой: новая отметка гостя её не повторяет.
  const waiting = useRef(state.eventRegistrations);
  const savedText = useRef(text.saved);
  useEffect(() => {
    waiting.current = state.eventRegistrations;
    savedText.current = text.saved;
  }, [state.eventRegistrations, text]);

  useEffect(() => {
    // Хранилище браузера читается после первого кадра: раньше него переносить нечего.
    // Со страницы входа браузер сразу уходит дальше: там о сохранённом и скажем.
    if (!userId || !hydrated || leaving) return;
    const supabase = createClient();
    let cancelled = false;

    async function load() {
      const ids = waiting.current.slice(-20);
      if (ids.length > 0) {
        // По одному: событие, которое успели снять, не помешает остальным.
        const results = await Promise.all(
          ids.map((eventId) =>
            supabase.from('event_saves').upsert({ user_id: userId, event_id: eventId }, { onConflict: 'user_id,event_id', ignoreDuplicates: true }),
          ),
        );
        // Отказ базы приходит с кодом. Без кода — не было связи: повторим при следующем открытии.
        if (results.every(({ error }) => !error || error.code)) clearEventRegistrations();
        if (!cancelled && results.some(({ error }) => !error)) toast(savedText.current, { icon: 'bell' });
      }

      /*
        select('*'), а не перечисление колонок: статус появился миграцией
        pilot_event_sources_applications_reminders, и до её применения
        запрос с явным status упал бы целиком — вместе со списком сохранённых.
      */
      /*
        Только свои: родителю политика отдаёт ещё и сохранения детей
        (страница /family), и без фильтра они стали бы его «Моими событиями».
      */
      const { data, error } = await supabase.from('event_saves').select('*').eq('user_id', userId!);
      if (cancelled) return;
      setFailed(Boolean(error));
      if (error) {
        console.error('event_saves:', error.message);
        return;
      }
      const rows = data as { event_id: string; status?: SaveStatus }[];
      setLoaded({
        userId: userId!,
        ids: new Set(rows.map((row) => row.event_id)),
        statuses: new Map(rows.map((row) => [row.event_id, row.status ?? 'saved'])),
      });
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [userId, hydrated, leaving, attempt, clearEventRegistrations]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((value) => value + 1);
  }, []);
  useRetryOnline(failed, retry);

  const ids = loaded && loaded.userId === userId ? loaded.ids : null;
  const statuses = loaded && loaded.userId === userId ? loaded.statuses : null;

  /** Меняет отметку на экране сразу; status undefined — события в списке нет. */
  const place = useCallback((eventId: string, status: SaveStatus | undefined) => {
    setLoaded((current) => {
      if (!current) return current;
      const nextIds = new Set(current.ids);
      const nextStatuses = new Map(current.statuses);
      if (status) {
        nextIds.add(eventId);
        nextStatuses.set(eventId, status);
      } else {
        nextIds.delete(eventId);
        nextStatuses.delete(eventId);
      }
      return { ...current, ids: nextIds, statuses: nextStatuses };
    });
  }, []);

  /**
   * Переключает сохранение. Состояние меняется сразу, запрос идёт следом;
   * при отказе базы отметка откатывается, иначе кнопка врала бы. Убранное
   * можно вернуть из уведомления, вместе со статусом заявки.
   */
  const toggle = useCallback(
    async (eventId: string) => {
      if (!userId || !ids) return;
      const supabase = createClient();
      const previous = ids.has(eventId) ? (statuses?.get(eventId) ?? 'saved') : undefined;

      if (!previous) {
        place(eventId, 'saved');
        haptic();
        const { error } = await supabase.from('event_saves').insert({ user_id: userId, event_id: eventId });
        if (error) {
          place(eventId, undefined);
          toast.error(text.failed);
          return;
        }
        toast(text.saved, { icon: 'bell' });
        return;
      }

      place(eventId, undefined);
      const { error } = await supabase.from('event_saves').delete().eq('event_id', eventId).eq('user_id', userId);
      if (error) {
        place(eventId, previous);
        toast.error(text.failed);
        return;
      }
      toast.info(text.removed, {
        icon: 'bookmark',
        action: {
          label: text.undo,
          onClick: async () => {
            place(eventId, previous);
            const back = await supabase.from('event_saves').insert({ user_id: userId, event_id: eventId });
            // Новая строка в базе всегда «сохранено»: прежний статус дописываем вторым шагом.
            const status =
              !back.error && previous !== 'saved'
                ? await supabase
                    .from('event_saves')
                    .update({ status: previous, status_changed_at: new Date().toISOString() })
                    .eq('event_id', eventId)
                    .eq('user_id', userId)
                : { error: null };
            if (back.error) place(eventId, undefined);
            else if (status.error) place(eventId, 'saved');
            if (back.error || status.error) toast.error(text.failed);
          },
        },
      });
    },
    [userId, ids, statuses, place, text],
  );

  /**
   * Меняет статус события («Я подал заявку»). Как и toggle — сразу на
   * экране, с откатом, если база отказала. Ещё не сохранённое сначала
   * сохраняет: отметить заявку можно одним нажатием.
   */
  const setStatus = useCallback(
    async (eventId: string, status: SaveStatus) => {
      if (!userId || !ids) return;
      const supabase = createClient();
      const previous = ids.has(eventId) ? (statuses?.get(eventId) ?? 'saved') : undefined;
      place(eventId, status);
      if (!previous) {
        const { error } = await supabase.from('event_saves').insert({ user_id: userId, event_id: eventId });
        if (error) {
          place(eventId, undefined);
          toast.error(text.failed);
          return;
        }
        if (status === 'saved') return;
      }
      const { error } = await supabase
        .from('event_saves')
        .update({ status, status_changed_at: new Date().toISOString() })
        .eq('event_id', eventId)
        .eq('user_id', userId);
      if (error) {
        place(eventId, previous ?? 'saved');
        toast.error(text.failed);
      }
    },
    [userId, ids, statuses, place, text],
  );

  return { ids, statuses, toggle, setStatus, error: failed && ids === null, retry };
}

type SavedEvents = ReturnType<typeof useSavedEventsState>;

const SavedEventsContext = createContext<SavedEvents | null>(null);

/**
 * Одно состояние «Моих событий» на всё приложение (src/app/layout.tsx).
 *
 * Раньше каждый компонент вызывал хук сам и держал свою копию: меню
 * профиля в шапке грузило список один раз и до перезагрузки показывало
 * «ничего не сохранено», хотя на странице события звезда уже горела.
 */
export function SavedEventsProvider({ children }: { children: ReactNode }) {
  const value = useSavedEventsState();
  return createElement(SavedEventsContext.Provider, { value }, children);
}

export function useSavedEvents(): SavedEvents {
  const value = useContext(SavedEventsContext);
  if (!value) throw new Error('useSavedEvents: нет SavedEventsProvider выше по дереву');
  return value;
}
