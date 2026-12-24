'use client';

/**
 * Путь ученика: пока читают шаги, рядом растёт живой 3D-город.
 *
 * Город стоит на месте, шаги проезжают мимо. У каждого шага свой кусочек сайта:
 * выбор класса, сохранённое событие, напоминание, подтверждённый результат. На
 * широком экране он лежит на городе, на телефоне под текстом шага, чтобы город
 * был виден целиком. Где 3D не запустилось, остаются картинки того же города.
 */

import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CityArt, type CityShot } from '@/components/city/CityArt';
import { LiveCity } from '@/components/city/LiveCity';
import { Icon, type IconName } from '@/components/Icon';
import { Reveal } from '@/components/motion';
import { ButtonLink } from '@/components/ui';
import type { Language } from '@/lib/i18n';
import { SPRING } from '@/lib/motion-config';
import { glue } from '@/lib/typo';
import { useSample } from './sample';
import type { Copy } from './text';
import { useBox } from './useBox';

const SHOTS: CityShot[] = ['grow0', 'grow1', 'grow2', 'grow3'];
/** Что построено к каждому шагу, порядок участков как в lib/city.ts. */
const BUILT = [
  [0, 0, 0, 0, 0, 0, 0, 3],
  [3, 0, 0, 0, 3, 0, 0, 3],
  [3, 3, 0, 3, 3, 0, 0, 3],
  [3, 3, 3, 3, 3, 3, 3, 3],
];
const TURN = [0.39, 0.22, 0.56, 0.39];

