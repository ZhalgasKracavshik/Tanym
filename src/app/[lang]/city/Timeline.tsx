'use client';

/**
 * «История города»: здания вырастают по одному, в том порядке, в котором
 * подтверждались достижения. Идёт сама, её можно остановить и перемотать.
 */

import { useEffect, useState, type CSSProperties } from 'react';
import { Icon } from '@/components/Icon';
import type { CityEntry } from '@/lib/city';
import type { Language } from '@/lib/types';
import { copy } from './copy';
import { Tool } from './Tool';
import s from './city.module.css';

/** Сколько смотреть на одно достижение: здание успевает подняться. */
const STEP_MS = 1900;

export function Timeline({
  language,
  history,
  step,
  onStep,
  onClose,
  format,
}: {
  language: Language;
  history: CityEntry[];
  step: number;
  onStep: (step: number) => void;
  onClose: () => void;
  format: (entry: CityEntry) => string;
}) {
  const t = copy[language];
  const last = history.length;
  // При «уменьшить движение» сама не идёт: только ползунком.
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const running = playing && step < last;
  const entry = step > 0 ? history[step - 1] : null;

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => onStep(step + 1), step === 0 ? 900 : STEP_MS);
    return () => window.clearTimeout(timer);
  }, [running, step, onStep]);

  function toggle() {
    if (step >= last) {
      onStep(0);
      setPlaying(true);
    } else setPlaying(!running);
  }

  return (
    <section className={s.timeline} aria-label={t.history}>
      <div className={s.track}>
        <button type="button" className={s.play} onClick={toggle} aria-label={running ? t.pause : step >= last ? t.again : t.play}>
          <Icon key={String(running)} name={running ? 'pause' : step >= last ? 'undo' : 'play'} size={20} className="aj-pop" />
        </button>
        <p key={step} className={s.moment} aria-live="polite">
          <b>{entry ? entry.title : t.start}</b>
          <small>{entry ? `${format(entry)} · ${t.sites[entry.district]}` : t.startHint}</small>
        </p>
        <Tool icon="close" label={t.close} onClick={onClose} side="top" />
      </div>
      <input
        type="range"
        aria-label={t.position}
        aria-valuetext={entry ? entry.title : t.start}
        min={0}
        max={last}
        value={step}
        style={{ '--done': `${(step / last) * 100}%` } as CSSProperties}
        onChange={(event) => {
          setPlaying(false);
          onStep(event.target.valueAsNumber);
        }}
      />
    </section>
  );
}
