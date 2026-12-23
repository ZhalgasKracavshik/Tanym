'use client';

import { dateFormat as localDate } from '@/lib/dateFormat';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import Link, { useRouter } from '@/lib/navigation';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { CITY_CATEGORIES, cityProgress, type CityEntry } from '@/lib/city';
import type { Language } from '@/lib/types';
import type { CityScene } from './scene';
import { copy } from './copy';
import { usePublishedEvents } from '@/lib/supabase/events';
import { eventDistrict } from '@/lib/cityShot';
import { eventStatus, formatEventDate } from '@/lib/events';
import { useResolvedTheme } from '@/components/Switches';
import s from './city.module.css';

type Props = { owner: string; language: Language; history: CityEntry[]; pending: number };
const icons: IconName[] = ['cap', 'star', 'code', 'palette', 'trophy', 'biology', 'heart', 'building'];
const future = Array<number>(8).fill(3);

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
  return current ? <Island {...props} /> : null;
}

function Island({ language, history, pending }: Omit<Props, 'owner'>) {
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
  const events = usePublishedEvents();
  const [spin, setSpin] = useState(false);
  const [labels, setLabels] = useState(false);
  const [preview, setPreview] = useState(false);
  const [selected, setSelected] = useState(-1);
  const [list, setList] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const timeline = step !== null;
  const ready = status === 'ready';
  const fallback = status === 'fallback';
  const panel = list || selected >= 0 || fallback;
  const current = useMemo(() => history.slice(0, step ?? history.length), [history, step]);
  const stats = useMemo(() => cityProgress(current), [current]);
  const initialTiers = useRef(stats.tiers);
  const previous = useRef(stats.tiers);
  const dateFormat = useMemo(
    () => localDate(language, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
    [language],
  );
  const format = (entry: CityEntry) => dateFormat.format(new Date(entry.date));
  const entries = selected === 7 || selected < 0 ? current : current.filter((r) => r.district === selected);
  const latest = current.at(-1);

  const select = useCallback((index: number) => {
    setSpin(false);
    setList(false);
    setSelected(index);
    if (index >= 0) setStep(null);
    scene.current?.select(index);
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
              tiers: initialTiers.current,
            }),
      )
      .then((city) => {
        if (gone) return city?.dispose();
        scene.current = city;
        setStatus('ready');
      })
      .catch(failed);
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
      box.close();
    };
  }, [select]);

  useEffect(() => {
    const view = scene.current;
    if (!view || !ready) return;
    const grown = stats.tiers.findIndex((level, i) => level > previous.current[i]);
    const animate = timeline ? (latest?.source === 'portfolio' ? latest.district : -1) : grown;
    view.update(preview ? future : stats.tiers, preview ? -1 : animate);
    previous.current = stats.tiers;
  }, [ready, stats, preview, latest, timeline]);
  useEffect(() => {
    scene.current?.night(night);
  }, [night, ready]);
  useEffect(() => {
    scene.current?.spin(spin);
  }, [spin, ready]);

  function close() {
    select(-1);
    if (!panel && !timeline) setPreview(false);
    setStep(null);
  }

  // Открытые события, чей результат построит выбранный район.
  const matching =
    selected >= 0 && selected < 7 && events
      ? events
          .filter((event) => eventDistrict(event) === selected && ['open', 'closing-soon'].includes(eventStatus(event)))
          .sort((a, b) => a.registrationDeadline.localeCompare(b.registrationDeadline))
          .slice(0, 3)
      : null;

  const category = CITY_CATEGORIES[selected];
  const submit = (
    <Link
      href={category ? '/city/submit?category=' + category : '/city/submit'}
      prefetch={false}
      className={s.action}
    >
      <Icon name="plus" size={16} />
      {t.submit}
    </Link>
  );

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label={t.title}
      className={s.city}
      data-night={night || undefined}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <canvas ref={canvas} className={s.canvas} aria-label={t.drag} />
      <div className={s.vignette} />
      {t.sites.map((name, i) => (
        <button
          key={name}
          ref={(node) => {
            pins.current[i] = node;
          }}
          className={s.pin}
          data-hint={!labels || undefined}
          hidden={!ready || panel || (!labels && hover !== i)}
          onClick={() => select(i)}
          aria-label={name}
        >
          <Icon name={icons[i]} size={15} />
          <span>{name}</span>
        </button>
      ))}
      <header className={s.header}>
        <div className={s.brand}>
          <Link href="/dashboard" aria-label={t.back} title={t.back} prefetch={false}>
            <Icon name="arrow-left" size={21} />
          </Link>
          <div>
            <h1>{preview ? t.preview : t.title}</h1>
          </div>
        </div>
        {!preview && (
          <div className={s.numbers}>
            {[
              [t.district, stats.districts + '/7'],
              [t.awards, stats.awards],
              [t.self, current.length - stats.awards],
            ].map(([label, n]) => (
              <div key={label}>
                <b>{n}</b>
                <span>{label}</span>
              </div>
            ))}
          </div>
        )}
        {ready && (
          <div className={s.tools}>
            <Tool
              name={night ? 'sun' : 'moon'}
              label={night ? t.day : t.night}
              action={() => setNight(!night)}
              pressed={night}
            />
            <Tool name={'pin'} label={t.labels} action={() => setLabels(!labels)} pressed={labels} />
            <Tool name={'camera'} label={t.photo} action={() => scene.current?.snapshot()} />
          </div>
        )}
      </header>
      {status === 'loading' && (
        <div className={s.loading} role="status">
          {t.loading}
        </div>
      )}
      {ready && !panel && (
        <>
          <div className={s.zoom}>
            <Tool name={'plus'} label={t.zoomIn} action={() => scene.current?.scale(1.24)} />
            <Tool name={'minus'} label={t.zoomOut} action={() => scene.current?.scale(0.81)} />
            <Tool name={'crosshair'} label={t.reset} action={() => select(-1)} />
            <Tool name={'compass'} label={t.rotate} action={() => setSpin(!spin)} pressed={spin} />
          </div>
          {preview && <p className={s.badge}>{t.previewTip}</p>}
          <footer className={s.footer}>
            {timeline ? (
              <div className={s.timeline}>
                <div>
                  <b>{latest ? latest.title : t.start}</b>
                  <Tool name={'close'} label={t.close} action={close} />
                </div>
                <input
                  aria-label={t.replay}
                  type="range"
                  min={0}
                  max={history.length}
                  value={step}
                  onChange={(e) => setStep(e.target.valueAsNumber)}
                />
                <span>
                  {latest && `${format(latest)} · `}
                  {step} / {history.length}
                </span>
              </div>
            ) : (
              <>
                {(!stats.awards || pending > 0) && !preview && (
                  <div className={s.first}>
                    <div>
                      {pending ? (
                        <Link href="/city/submit#history" prefetch={false}>
                          {t.pending} · {pending} <Icon name="arrow-right" size={16} />
                        </Link>
                      ) : (
                        <>
                          <b>{t.first}</b>
                          <p>{t.hint}</p>
                        </>
                      )}
                    </div>
                  </div>
                )}
                <nav className={s.nav} aria-label={t.title}>
                  {!preview && submit}
                  <button onClick={() => setList(true)}>
                    <Icon name="grid" size={18} />
                    {t.district}
                  </button>
                  {history.length > 0 && !preview && (
                    <button
                      onClick={() => {
                        select(-1);
                        setStep(0);
                      }}
                    >
                      <Icon name="clock" size={18} />
                      {t.replay}
                    </button>
                  )}
                  <button
                    className={preview ? s.primary : undefined}
                    onClick={() => {
                      select(-1);
                      setPreview(!preview);
                    }}
                  >
                    <Icon name={preview ? 'building' : 'sparkles'} size={18} />
                    {preview ? t.title : t.preview}
                  </button>
                </nav>
              </>
            )}
          </footer>
        </>
      )}
      {panel && (
        <aside className={fallback ? s.fallback : s.panel} key={selected} aria-label={t.district}>
          <div className={s.row}>
            {selected >= 0 ? (
              <button
                onClick={() => {
                  select(-1);
                  setList(true);
                }}
              >
                <Icon name="chevron-left" size={16} />
                {t.district}
              </button>
            ) : (
              <small>{t.title}</small>
            )}
            {!fallback && <Tool name="close" label={t.close} action={close} />}
          </div>
          {fallback && <p role="status">{t.unavailable}</p>}
          {selected < 0 ? (
            <>
              <h2>{t.district}</h2>
              <div className={s.grid}>
                {t.sites.map((name, i) => (
                  <button key={name} onClick={() => select(i)}>
                    <Icon name={icons[i]} size={18} />
                    <div>
                      {name}
                      <small>{t.topics[i]}</small>
                    </div>
                    <span>{stats.tiers[i]}/3</span>
                  </button>
                ))}
              </div>
              {!stats.awards && <p>{t.hint}</p>}
            </>
          ) : (
            <>
              <h2>{t.sites[selected]}</h2>
              <strong>
                {t.topics[selected]} · {t.level} {stats.tiers[selected]}/3
              </strong>
              <div className={s.level}>
                {[1, 2, 3].map((n) => (
                  <i key={n} data-lit={stats.tiers[selected] >= n} />
                ))}
              </div>
              <p>{selected === 7 ? t.tower : t.rule}</p>
              {selected === 7 && (
                <b>
                  {stats.points} {t.points}
                </b>
              )}
              {!entries.length && <p>{t.empty}</p>}
            </>
          )}
          {submit}
          {matching && (
            <>
              <h3>{t.find}</h3>
              {matching.length ? (
                <div className={s.events}>
                  {matching.map((event) => (
                    <Link key={event.id} href={'/events/' + event.id} prefetch={false}>
                      <span>
                        <b>{event.title}</b>
                        <small>{formatEventDate(event.registrationDeadline, language)}</small>
                      </span>
                      <Icon name="arrow-right" size={17} />
                    </Link>
                  ))}
                </div>
              ) : (
                <p>
                  {t.findEmpty}{' '}
                  <Link href="/events" prefetch={false} className={s.link}>
                    {t.findAll}
                  </Link>
                </p>
              )}
            </>
          )}
          {entries.length > 0 && (
            <>
              <h3>{t.entry}</h3>
              <ol>
                {entries
                  .slice()
                  .reverse()
                  .map((r, i) => (
                    <li key={i}>
                      <small>
                        {format(r)} ·{' '}
                        {r.source === 'portfolio' ? t.verified + ' · +' + r.points + ' ' + t.points : t.personal}
                      </small>
                      <b>{r.title}</b>
                    </li>
                  ))}
              </ol>
            </>
          )}
        </aside>
      )}
    </dialog>
  );
}

function Tool({
  name,
  label,
  action,
  pressed,
}: {
  name: IconName | 'minus';
  label: string;
  action: () => void;
  pressed?: boolean;
}) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} onClick={action}>
      {name === 'minus' ? <span aria-hidden="true">−</span> : <Icon name={name} size={20} />}
    </button>
  );
}
