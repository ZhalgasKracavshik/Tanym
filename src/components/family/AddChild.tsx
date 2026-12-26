'use client';

/**
 * Добавить ребёнка: код по клеточкам и просьба прислать его.
 *
 * Проверка идёт сразу после восьмого знака, нажимать кнопку не обязательно.
 * Кода ещё нет — ребёнку уходит сообщение со ссылкой прямо туда, где код
 * создаётся: объяснять дорогу по настройкам не нужно.
 */

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Button, ButtonLink } from '@/components/ui';
import { CodeField } from '@/components/ui/CodeField';
import { revealFirstError } from '@/components/ui/fields';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import { celebrate } from '@/lib/celebrate';
import { haptic } from '@/lib/haptics';
import { useLang, type Dict } from '@/lib/i18n';
import { useLocale, useRouter, useSearchParams } from '@/lib/navigation';
import { SITE_URL } from '@/lib/site';
import { redeemParentInvite } from '@/lib/supabase/family';
import { describeRoleError, normalizeParentCode, readPendingParentCode, writePendingParentCode } from '@/lib/supabase/roleErrors';

const TEXT: Dict<{
  title: string;
  text: string;
  code: string;
  hint: string;
  short: string;
  submit: string;
  ask: string;
  message: (url: string) => string;
  added: (name: string) => string;
}> = {
  ru: {
    title: 'Добавить ребёнка',
    text: 'Ребёнок открывает «Настройки», раздел «Семья», создаёт код и отправляет его вам.',
    code: 'Код от ребёнка',
    hint: 'Код действует сутки и подходит один раз.',
    short: 'В коде восемь знаков, например 7FAF FC61.',
    submit: 'Связать аккаунты',
    ask: 'Попросить код в WhatsApp',
    message: (url) => `Создай, пожалуйста, код для родителя в AltynJol и пришли мне: ${url}`,
    added: (name) => `${name}: события и сроки теперь видны вам`,
  },
  kk: {
    title: 'Бала қосу',
    text: 'Бала «Баптаулар» ішіндегі «Отбасы» бөлімін ашып, код жасайды да, сізге жібереді.',
    code: 'Баладан алған код',
    hint: 'Код бір тәулік жарамды және бір рет қолданылады.',
    short: 'Кодта сегіз таңба болады, мысалы 7FAF FC61.',
    submit: 'Аккаунттарды байланыстыру',
    ask: 'Кодты WhatsApp-та сұрау',
    message: (url) => `AltynJol-да ата-анаға арналған код жасап, маған жіберші: ${url}`,
    added: (name) => `${name}: іс-шаралары мен мерзімдері енді сізге көрінеді`,
  },
  en: {
    title: 'Add a child',
    text: 'Your child opens Settings, section Family, creates a code and sends it to you.',
    code: 'Code from your child',
    hint: 'The code is valid for 24 hours and works once.',
    short: 'The code has eight characters, for example 7FAF FC61.',
    submit: 'Link accounts',
    ask: 'Ask for a code on WhatsApp',
    message: (url) => `Please create a parent code on AltynJol and send it to me: ${url}`,
    added: (name) => `${name}: you can now see their events and deadlines`,
  },
};

/** Пауза, чтобы клетки успели позеленеть до того, как окно закроется. */
const DONE_MS = 700;

export function AddChildForm({ code: given = '', onAdded }: { /** Код из ссылки ребёнка. */ code?: string; onAdded: () => void }) {
  const lang = useLang();
  const locale = useLocale();
  const t = TEXT[lang];
  const [code, setCode] = useState(given);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<'idle' | 'busy' | 'done'>('idle');
  const form = useRef<HTMLFormElement>(null);

  async function link(value: string) {
    if (stage !== 'idle') return;
    if (value.length !== 8) {
      setError(t.short);
      revealFirstError(form.current ?? undefined);
      return;
    }
    setStage('busy');
    const result = await redeemParentInvite(value);
    if (!result.ok) {
      setStage('idle');
      setError(describeRoleError(result.error, lang));
      revealFirstError(form.current ?? undefined);
      return;
    }
    haptic();
    setStage('done');
    void celebrate(form.current);
    window.setTimeout(() => {
      toast(t.added(result.childName || t.title), { icon: 'users' });
      onAdded();
    }, DONE_MS);
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void link(code);
      }}
    >
      <CodeField
        label={t.code}
        hint={t.hint}
        value={code}
        onChange={(next) => {
          setCode(next);
          setError(null);
        }}
        onComplete={(value) => void link(value)}
        clean={normalizeParentCode}
        error={error}
        done={stage === 'done'}
        readOnly={stage !== 'idle'}
        enterKeyHint="done"
      />
      <Button type="submit" size="lg" loading={stage === 'busy'} done={stage === 'done'} className="mt-5 w-full">
        {t.submit}
      </Button>
      <ButtonLink external variant="ghost" size="lg" className="mt-2 w-full" href={`https://wa.me/?text=${encodeURIComponent(t.message(`${SITE_URL}/${locale}/settings/family`))}`}>
        <Icon name="whatsapp" size={20} />
        {t.ask}
      </ButtonLink>
    </form>
  );
}

export function AddChildSheet({ open, code, onClose, onAdded }: { open: boolean; code?: string; onClose: () => void; onAdded: () => void }) {
  const t = TEXT[useLang()];
  return (
    <Sheet open={open} onClose={onClose} title={t.title} description={t.text}>
      <AddChildForm code={code} onAdded={onAdded} />
    </Sheet>
  );
}

/** Детей ещё нет: то же самое, но прямо на странице. */
export function AddFirstChild({ title, code, onAdded }: { title: string; code?: string; onAdded: () => void }) {
  const t = TEXT[useLang()];
  return (
    <section className="mx-auto max-w-[520px] rounded-[28px] bg-surface p-5 sm:p-8">
      <h2 className="text-balance text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">{title}</h2>
      <p className="mb-6 mt-2 text-pretty text-[15px] leading-snug text-ink-2">{t.text}</p>
      <AddChildForm code={code} onAdded={onAdded} />
    </section>
  );
}

/**
 * Окно открывается и само: «?add» из меню «Ещё», «#code=…» из ссылки ребёнка
 * (часть после «#» не попадает на сервер и в журналы) или код, набранный на
 * регистрации перед входом в уже готовый аккаунт. Адрес сразу чистим: код
 * одноразовый, а «?add» иначе открывал бы окно при возврате.
 */
export function useAddChildLink(open: (code: string) => void) {
  const router = useRouter();
  const asked = useSearchParams().get('add') !== null;
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    if (!asked) return;
    latest.current('');
    router.replace('/family', { scroll: false });
  }, [asked, router]);
  useEffect(() => {
    const take = () => {
      const { hash, pathname, search } = window.location;
      const code = new URLSearchParams(hash.slice(1)).get('code');
      if (!code) return false;
      window.history.replaceState(window.history.state, '', pathname + search);
      latest.current(normalizeParentCode(code).slice(0, 8));
      return true;
    };
    const waiting = readPendingParentCode();
    writePendingParentCode(null);
    if (!take() && waiting) latest.current(waiting);
    // Ссылку открыли в той же вкладке: страница не перезагружается.
    window.addEventListener('hashchange', take);
    return () => window.removeEventListener('hashchange', take);
  }, []);
}
