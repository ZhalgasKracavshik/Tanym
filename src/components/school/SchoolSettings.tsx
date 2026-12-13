'use client';

/**
 * Страница «Школа» (/school).
 *
 * Сверху визитка школы с главным действием — позвать учеников. Рядом
 * живой QR-код: его можно показать с телефона прямо на уроке или
 * распечатать плакатом. Ниже — цифры по классам, рекомендации и ссылки.
 *
 * Ученику: в какой он школе и классе, сменить класс, выйти, ввести код.
 * Учителю: создать школу или войти по учительской ссылке, ссылка для учеников.
 * Владельцу: обе ссылки (копировать, отправить в WhatsApp, перевыпустить),
 * «доверять учительской ссылке» и заявки учителей.
 *
 * Платформа работает и без школы — это сказано прямо, чтобы ученик не думал,
 * что без кода ему чего-то не хватает.
 */

import Link, { useRouter } from '@/lib/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import {
  createSchool,
  fetchSchoolTeachers,
  leaveSchool,
  reviewSchoolTeacher,
  rotateSchoolInvite,
  setMyClass,
  setSchoolTrust,
  useMySchool,
  type MySchool,
  type SchoolTeacher,
} from '@/lib/supabase/schools';
import {
  classLabel,
  describeSchoolError,
  formatSchoolCode,
  isSchoolCode,
  normalizeSchoolCode,
  schoolInviteUrl,
} from '@/lib/schools';
import { pluralRu } from '@/lib/plural';
import { isStaff } from '@/lib/roles';
import QRCode from 'qrcode';
import { Icon } from '@/components/Icon';
import { Aurora } from '@/components/ui/Aurora';
import { Button, Skeleton } from '@/components/ui';
import { ClassPicker, type ClassChoice } from './ClassPicker';
import { SchoolSummary } from './SchoolSummary';

const noSubscribe = () => () => {};

/* Карточка — ступень поверхности, без рамки (docs/design.md). */
const card = 'rounded-[var(--radius-card)] bg-surface';
const input =
  'min-h-11 w-full rounded-[var(--radius-control)] border border-transparent bg-surface-2 px-3 text-sm text-ink-900 placeholder:text-ink-3 focus:border-ink-3 focus:outline-none';
/** Старое имя: раздел настроек «Школа» теперь ведёт сюда же. */
export function SchoolSettings() {
  return <SchoolHub />;
}

export function SchoolHub() {
  const { profile, refresh } = useSchoolAuth();
  const { school, reload } = useMySchool();

  if (school === undefined || !profile) return <Skeleton className="h-48 w-full" />;

  const canCreate = profile.role === 'teacher' || isStaff(profile.role);
  const after = () => {
    reload();
    void refresh(true);
  };

  if (!school) {
    return (
      <div className="grid gap-3 md:grid-cols-2">
        <JoinByCode teacher={profile.role !== 'student'} />
        {canCreate ? (
          <CreateSchool onDone={after} />
        ) : (
          <p className={`${card} p-5 text-sm leading-relaxed text-ink-3`}>
            Вы учитель и хотите подключить свою школу? Напишите администратору AltynJol: он отметит вас учителем, и здесь появится
            «Создать школу». Это нужно один раз на школу, коллег вы потом подключите сами.
          </p>
        )}
      </div>
    );
  }

  const staffSide = school.role !== 'student';
  const owner = school.role === 'owner';

  return (
    <div className="space-y-3">
      {school.role === 'student' && !school.studentCode ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <SchoolHero school={school} />
          <MyClass school={school} onDone={after} />
        </div>
      ) : (
        <SchoolHero school={school} />
      )}

      {staffSide && school.status === 'pending' && (
        <p className={`${card} p-4 text-sm text-ink-2`}>
          Заявка ждёт подтверждения владельца школы. Как только он нажмёт «Подтвердить», здесь появится ссылка для учеников.
        </p>
      )}
      {staffSide && school.status === 'active' && <SchoolSummary owner={owner} />}

      {school.studentCode && (
        <InvitePanel
          key={`${school.studentCode}-${school.teacherCode ?? ''}`}
          studentCode={school.studentCode}
          teacherCode={owner ? school.teacherCode : null}
          owner={owner}
          onDone={after}
        />
      )}
      {owner && school.teacherCode && <Teachers school={school} onDone={after} />}
      {school.role === 'student' && school.studentCode && <MyClass school={school} onDone={after} />}
      <Leave school={school} onDone={after} />
    </div>
  );
}

