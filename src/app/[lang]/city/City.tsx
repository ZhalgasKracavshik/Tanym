'use client';

/**
 * Город ученика во весь экран.
 *
 * Сверху — где ты и сколько построено, справа — вид (ночь, названия,
 * снимок), снизу под большим пальцем — действия. Кнопки, которые сейчас
 * не нужны, не показываются: «весь город» появляется, когда камеру увели,
 * а плюс и минус — только с мышью, на телефоне приближают пальцами.
 */

import { AnimatePresence } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CityArt, type CityShot } from '@/components/city/CityArt';
import { Icon } from '@/components/Icon';
import { useResolvedTheme } from '@/components/Switches';
import { RollingNumber } from '@/components/ui/RollingNumber';
import { toast } from '@/components/ui/Toast';
import { cityProgress, SITE_ICONS, type CityEntry } from '@/lib/city';
import { eventDistrict } from '@/lib/cityShot';
import { dateFormat } from '@/lib/dateFormat';
import { eventStatus } from '@/lib/events';
import { haptic } from '@/lib/haptics';
import Link, { useRouter } from '@/lib/navigation';
import { usePublishedEvents } from '@/lib/supabase/events';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import type { Language } from '@/lib/types';
import { useMedia } from '@/lib/useMedia';
import { copy } from './copy';
import { Panel } from './Panel';
import { savePhoto } from './photo';
import type { CityScene } from './scene';
import { Timeline } from './Timeline';
import { Tool } from './Tool';
import { Shore } from './Shore';
import s from './city.module.css';

type Props = {
  owner: string;
  language: Language;
  history: CityEntry[];
  pending: number;
  /** Участок, с которого город открывается; -1 — весь город. */
  start: number;
};

const FUTURE = Array<number>(8).fill(3);
/** Подсказка про жесты показывается один раз на устройстве. */
const HINT_KEY = 'aj-city-hint';

function hintSeen() {
  try {
    return localStorage.getItem(HINT_KEY) !== null;
  } catch {
    return true;
  }
}

// A preserved route must not keep the previous student's view after account switching.
export default function City({ owner, ...props }: Props) {
  const { profile, loading } = useSchoolAuth();
  const router = useRouter();
  const current = profile?.id === owner && profile.role === 'student';
  useEffect(() => {
    if (!loading && !current) router.refresh();
  }, [loading, current, router]);
  useEffect(() => {
    if (!current || !props.pending) return;
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router, current, props.pending]);
  // Пока сессия проверяется, вместо пустой страницы уже видно море.
  return current ? <Island {...props} /> : <Shore />;
}

