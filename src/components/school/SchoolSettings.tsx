'use client';

/**
 * Раздел настроек «Школа».
 *
 * Ученику: в какой он школе и классе, сменить класс, выйти, ввести код.
 * Учителю: создать школу или войти по учительской ссылке, ссылка для учеников.
 * Владельцу: обе ссылки (копировать, отправить в WhatsApp, перевыпустить),
 * «доверять учительской ссылке» и заявки учителей.
 *
 * Платформа работает и без школы — это сказано прямо, чтобы ученик не думал,
 * что без кода ему чего-то не хватает.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import { Icon } from '@/components/Icon';
import { Button, Skeleton } from '@/components/ui';
import { ClassPicker, type ClassChoice } from './ClassPicker';
import { SchoolSummary } from './SchoolSummary';

const noSubscribe = () => () => {};

const card = 'rounded-[var(--radius-card)] border border-line bg-surface';
const input =
  'min-h-11 w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm text-ink-900 placeholder:text-ink-3 focus:border-brand focus:outline-none';

export function SchoolSettings() {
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
      <div className="space-y-3">
        <JoinByCode teacher={profile.role !== 'student'} />
        {canCreate ? (
          <CreateSchool onDone={after} />
        ) : (
          <p className="px-1 text-xs leading-relaxed text-ink-3">
            Вы учитель и хотите подключить свою школу? Напишите администратору AltynJol: он отметит вас учителем, и здесь появится
            «Создать школу». Это нужно один раз на школу, коллег вы потом подключите сами.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <SchoolHeader school={school} />
      {school.role === 'student' && <MyClass school={school} onDone={after} />}
      {school.role !== 'student' && school.status === 'pending' && (
        <p className={`${card} p-4 text-sm text-ink-2`}>Заявка ждёт подтверждения владельца школы. Как только он нажмёт «Подтвердить», здесь появится ссылка для учеников.</p>
      )}
      {school.role !== 'student' && school.status === 'active' && <SchoolSummary owner={school.role === 'owner'} />}
      {school.studentCode && (
        <Link
          href="/school/poster"
          className={`${card} flex items-center gap-3 p-4 transition-colors hover:border-line-2`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-surface-2 text-ink-2">
            <Icon name="qr" size={17} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink-900">Плакат с QR-кодом</span>
            <span className="block text-xs text-ink-3">A4 для коридора или классного уголка: навели камеру — и в школе.</span>
          </span>
          <Icon name="chevron-right" size={16} className="text-ink-3" />
        </Link>
      )}
      {school.studentCode && <InviteLink key={school.studentCode} kind="student" code={school.studentCode} owner={school.role === 'owner'} onDone={after} />}
      {school.role === 'owner' && school.teacherCode && (
        <>
          <InviteLink key={school.teacherCode} kind="teacher" code={school.teacherCode} owner onDone={after} />
          <Teachers school={school} onDone={after} />
        </>
      )}
      <Leave school={school} onDone={after} />
    </div>
  );
}

function SchoolHeader({ school }: { school: MySchool }) {
  const roleText = { student: 'ученик', teacher: 'учитель', owner: 'владелец' }[school.role];
  return (
    <div className={`${card} flex items-center gap-3 p-4`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-surface-2 text-ink-2">
        <Icon name="school" size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-ink-900">{school.name}</p>
        <p className="text-xs text-ink-3">
          {[school.city, `вы ${roleText}`, school.role !== 'student' ? `${school.students} ${pluralRu(school.students, 'ученик', 'ученика', 'учеников')} · ${school.teachers} ${pluralRu(school.teachers, 'учитель', 'учителя', 'учителей')}` : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
    </div>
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
    <div className={`${card} p-4`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink-900">Класс</p>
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
    <div className={`${card} p-4`}>
      <p className="text-sm font-semibold text-ink-900">{teacher ? 'Есть учительская ссылка школы?' : 'Вы пока не в школе'}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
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
    <div className={`${card} p-4`}>
      <p className="text-sm font-semibold text-ink-900">Подключить свою школу</p>
      <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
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

function InviteLink({ kind, code, owner, onDone }: { kind: 'student' | 'teacher'; code: string; owner: boolean; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  // Адрес сайта известен только в браузере; на сервере — относительная ссылка.
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => '');
  const url = origin ? schoolInviteUrl(origin, code) : `/s/${code}`;

  const forStudents = kind === 'student';
  const message = forStudents
    ? `Подключайтесь к нашей школе на AltynJol: олимпиады, конкурсы и сроки в одном месте. Откройте ссылку и выберите свой класс: ${url}`
    : `Ссылка для учителей нашей школы на AltynJol: ${url}`;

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

  return (
    <div className={`${card} p-4`}>
      <p className="text-sm font-semibold text-ink-900">{forStudents ? 'Ссылка для учеников' : 'Ссылка для учителей'}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
        {forStudents
          ? 'Отправьте в чаты классов. Ученик открывает, входит и выбирает класс сам.'
          : 'Только коллегам. Каждого, кто откроет её, вы подтвердите ниже.'}
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-surface-2 p-3">
        <div className="min-w-0 flex-1">
          <code className="block font-mono text-lg font-bold tracking-[0.12em] text-ink-900">{formatSchoolCode(code)}</code>
          <span className="block truncate text-xs text-ink-3">{url}</span>
        </div>
        <button
          type="button"
          aria-label={copied ? 'Скопировано' : 'Скопировать ссылку'}
          onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true))}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand text-on-brand"
        >
          <Icon name={copied ? 'check' : 'copy'} size={16} />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-brand-ink hover:underline"
        >
          <Icon name="whatsapp" size={15} />
          Отправить в WhatsApp
        </a>
        {owner && (
          <button type="button" onClick={rotate} disabled={busy} className="font-semibold text-ink-3 hover:text-hot">
            {confirmRotate ? 'Точно? Старая ссылка перестанет работать' : 'Перевыпустить'}
          </button>
        )}
      </div>
    </div>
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
    <div className={card}>
      <div className="flex items-center gap-3 p-4">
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
      <ul className="divide-y divide-line border-t border-line">
        {list === null && (
          <li className="p-4">
            <Skeleton className="h-6 w-1/2" />
          </li>
        )}
        {list?.map((teacher) => (
          <li key={teacher.userId} className="flex items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1 truncate text-sm text-ink-900">{teacher.name}</span>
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
    </div>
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