/** Визитка школы: единственный градиент на странице. */
function SchoolHero({ school }: { school: MySchool }) {
  const roleText = { student: 'Вы ученик', teacher: 'Вы учитель', owner: 'Вы владелец' }[school.role];
  const staffSide = school.role !== 'student';
  return (
    <section className="relative isolate flex min-h-[220px] flex-col justify-end overflow-hidden rounded-[var(--radius-card)] p-5 text-white sm:p-6">
      <Aurora />
      <div className="flex flex-1 flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
      <span className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-white/15 backdrop-blur-sm">
        <Icon name="school" size={20} />
      </span>
      <h1 className="mt-4 break-words text-[30px] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[40px]">{school.name}</h1>
      <p className="mt-1 text-sm font-medium text-white/80">
        {[school.city, roleText, school.role === 'student' ? classLabel(school.grade, school.classLetter) : null].filter(Boolean).join(' · ')}
      </p>
      </div>
      {staffSide && (
        <div className="flex gap-8 lg:gap-10">
          <div>
            <p className="text-[44px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{school.students}</p>
            <p className="mt-1 text-[13px] font-semibold text-white/75">{pluralRu(school.students, 'ученик', 'ученика', 'учеников')}</p>
          </div>
          <div>
            <p className="text-[44px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{school.teachers}</p>
            <p className="mt-1 text-[13px] font-semibold text-white/75">{pluralRu(school.teachers, 'учитель', 'учителя', 'учителей')}</p>
          </div>
          {school.pendingTeachers ? (
            <div>
              <p className="text-[44px] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-[#ffd60a]">{school.pendingTeachers}</p>
              <p className="mt-1 text-[13px] font-semibold text-white/75">ждут подтверждения</p>
            </div>
          ) : null}
        </div>
      )}
      </div>
    </section>
  );
}