function Island({ language, history, pending, start }: Omit<Props, 'owner'>) {
  const t = copy[language];
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pins = useRef<(HTMLButtonElement | null)[]>([]);
  const scene = useRef<CityScene | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  // Город открывается в том же времени суток, что и весь сайт.
  const [theme] = useResolvedTheme();
  const [nightChoice, setNight] = useState<boolean | null>(null);
  const night = nightChoice ?? theme === 'dark';
  const [hover, setHover] = useState(-1);
  const [moved, setMoved] = useState(false);
  const [spin, setSpin] = useState(false);
  const [names, setNames] = useState(false);
  const [hint, setHint] = useState(false);
  const [preview, setPreview] = useState(false);
  const [selected, setSelected] = useState(-1);
  const [list, setList] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);
  const touch = useMedia('(pointer: coarse)');
  const events = usePublishedEvents();

  const timeline = step !== null;
  const ready = status === 'ready';
  const fallback = status === 'fallback';
  const panel = list || selected >= 0 || fallback;
  const current = useMemo(() => history.slice(0, step ?? history.length), [history, step]);
  const stats = useMemo(() => cityProgress(current), [current]);
  const initialTiers = useRef(stats.tiers);
  const previous = useRef(stats.tiers);
  const visits = current.length - stats.awards;
  const latest = current.at(-1);
  const format = useMemo(() => {
    const dates = dateFormat(language, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    return (entry: CityEntry) => dates.format(new Date(entry.date));
  }, [language]);
  // У Байтерека своего направления нет: он растёт от всех.
  const entries = selected === 7 || selected < 0 ? current : current.filter((entry) => entry.district === selected);

  const select = useCallback((index: number) => {
    setSpin(false);
    setList(false);
    setSelected(index);
    if (index >= 0) setStep(null);
    scene.current?.select(index);
  }, []);

  const dismissHint = useCallback(() => {
    setHint(false);
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      // Хранилище закрыто: подсказка появится и в следующий раз.
    }
  }, []);

  useEffect(() => {
    const node = canvas.current;
    const box = dialog.current;
    if (!node || !box) return;
    box.showModal();
    // Фокус на самом окне: иначе кнопка «назад» сразу открывается с обводкой
    box.focus();
    let gone = false;
    function failed() {
      if (gone) return;
      scene.current?.dispose();
      scene.current = null;
      setStatus('fallback');
      setPreview(false);
      setStep(null);
    }
    import('./scene')
      .then(({ createScene }) =>
        gone
          ? null
          : createScene(node, select, pins.current, failed, () => setSpin(false), {
              onHover: setHover,
              onMoved: setMoved,
              tiers: initialTiers.current,
            }),
      )
      .then((city) => {
        if (gone) return city?.dispose();
        scene.current = city;
        setStatus('ready');
        setHint(!hintSeen());
        if (start >= 0) select(start);
      })
      .catch(failed);
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
      box.close();
    };
  }, [select, start]);

  useEffect(() => {
    const view = scene.current;
    if (!view || !ready) return;
    const grown = stats.tiers.findIndex((level, i) => level > previous.current[i]);
    const animate = timeline ? (latest?.source === 'portfolio' ? latest.district : -1) : grown;
    view.update(preview ? FUTURE : stats.tiers, preview ? -1 : animate);
    previous.current = stats.tiers;
  }, [ready, stats, preview, latest, timeline]);
  useEffect(() => {
    scene.current?.night(night);
  }, [night, ready]);
  useEffect(() => {
    scene.current?.spin(spin);
  }, [spin, ready]);

  function openList() {
    select(-1);
    setList(true);
    scene.current?.select(-1, true);
  }

  /** Закрывает верхнее: панель, потом историю, потом город будущего. */
  function close() {
    select(-1);
    if (!panel && !timeline) setPreview(false);
    setStep(null);
    dialog.current?.focus();
  }

  async function photo() {
    const city = scene.current;
    if (!city) return;
    haptic(14);
    setFlash((n) => n + 1);
    try {
      const shot = await city.snapshot();
      if (!shot) throw new Error('empty shot');
      if ((await savePhoto(shot, preview ? t.future : t.title)) === 'saved') toast(t.photoSaved, { icon: 'camera' });
    } catch (error) {
      console.error('city photo', error);
      toast.error(t.photoFailed);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!ready || event.altKey || event.ctrlKey || event.metaKey || (event.target as Element).matches('input')) return;
    if (event.key === '+' || event.key === '=') scene.current?.scale(1.24);
    else if (event.key === '-') scene.current?.scale(0.81);
    else if (selected >= 0 && event.key === 'ArrowRight') select((selected + 1) % 8);
    else if (selected >= 0 && event.key === 'ArrowLeft') select((selected + 7) % 8);
  }

  // Открытые события, чей результат построит выбранный район.
  const matching =
    selected >= 0 && selected < 7 && events
      ? events
          .filter((event) => eventDistrict(event) === selected && ['open', 'closing-soon'].includes(eventStatus(event)))
          .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline))
          .slice(0, 3)
      : null;

  const stage = stats.districts === 0 ? 0 : stats.districts < 3 ? 1 : stats.districts < 6 ? 2 : 3;
  const shownHint = ready && hint && !panel && !preview && !timeline;

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label={t.title}
      className={s.city}
      data-night={night || undefined}
      data-ready={ready || undefined}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <CityArt shot={`grow${stage}` as CityShot} sizes="200vw" className={s.backdrop} priority />
      <canvas ref={canvas} className={s.canvas} role="img" aria-label={t.canvas} onPointerDown={hint ? dismissHint : undefined} />
      <div className={s.vignette} />
      {t.sites.map((name, i) => (
        <button
          key={name}
          type="button"
          ref={(node) => {
            pins.current[i] = node;
          }}
          className={s.pin}
          data-nopress
          data-hint={!names || undefined}
          hidden={!ready || panel || (!names && hover !== i)}
          onClick={() => select(i)}
        >
          <Icon name={SITE_ICONS[i]} size={15} />
          {name}
        </button>
      ))}

      <header className={s.header}>
        <div className={s.brand}>
          <Link href="/dashboard" aria-label={t.back} prefetch={false} data-press data-tip={t.back} data-tip-align="start">
            <Icon name="arrow-left" size={21} />
          </Link>
          <div>
            <h1>{preview ? t.future : t.title}</h1>
            {!preview && <p>{t.opened(stats.districts)}</p>}
          </div>
        </div>
        {!preview && (
          <ul className={s.numbers}>
            <li>
              <b>
                <RollingNumber value={stats.districts} />
                /7
              </b>
              {t.openedShort}
            </li>
            <li>
              <b>
                <RollingNumber value={stats.awards} />
              </b>
              {t.awards(stats.awards)}
            </li>
            {visits > 0 && (
              <li>
                <b>
                  <RollingNumber value={visits} />
                </b>
                {t.visits(visits)}
              </li>
            )}
            {pending > 0 && (
              <li>
                <Link href="/city/submit?view=history" prefetch={false} data-press>
                  <b>{pending}</b>
                  {t.pending}
                  <Icon name="arrow-right" size={16} />
                </Link>
              </li>
            )}
          </ul>
        )}
        {ready && (
          <div className={s.tools}>
            <Tool icon={night ? 'sun' : 'moon'} label={night ? t.day : t.night} onClick={() => setNight(!night)} />
            <Tool icon="pin" label={t.names} onClick={() => setNames(!names)} pressed={names} />
            <Tool icon="camera" label={t.photo} onClick={() => void photo()} />
          </div>
        )}
      </header>

      {status === 'loading' && (
        <div className={s.loading} role="status">
          <span aria-hidden className={s.skyline}>
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          {t.loading}
        </div>
      )}

      {(preview || shownHint) && !panel && (
        <div className={s.badge} role="status">
          {preview ? t.futureTip : touch ? t.gestureTouch : t.gestureMouse}
          {!preview && (
            <button type="button" onClick={dismissHint}>
              {t.gotIt}
            </button>
          )}
        </div>
      )}

      {ready && !panel && (
        <div className={s.bottom}>
          <div className={s.strip}>
            {pending > 0 && !preview && !timeline && (
              <Link href="/city/submit?view=history" prefetch={false} data-press className={s.pending}>
                <Icon name="clock" size={17} />
                {pending} {t.pending}
                <Icon name="arrow-right" size={16} />
              </Link>
            )}
            <div className={s.rail}>
              {moved && <Tool icon="fit" label={t.whole} onClick={() => select(-1)} side="left" />}
              <span className={s.zoom}>
                <Tool icon="plus" label={t.zoomIn} onClick={() => scene.current?.scale(1.24)} side="left" />
                <Tool icon="minus" label={t.zoomOut} onClick={() => scene.current?.scale(0.81)} side="left" />
              </span>
              <Tool icon="rotate" label={t.rotate} onClick={() => setSpin(!spin)} pressed={spin} side="left" />
            </div>
          </div>
          {timeline ? (
            <Timeline language={language} history={history} step={step} onStep={setStep} onClose={close} format={format} />
          ) : preview ? (
            <nav className={s.dock} aria-label={t.future} data-single>
              <button type="button" onClick={() => setPreview(false)}>
                <Icon name="arrow-left" size={18} />
                <span>{t.futureBack}</span>
              </button>
            </nav>
          ) : (
            <>
              {!stats.awards && !pending && (
                <div className={s.first}>
                  <b>{t.first}</b>
                  <p>{t.firstHint}</p>
                </div>
              )}
              <nav className={s.dock} aria-label={t.title}>
                <button type="button" onClick={openList}>
                  <Icon name="grid" size={20} />
                  <span>{t.districts}</span>
                </button>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      select(-1);
                      setStep(0);
                    }}
                  >
                    <Icon name="clock" size={20} />
                    <span data-long>{t.history}</span>
                    <span data-short>{t.historyShort}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    select(-1);
                    setPreview(true);
                  }}
                >
                  <Icon name="sparkles" size={20} />
                  <span data-long>{t.future}</span>
                  <span data-short>{t.futureShort}</span>
                </button>
                <Link href="/city/submit" prefetch={false} data-press className={s.action}>
                  <Icon name="plus" size={20} strokeWidth={2.2} />
                  <span data-long>{t.submit}</span>
                  <span data-short>{t.submitShort}</span>
                </Link>
              </nav>
            </>
          )}
        </div>
      )}

      <AnimatePresence>
        {panel && (
          <Panel
            key="panel"
            language={language}
            selected={selected}
            stats={stats}
            entries={entries}
            events={matching}
            fallback={fallback}
            onSelect={(site) => (site < 0 ? openList() : select(site))}
            onClose={close}
            format={format}
          />
        )}
      </AnimatePresence>
      {flash > 0 && <span key={flash} aria-hidden className={s.flash} />}
    </dialog>
  );
}
