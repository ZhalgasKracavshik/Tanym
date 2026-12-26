'use client';

/**
 * Школы ещё нет: войти по коду или подключить свою.
 *
 * Код проверяется на месте. Раньше опечатка уводила на отдельную страницу
 * «ссылка не работает», и набирать приходилось заново.
 */

import { useRef, useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { Button } from '@/components/ui';
import { CodeField } from '@/components/ui/CodeField';
import { TextField, revealFirstError } from '@/components/ui/fields';
import { toast } from '@/components/ui/Toast';
import { celebrate } from '@/lib/celebrate';
import { useLang, type Dict } from '@/lib/i18n';
import { startNav } from '@/lib/navPending';
import { useRouter } from '@/lib/navigation';
import { describeSchoolError, isSchoolCode, normalizeSchoolCode } from '@/lib/schools';
import { createSchool, fetchSchoolPreview } from '@/lib/supabase/schools';

const TEXT: Dict<{
  codeTitle: Record<'student' | 'teacher', string>;
  codeText: Record<'student' | 'teacher', string>;
  code: string;
  codeShort: string;
  find: string;
  createTitle: string;
  createText: string;
  name: string;
  namePlaceholder: string;
  city: string;
  cityPlaceholder: string;
  create: string;
  created: string;
}> = {
  ru: {
    codeTitle: { student: 'Есть код от учителя?', teacher: 'Коллега уже подключил школу?' },
    codeText: {
      student: 'Введи его или вставь ссылку целиком. Дальше останется выбрать класс.',
      teacher: 'Введите учительский код или вставьте ссылку. Владелец школы подтвердит вас.',
    },
    code: 'Код школы',
    codeShort: 'В коде восемь букв и цифр, например ABCD EFGH.',
    find: 'Найти школу',
    createTitle: 'Подключить свою школу',
    createText: 'Это минута. Вы получите ссылку и QR-код для чатов классов, а ученики сами выберут свой класс: списки собирать не нужно.',
    name: 'Название школы',
    namePlaceholder: 'Школа-лицей № 5',
    city: 'Город или село',
    cityPlaceholder: 'Атырау',
    create: 'Подключить школу',
    created: 'Школа подключена. Теперь пригласите учеников',
  },
  kk: {
    codeTitle: { student: 'Мұғалім код берді ме?', teacher: 'Әріптесіңіз мектепті қосып қойды ма?' },
    codeText: {
      student: 'Кодты енгіз немесе сілтемені толық қой. Содан кейін тек сыныбыңды таңдайсың.',
      teacher: 'Мұғалімдерге арналған кодты енгізіңіз немесе сілтемені қойыңыз. Мектеп иесі сізді растайды.',
    },
    code: 'Мектеп коды',
    codeShort: 'Кодта сегіз әріп пен сан болады, мысалы ABCD EFGH.',
    find: 'Мектепті табу',
    createTitle: 'Өз мектебіңізді қосу',
    createText: 'Бір минут кетеді. Сынып чаттарына арналған сілтеме мен QR-код аласыз, оқушылар сыныбын өздері таңдайды: тізім жинаудың қажеті жоқ.',
    name: 'Мектеп атауы',
    namePlaceholder: '№ 5 мектеп-лицей',
    city: 'Қала не ауыл',
    cityPlaceholder: 'Атырау',
    create: 'Мектепті қосу',
    created: 'Мектеп қосылды. Енді оқушыларды шақырыңыз',
  },
  en: {
    codeTitle: { student: 'Got a code from your teacher?', teacher: 'Has a colleague already connected the school?' },
    codeText: {
      student: 'Type it in or paste the whole link. After that you only pick your class.',
      teacher: 'Type the teacher code or paste the link. The school owner will confirm you.',
    },
    code: 'School code',
    codeShort: 'The code has eight letters and digits, for example ABCD EFGH.',
    find: 'Find the school',
    createTitle: 'Connect your school',
    createText: 'It takes a minute. You get a link and a QR code for class chats, and students pick their class themselves: no lists to collect.',
    name: 'School name',
    namePlaceholder: 'School-lyceum No. 5',
    city: 'City or village',
    cityPlaceholder: 'Atyrau',
    create: 'Connect the school',
    created: 'The school is connected. Now invite your students',
  },
};

const heading = 'text-balance text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[24px]';

export function JoinByCode({ teacher, className = '' }: { teacher: boolean; className?: string }) {
  const lang = useLang();
  const t = TEXT[lang];
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const who = teacher ? 'teacher' : 'student';

  async function find(code: string) {
    const refuse = (message: string) => {
      setBusy(false);
      setError(message);
      revealFirstError(form.current ?? undefined);
    };
    if (busy) return;
    if (!isSchoolCode(code)) return refuse(t.codeShort);
    setBusy(true);
    const preview = await fetchSchoolPreview(code);
    if (preview === 'failed') return refuse(describeSchoolError(undefined, lang));
    if (!preview) return refuse(describeSchoolError('invite_invalid', lang));
    // Кольцо на кнопке крутится до самого перехода.
    startNav(`/s/${code}`);
    router.push(`/s/${code}`);
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void find(value);
      }}
      className={`rounded-[28px] bg-surface p-5 sm:p-7 ${className}`}
    >
      <h2 className={heading}>{t.codeTitle[who]}</h2>
      <p className="mt-2 max-w-[46ch] text-pretty text-[15px] leading-snug text-ink-2">{t.codeText[who]}</p>
      <CodeField
        className="mt-5"
        label={t.code}
        value={value}
        onChange={(next) => {
          setValue(next);
          setError(null);
        }}
        onComplete={(code) => void find(code)}
        clean={normalizeSchoolCode}
        error={error}
        enterKeyHint="go"
      />
      <Button type="submit" size="lg" variant={teacher ? 'secondary' : 'primary'} loading={busy} className="mt-4 w-full sm:w-auto">
        {t.find}
      </Button>
    </form>
  );
}

export function CreateSchool({ onDone, className = '' }: { onDone: () => void; className?: string }) {
  const lang = useLang();
  const t = TEXT[lang];
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const nameError = checked && name.trim().length < 3 ? describeSchoolError('bad_name', lang) : null;

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChecked(true);
    if (name.trim().length < 3) {
      revealFirstError(event.currentTarget);
      return;
    }
    setBusy(true);
    const result = await createSchool(name.trim(), city.trim());
    setBusy(false);
    if (!result.ok) {
      toast.error(describeSchoolError(result.error, lang));
      return;
    }
    void celebrate(button.current);
    toast(t.created, { icon: 'school' });
    onDone();
  }

  return (
    <form noValidate onSubmit={(event) => void create(event)} className={`rounded-[28px] bg-surface p-5 sm:p-7 ${className}`}>
      <h2 className={heading}>{t.createTitle}</h2>
      <p className="mt-2 max-w-[52ch] text-pretty text-[15px] leading-snug text-ink-2">{t.createText}</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <TextField label={t.name} value={name} onChange={setName} error={nameError} placeholder={t.namePlaceholder} maxLength={160} autoComplete="organization" enterKeyHint="next" />
        <TextField label={t.city} optional value={city} onChange={setCity} placeholder={t.cityPlaceholder} maxLength={80} autoComplete="address-level2" enterKeyHint="done" />
      </div>
      <Button ref={button} type="submit" size="lg" loading={busy} className="mt-5 w-full sm:w-auto">
        <Icon name="school" size={20} />
        {t.create}
      </Button>
    </form>
  );
}