function MyClass({ school, onDone }: { school: MySchool; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<ClassChoice>({ grade: school.grade, letter: school.classLetter });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (choice.grade == null || choice.letter === undefined) {
      setError(describeSchoolError(choice.grade == null ? 'bad_grade' : 'bad_letter'));
      return;
    }
    setBusy(true);
    setError(null);
    const result = await setMyClass(choice.grade, choice.letter);
    setBusy(false);
    if (!result.ok) {
      setError(describeSchoolError(result.error));
      return;
    }
    setEditing(false);
    onDone();
  }

  return (
    <div className={`${card} p-5`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[17px] font-bold text-ink-900">Класс</p>
          <p className="text-xs text-ink-3">По нему учитель рекомендует олимпиады, а афиша подбирает события.</p>
        </div>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="shrink-0 text-sm font-semibold text-brand-ink hover:underline">
            {classLabel(school.grade, school.classLetter)} · изменить
          </button>
        )}
      </div>
      {editing && (
        <div className="mt-4">
          <ClassPicker value={choice} onChange={setChoice} />
          {error && <p className="mt-3 text-sm font-semibold text-hot">{error}</p>}
          <div className="mt-4 flex gap-2">
            <Button type="button" onClick={save} loading={busy}>
              Сохранить
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
              Отмена
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function JoinByCode({ teacher }: { teacher: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  function go() {
    const code = normalizeSchoolCode(value);
    if (!isSchoolCode(code)) {
      setError('В коде 8 знаков, например ABCD EFGH. Можно вставить ссылку целиком.');
      return;
    }
    router.push(`/s/${code}`);
  }

  return (
    <div className={`${card} p-5`}>
      <p className="text-[17px] font-bold text-ink-900">{teacher ? 'Есть учительская ссылка школы?' : 'Вы пока не в школе'}</p>
      <p className="mt-1 text-sm leading-relaxed text-ink-3">
        {teacher
          ? 'Вставьте её или код — владелец школы подтвердит вас.'
          : 'Афиша, архив и «Мой путь» работают и без школы. Если учитель дал ссылку или код, вставьте сюда: учитель сможет рекомендовать вашему классу олимпиады.'}
      </p>
      <div className="mt-3 flex gap-2">
        <input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') go();
          }}
          placeholder="Код или ссылка"
          aria-label="Код или ссылка школы"
          autoCapitalize="characters"
          className={`${input} font-mono`}
        />
        <Button type="button" onClick={go} className="shrink-0">
          Дальше
        </Button>
      </div>
      {error && <p className="mt-2 text-xs font-semibold text-hot">{error}</p>}
    </div>
  );
}

function CreateSchool({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    const result = await createSchool(name.trim(), city.trim());
    setBusy(false);
    if (!result.ok) setError(describeSchoolError(result.error));
    else onDone();
  }

  return (
    <div className={`${card} p-5`}>
      <p className="text-[17px] font-bold text-ink-900">Подключить свою школу</p>
      <p className="mt-1 text-sm leading-relaxed text-ink-3">
        Займёт минуту. Вы получите ссылку для учеников: её достаточно отправить в чаты классов. Ученики сами выберут класс, списки собирать не нужно.
      </p>
      <div className="mt-3 space-y-2">
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Название, например «Школа-лицей № 5»" maxLength={160} className={input} />
        <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Город или село" maxLength={80} className={input} />
      </div>
      {error && <p className="mt-2 text-xs font-semibold text-hot">{error}</p>}
      <Button type="button" onClick={create} loading={busy} disabled={name.trim().length < 3} className="mt-3">
        Создать школу
      </Button>
    </div>
  );
}

/** QR-код адреса как data:-URL. Пока не готов — null. */
function useQr(url: string | null) {
  const [qr, setQr] = useState<{ url: string; image: string } | null>(null);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 360, color: { dark: '#0b0b0d', light: '#ffffff' } })
      .then((image) => {
        if (!cancelled) setQr({ url, image });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [url]);
  return qr && qr.url === url ? qr.image : null;
}

const AUDIENCE = {
  student: {
    tab: 'Ученикам',
    hint: 'Отправьте в чаты классов. Ученик открывает ссылку, входит и сам выбирает класс.',
    message: (url: string) =>
      `Подключайтесь к нашей школе на AltynJol: олимпиады, конкурсы и сроки в одном месте. Откройте ссылку и выберите свой класс: ${url}`,
  },
  teacher: {
    tab: 'Учителям',
    hint: 'Только коллегам. Каждого, кто откроет ссылку, вы подтвердите в списке учителей ниже.',
    message: (url: string) => `Ссылка для учителей нашей школы на AltynJol: ${url}`,
  },
} as const;

/**
 * Приглашение в школу одним блоком: переключатель «Ученикам / Учителям»,
 * поле со ссылкой и кнопкой копирования внутри (как share-поле в Figma и
 * Notion), крупный код для диктовки, круглые кнопки мессенджеров и QR
 * той же ссылки справа. Раньше это были две одинаковые карточки и
 * отдельная плитка QR — три места с одной и той же информацией.
 */
function InvitePanel({
  studentCode,
  teacherCode,
  owner,
  onDone,
}: {
  studentCode: string;
  teacherCode: string | null;
  owner: boolean;
  onDone: () => void;
}) {
  const [kind, setKind] = useState<'student' | 'teacher'>('student');
  const [copied, setCopied] = useState<'link' | 'code' | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  // Адрес сайта известен только в браузере; на сервере — относительная ссылка.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => '');
  const canShare = useSyncExternalStore(noSubscribe, () => typeof navigator.share === 'function', () => false);

  const code = kind === 'teacher' && teacherCode ? teacherCode : studentCode;
  const url = origin ? schoolInviteUrl(origin, code) : `/s/${code}`;
  const qr = useQr(origin ? url : null);
  const audience = AUDIENCE[kind];
  const message = audience.message(url);

  function copy(what: 'link' | 'code') {
    void navigator.clipboard?.writeText(what === 'link' ? url : code).then(() => {
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    });
  }

  async function rotate() {
    if (!confirmRotate) {
      setConfirmRotate(true);
      return;
    }
    setBusy(true);
    await rotateSchoolInvite(kind);
    setBusy(false);
    setConfirmRotate(false);
    onDone();
  }

  const round = 'flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 active:scale-95';

  return (
    <section className={`${card} grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-ink-900">Пригласить в школу</h2>
          {teacherCode && (
            <div role="tablist" aria-label="Кому ссылка" className="inline-flex rounded-full bg-surface-2 p-1">
              {(['student', 'teacher'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={kind === item}
                  onClick={() => {
                    setKind(item);
                    setConfirmRotate(false);
                  }}
                  className={`h-8 rounded-full px-4 text-[13px] font-bold transition-colors duration-150 ${
                    kind === item ? 'bg-marker text-on-marker' : 'text-ink-3 hover:text-ink'
                  }`}
                >
                  {AUDIENCE[item].tab}
                </button>
              ))}
            </div>
          )}
        </div>
        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-3">{audience.hint}</p>

        {/* Поле-ссылка: адрес и копирование в одной строке */}
        <div className="mt-5 flex h-14 items-center gap-3 rounded-[var(--radius-control)] bg-surface-2 pl-4 pr-2">
          <Icon name="link" size={17} className="text-ink-3" />
          <span className="min-w-0 flex-1 truncate font-mono text-[14px] text-ink-2">{url.replace(/^https?:\/\//, '')}</span>
          <button
            type="button"
            onClick={() => copy('link')}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-marker px-4 text-sm font-bold text-on-marker transition-opacity hover:opacity-90"
          >
            <Icon name={copied === 'link' ? 'check' : 'copy'} size={15} />
            {copied === 'link' ? 'Скопировано' : 'Копировать'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-4">
          <button
            type="button"
            onClick={() => copy('code')}
            title="Скопировать код"
            className="group text-left"
          >
            <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">
              {copied === 'code' ? 'Код скопирован' : 'Код'}
            </span>
            <code className="block font-mono text-[26px] font-extrabold tracking-[0.16em] text-ink-900 group-hover:text-accent">
              {formatSchoolCode(code)}
            </code>
          </button>

          <div className="flex items-center gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Отправить в WhatsApp"
              title="WhatsApp"
              className={`${round} bg-[#25d366] text-[#0b0b0d]`}
            >
              <Icon name="whatsapp" size={19} />
            </a>
            <a
              href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message.replace(url, '').trim())}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Отправить в Telegram"
              title="Telegram"
              className={`${round} bg-[#2aabee] text-white`}
            >
              <Icon name="telegram" size={19} />
            </a>
            {canShare && (
              <button
                type="button"
                onClick={() => void navigator.share({ text: message, url }).catch(() => {})}
                aria-label="Поделиться"
                title="Поделиться"
                className={`${round} bg-surface-2 text-ink`}
              >
                <Icon name="share" size={18} />
              </button>
            )}
          </div>

          {owner && (
            <button
              type="button"
              onClick={rotate}
              disabled={busy}
              className={`ml-auto inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold transition-colors ${
                confirmRotate ? 'bg-hot-soft text-hot' : 'text-ink-3 hover:bg-surface-2 hover:text-ink'
              }`}
            >
              <Icon name="undo" size={14} />
              {confirmRotate ? 'Точно? Старая ссылка перестанет работать' : 'Новая ссылка'}
            </button>
          )}
        </div>
      </div>

      {/* QR той же ссылки: показать с проектора быстрее, чем диктовать */}
      <div className="flex items-center gap-4 lg:flex-col lg:items-stretch lg:gap-2">
        <div className="flex h-[148px] w-[148px] shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-control)] bg-white p-2.5">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- data:-URL, оптимизировать нечего
            <img src={qr} alt={`QR-код ссылки: ${audience.tab.toLowerCase()}`} className="h-full w-full" />
          ) : (
            <Skeleton className="h-full w-full" />
          )}
        </div>
        {kind === 'student' && (
          <Link
            href="/school/poster"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] text-[13px] font-semibold text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Icon name="qr" size={14} />
            Плакат A4
          </Link>
        )}
      </div>
    </section>
  );
}

