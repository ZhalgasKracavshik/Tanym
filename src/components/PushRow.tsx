'use client';

/**
 * «Уведомления на телефон» в настройках: тумблер этого устройства.
 *
 * На iPhone во вкладке Safari вместо тумблера стоят три шага, как добавить
 * сайт на экран «Домой»: без этого уведомлений там не бывает.
 */

import { useEffect, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import { disablePush, enablePush, PUSH_CONFIGURED, pushState, type PushState } from '@/lib/push';
import { Icon } from './Icon';
import { useStore } from './StoreProvider';
import { SwitchRow } from './ui/fields';
import { toast } from './ui/Toast';

const TEXT: Dict<{ title: string; hint: string; denied: string; unsupported: string; install: string; steps: string[]; on: string; failed: string }> = {
  ru: {
    title: 'Уведомления на телефон',
    hint: 'Не больше одного в день, днём: шаг плана на сегодня или последний день регистрации. Включаются отдельно на каждом устройстве.',
    denied: 'Уведомления запрещены в настройках браузера. Разреши их для этого сайта и вернись сюда.',
    unsupported: 'Этот браузер не умеет показывать уведомления. Письма приходят как обычно.',
    install: 'На iPhone и iPad уведомления приходят, если сайт добавлен на экран «Домой»:',
    steps: ['Нажми «Поделиться» в Safari', 'Выбери «На экран „Домой“»', 'Открой AltynJol с этого экрана и вернись сюда'],
    on: 'Уведомления включены',
    failed: 'Не получилось включить. Проверь связь и попробуй ещё раз.',
  },
  kk: {
    title: 'Телефонға хабарландыру',
    hint: 'Күніне бірден артық емес, күндіз: жоспардың бүгінгі қадамы не тіркелудің соңғы күні. Әр құрылғыда бөлек қосылады.',
    denied: 'Хабарландыруларға браузер баптауында тыйым салынған. Осы сайтқа рұқсат беріп, қайта кел.',
    unsupported: 'Бұл браузер хабарландыру көрсете алмайды. Хаттар бұрынғыдай келеді.',
    install: 'iPhone мен iPad-та хабарландыру сайт «Басты экранға» қосылғанда ғана келеді:',
    steps: ['Safari-де «Бөлісу» түймесін бас', '«Басты экранға» дегенді таңда', 'AltynJol-ды сол экраннан ашып, осында қайта кел'],
    on: 'Хабарландырулар қосылды',
    failed: 'Қосу мүмкін болмады. Байланысты тексеріп, қайталап көр.',
  },
  en: {
    title: 'Phone notifications',
    hint: 'At most one a day, in the daytime: today’s step of your plan or the last day to register. Each device is switched on separately.',
    denied: 'Notifications are blocked in your browser settings. Allow them for this site and come back.',
    unsupported: 'This browser cannot show notifications. Emails arrive as usual.',
    install: 'On iPhone and iPad notifications work once the site is on your Home Screen:',
    steps: ['Tap Share in Safari', 'Choose “Add to Home Screen”', 'Open AltynJol from there and come back here'],
    on: 'Notifications are on',
    failed: 'Could not switch them on. Check your connection and try again.',
  },
};

export function PushRow() {
  const { language } = useStore().state;
  const t = TEXT[language];
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!PUSH_CONFIGURED) return;
    let cancelled = false;
    const read = () => void pushState().then((next) => !cancelled && setState(next));
    read();
    // Разрешение меняют в настройках браузера: вернулся на вкладку, и строка уже верная.
    window.addEventListener('focus', read);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', read);
    };
  }, []);

  if (!PUSH_CONFIGURED || !state) return null;

  if (state === 'install') {
    return (
      <div className="flex items-start gap-4 py-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-ink-3">
          <Icon name="phone" size={19} />
        </span>
        <div className="min-w-0 flex-1 text-sm leading-snug text-ink-3">
          <p className="text-[15px] font-bold text-ink">{t.title}</p>
          <p className="mt-0.5 text-pretty">{t.install}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink-2">
            {t.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </div>
    );
  }

  async function change(on: boolean) {
    setBusy(true);
    if (on) {
      const result = await enablePush(language);
      setState(result === 'failed' ? 'off' : result);
      if (result === 'on') toast(t.on, { icon: 'bell' });
      if (result === 'failed') toast.error(t.failed);
    } else {
      await disablePush();
      setState('off');
    }
    setBusy(false);
  }

  return (
    <SwitchRow
      icon="bell"
      label={t.title}
      hint={state === 'denied' ? t.denied : state === 'unsupported' ? t.unsupported : t.hint}
      checked={state === 'on'}
      onChange={(on) => void change(on)}
      disabled={busy || state === 'denied' || state === 'unsupported'}
    />
  );
}