export function Journey({ t, lang, cta }: { t: Copy; lang: Language; cta: string | null }) {
  const steps = useRef<HTMLOListElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const box = useBox(frame);
  const [active, setActive] = useState(0);
  // Активен шаг, который дошёл до читаемой части экрана: на телефоне она под городом.
  const { scrollYProgress } = useScroll({ target: steps, offset: ['start 0.66', 'end 0.66'] });
  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    setActive(Math.min(BUILT.length - 1, Math.max(0, Math.floor(value * BUILT.length))));
  });

  return (
    <section className="mx-auto max-w-[1360px] px-4 pb-20 pt-24 sm:px-6 lg:pb-28 lg:pt-32">
      <Reveal>
        <h2 className="max-w-[16ch] font-display text-[clamp(32px,4.6vw,60px)] font-extrabold leading-[1.02] tracking-[-0.035em] text-ink">{t.howTitle}</h2>
      </Reveal>
      <div className="mt-5 grid grid-cols-1 lg:mt-0 lg:grid-cols-[1.35fr_1fr] lg:gap-16">
        {/* На телефоне город прилипает под шапкой, под ним полоса фона: текст уходит за край, а не поверх. */}
        <div className="sticky top-14 z-10 -mx-4 bg-bg px-4 pb-4 pt-3 sm:-mx-6 sm:px-6 lg:static lg:z-auto lg:mx-0 lg:bg-transparent lg:p-0">
          <div className="lg:sticky lg:top-[14vh] lg:mt-12 lg:h-[72vh] lg:max-h-[680px]">
            <div
              ref={frame}
              role="img"
              aria-label={t.cityAlt}
              className="relative isolate h-[min(74vw,40svh)] overflow-hidden rounded-[28px] sm:h-[min(52vw,46svh)] lg:h-full lg:rounded-[36px]"
            >
              {SHOTS.map((shot, index) => (
                <CityArt key={shot} shot={shot} className={`absolute inset-0 -z-10 transition-opacity duration-700 ${index <= active ? 'opacity-100' : 'opacity-0'}`} />
              ))}
              {box && (
                <LiveCity
                  phone
                  tiers={BUILT[active]}
                  // Картинки 1200×800 растянуты на весь блок, город стоит там же.
                  view={{ angle: TURN[active], incline: 0.6, aim: [0, 1.6, 0], unit: Math.max(box.w / 1200, box.h / 800) * 27.32, swing: 0.1 }}
                />
              )}
              {/* Сколько шагов пройдено. */}
              <span aria-hidden className="absolute inset-x-4 bottom-4 flex gap-1.5 lg:inset-x-6 lg:bottom-6">
                {SHOTS.map((shot, index) => (
                  <span key={shot} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/35">
                    <span className={`block h-full origin-left rounded-full bg-white transition-[scale] duration-500 ease-(--ease-out-expo) ${index <= active ? 'scale-x-100' : 'scale-x-0'}`} />
                  </span>
                ))}
              </span>
              <AnimatePresence>
                <motion.div
                  key={active}
                  initial={{ opacity: 0, y: 18, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
                  transition={SPRING}
                  className="absolute left-6 top-6 w-[350px] max-lg:hidden"
                >
                  <Scene step={active} t={t} lang={lang} />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>

        <ol ref={steps} className="flex flex-col pt-2 lg:pt-0">
          {t.steps.map((step, index) => (
            <li key={step.title} className="flex min-h-[38svh] flex-col last:min-h-0 lg:min-h-[52vh] lg:justify-center lg:last:min-h-[52vh]">
              <div className={`transition-opacity duration-500 ${index === active ? '' : 'opacity-35'}`}>
                <h3 className="font-display text-[26px] font-extrabold leading-[1.12] tracking-[-0.03em] text-ink sm:text-[34px]">{step.title}</h3>
                <p className="mt-3 max-w-[40ch] text-[17px] leading-relaxed text-ink-2">{step.text}</p>
                <div aria-hidden className={`mt-4 max-w-[380px] transition duration-500 ease-(--ease-out-expo) lg:hidden ${index <= active ? '' : 'translate-y-4 opacity-0'}`}>
                  <Scene step={index} t={t} lang={lang} />
                </div>
                {index === t.steps.length - 1 && cta && (
                  <ButtonLink href={cta} size="lg" className="mt-6">
                    {t.cityCta}
                    <Icon name="arrow-right" size={18} />
                  </ButtonLink>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Кусочек сайта к шагу. Для программы чтения то же самое сказано в тексте шага. */
function Scene({ step, t, lang }: { step: number; t: Copy; lang: Language }) {
  const sample = useSample(lang, t.sampleTitle);
  if (step === 0)
    return (
      <span className="flex flex-wrap gap-1.5">
        {[t.grade(9), ...t.sampleSubjects].map((label, index) => (
          <span
            key={label}
            className={`aj-pop inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[15px] font-bold shadow-[var(--shadow-2)] ${index ? 'bg-raised text-ink' : 'bg-marker text-on-marker'}`}
            style={{ '--i': index * 2 + 1 } as CSSProperties}
          >
            {label}
          </span>
        ))}
      </span>
    );
  if (step === 1)
    return (
      <Note
        mark={<CityArt shot={sample.shot} sizes="96px" className="h-12 w-[58px] shrink-0 rounded-[14px]" />}
        title={glue(sample.title)}
        text={`${t.until(sample.date)}`}
        end={
          <span className="aj-pop grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold text-[#3a2500]" style={{ '--i': 5 } as CSSProperties}>
            <Icon name="bookmark" size={19} strokeWidth={2.4} className="[&_path]:fill-current" />
          </span>
        }
      />
    );
  if (step === 2) return <Note mark={<Mark icon="bell" />} title={t.notify.title} text={t.notify.text} />;
  return <Note mark={<Mark icon="trophy" />} title={t.grown.title} text={t.grown.text} />;
}

const Mark = ({ icon }: { icon: IconName }) => (
  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gold text-[#3a2500]">
    <Icon name={icon} size={21} />
  </span>
);

function Note({ mark, title, text, end }: { mark: ReactNode; title: string; text: string; end?: ReactNode }) {
  return (
    <span className="flex items-center gap-3 rounded-[22px] bg-raised p-3 shadow-[var(--shadow-2)] lg:p-3.5">
      {mark}
      <span className="min-w-0 flex-1">
        <b className="line-clamp-1 text-[15px] leading-tight text-ink">{title}</b>
        <span className="mt-0.5 line-clamp-2 text-[13.5px] leading-snug text-ink-2">{text}</span>
      </span>
      {end}
    </span>
  );
}