function Teachers({ school, onDone }: { school: MySchool; onDone: () => void }) {
  const [list, setList] = useState<SchoolTeacher[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [trust, setTrust] = useState(school.trustTeacherLink);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchSchoolTeachers().then((rows) => {
      if (!cancelled) setList(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [tick, school.pendingTeachers]);

  async function review(userId: string, approve: boolean) {
    setBusyId(userId);
    await reviewSchoolTeacher(userId, approve);
    setBusyId(null);
    setTick((value) => value + 1);
    onDone();
  }

  return (
    <section className={`${card} p-2`}>
      <h2 className="px-3 pb-1 pt-3 text-[17px] font-bold text-ink-900">Учителя</h2>
      <div className="flex items-center gap-3 rounded-[var(--radius-control)] p-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink-900">Подтверждать учителей автоматически</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-3">Включите, если ссылка ходит только в учительском чате.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={trust}
          aria-label="Подтверждать учителей автоматически"
          onClick={async () => {
            const next = !trust;
            setTrust(next);
            const result = await setSchoolTrust(next);
            if (!result.ok) setTrust(!next);
          }}
          className={`relative h-6 w-10 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
            trust ? 'bg-brand' : 'bg-line-2'
          }`}
        >
          <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${trust ? 'translate-x-4' : ''}`} />
        </button>
      </div>
      <ul>
        {list === null && (
          <li className="p-3">
            <Skeleton className="h-6 w-1/2" />
          </li>
        )}
        {[...(list ?? [])]
          .sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'))
          .map((teacher) => (
          <li
            key={teacher.userId}
            className={`flex items-center gap-3 rounded-[var(--radius-control)] px-3 py-2.5 ${teacher.status === 'pending' ? 'bg-gold-soft' : ''}`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold text-ink-2">
              {teacher.name.trim().charAt(0).toUpperCase() || '·'}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-900">{teacher.name}</span>
            {teacher.role === 'owner' ? (
              <span className="text-xs text-ink-3">владелец</span>
            ) : teacher.status === 'pending' ? (
              <span className="flex shrink-0 gap-2">
                <Button type="button" size="sm" loading={busyId === teacher.userId} onClick={() => void review(teacher.userId, true)}>
                  Подтвердить
                </Button>
                <Button type="button" size="sm" variant="secondary" disabled={busyId === teacher.userId} onClick={() => void review(teacher.userId, false)}>
                  Отклонить
                </Button>
              </span>
            ) : (
              <button type="button" onClick={() => void review(teacher.userId, false)} disabled={busyId === teacher.userId} className="text-xs font-semibold text-ink-3 hover:text-hot">
                Убрать
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Leave({ school, onDone }: { school: MySchool; onDone: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const owner = school.role === 'owner';
  const label = owner ? 'Удалить школу' : school.status === 'pending' ? 'Отозвать заявку' : 'Выйти из школы';

  async function leave() {
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    const result = await leaveSchool();
    setBusy(false);
    setConfirm(false);
    if (!result.ok) setError(describeSchoolError(result.error));
    else onDone();
  }

  return (
    <div className="px-1 pt-1">
      <button type="button" onClick={leave} disabled={busy} className="text-sm font-semibold text-hot hover:underline">
        {confirm ? `${label}? Нажмите ещё раз` : label}
      </button>
      {!owner && school.role === 'student' && (
        <p className="mt-1 text-xs text-ink-3">Сохранённые события, друзья и всё остальное останутся у вас.</p>
      )}
      {owner && <p className="mt-1 text-xs text-ink-3">Получится, когда в школе не останется учеников и других учителей.</p>}
      {error && <p className="mt-1 text-xs font-semibold text-hot">{error}</p>}
    </div>
  );
}
