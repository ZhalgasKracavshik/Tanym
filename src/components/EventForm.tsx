'use client';

/**
 * Форма события: одна и для публикации, и для правки.
 *
 * Поля сгруппированы так, как о событии рассказывают: что это, когда и где,
 * для кого, что нужно для участия. Рядом живая карточка: видно, каким
 * событие увидят в афише. Набранное не пропадает, если уйти и вернуться.
 *
 * Модератор публикует сразу, остальные отправляют на проверку: политика
 * INSERT в базе пускает их только так. Правка автора тоже возвращает
 * событие в очередь, чтобы отметки прошлой проверки не висели на новой
 * версии. Автор (admin_id) при правке не меняется и в запрос не попадает.
 */

import { useRef, useState } from 'react';
import { addDaysIso, almatyDateIso } from '@/lib/date';
import { EVENT_KIND, EVENT_SUBJECTS, EVENT_TYPES, type EventType, type SchoolEvent } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import { keptPhotos, uploadPhotos, type Photo } from '@/lib/photos';
import { isStaff } from '@/lib/roles';
import { normalizeSocialUrl } from '@/lib/social';
import { createClient } from '@/lib/supabase/client';
import { eventsChanged } from '@/lib/supabase/events';
import { isRefused, NO_RIGHTS } from '@/lib/supabase/refusal';
import { useDraft } from '@/lib/useDraft';
import { EventCard } from './EventCard';
import { useStore } from './StoreProvider';
import { ActionBar } from './ui/ActionBar';
import { confirmAction } from './ui/Confirm';
import { DateField } from './ui/DateField';
import { FieldShell, FormSection, GradePicker, SelectField, TextArea, TextField, revealFirstError } from './ui/fields';
import { PhotosField } from './ui/PhotosField';
import { Choices, Segmented } from './ui/Segmented';
import { toast } from './ui/Toast';
import { Button } from './ui';
import { DraftNote } from './DraftNote';

const TEXT: Dict<{
  main: string;
  when: string;
  who: string;
  terms: string;
  type: string;
  title: string;
  titleExample: string;
  organizer: string;
  organizerExample: string;
  description: string;
  descriptionExample: string;
  startsAt: string;
  deadline: string;
  deadlineHint: string;
  format: string;
  offline: string;
  online: string;
  place: string;
  placeExample: string;
  platform: string;
  platformExample: string;
  grades: string;
  gradesHint: string;
  subject: string;
  noSubject: string;
  cost: string;
  free: string;
  paid: string;
  prize: string;
  prizeExample: string;
  registration: string;
  registrationExample: string;
  registrationHint: string;
  source: string;
  sourceHint: string;
  photos: string;
  photosHint: string;
  preview: string;
  previewTitle: string;
  publish: string;
  propose: string;
  save: string;
  cancel: string;
  publishNote: string;
  proposeNote: string;
  resubmitNote: string;
  titleError: string;
  startsError: string;
  deadlineError: string;
  orderError: string;
  urlError: string;
  photoError: string;
  tooMany: string;
  denied: string;
  failed: string;
  leaveTitle: string;
  leaveText: string;
  leave: string;
  stay: string;
}> = {
  ru: {
    main: 'О событии',
    when: 'Когда и где',
    who: 'Для кого',
    terms: 'Участие',
    type: 'Что это',
    title: 'Название',
    titleExample: 'Например, олимпиада по физике',
    organizer: 'Кто проводит',
    organizerExample: 'Школа, университет или фонд',
    description: 'Описание',
    descriptionExample: 'Что будет, как проходит и к чему готовиться',
    startsAt: 'Дата проведения',
    deadline: 'Регистрация до',
    deadlineHint: 'Последний день, когда можно записаться',
    format: 'Формат',
    offline: 'Очно',
    online: 'Онлайн',
    place: 'Место',
    placeExample: 'Город и адрес',
    platform: 'Площадка',
    platformExample: 'Сайт, Zoom или приложение',
    grades: 'Классы',
    gradesHint: 'По классу событие попадает в подборку ученика',
    subject: 'Предмет',
    noSubject: 'Без предмета',
    cost: 'Стоимость',
    free: 'Бесплатно',
    paid: 'Платно',
    prize: 'Что получают участники',
    prizeExample: 'Грант, диплом, стажировка',
    registration: 'Ссылка для записи',
    registrationExample: 'Форма, чат или страница записи',
    registrationHint: 'Без неё у события не будет кнопки «Регистрация»',
    source: 'Официальная страница',
    sourceHint: 'По ней сверяют сроки, и ученик может открыть первоисточник',
    photos: 'Фото',
    photosHint: 'Без фото на карточке будет картинка из города AltynJol',
    preview: 'Так событие увидят в афише',
    previewTitle: 'Название события',
    publish: 'Опубликовать',
    propose: 'Отправить на проверку',
    save: 'Сохранить',
    cancel: 'Отмена',
    publishNote: 'Событие сразу появится в афише с отметкой, что сроки сверены.',
    proposeNote: 'Модератор сверит сроки с источником, и событие увидят все.',
    resubmitNote: 'После сохранения событие снова уйдёт на проверку.',
    titleError: 'Нужно название от 3 до 200 символов',
    startsError: 'Нужна дата проведения',
    deadlineError: 'Нужен последний день регистрации',
    orderError: 'Регистрация не может закрыться позже самого события',
    urlError: 'В адресе опечатка: он должен быть вида example.kz',
    photoError: 'Фото не загрузились. Проверьте интернет и попробуйте ещё раз, всё заполненное на месте.',
    tooMany: 'Сегодня уже отправлено 10 событий, это предел на сутки. Остальные можно отправить завтра, черновик сохранится.',
    denied: 'Изменения не приняты: править событие может автор, пока оно на проверке, или модератор.',
    failed: 'Не получилось отправить. Проверьте интернет и попробуйте ещё раз, всё заполненное на месте.',
    leaveTitle: 'Выйти без сохранения?',
    leaveText: 'Изменения в событии пропадут.',
    leave: 'Выйти',
    stay: 'Продолжить правку',
  },
  kk: {
    main: 'Іс-шара туралы',
    when: 'Қашан және қайда',
    who: 'Кімге арналған',
    terms: 'Қатысу',
    type: 'Түрі',
    title: 'Атауы',
    titleExample: 'Мысалы, физика олимпиадасы',
    organizer: 'Кім өткізеді',
    organizerExample: 'Мектеп, университет немесе қор',
    description: 'Сипаттама',
    descriptionExample: 'Не болады, қалай өтеді және неге дайындалу керек',
    startsAt: 'Өтетін күні',
    deadline: 'Тіркелудің соңғы күні',
    deadlineHint: 'Осы күнді қоса алғанда тіркелуге болады',
    format: 'Форматы',
    offline: 'Офлайн',
    online: 'Онлайн',
    place: 'Өтетін жері',
    placeExample: 'Қала мен мекенжай',
    platform: 'Алаңы',
    platformExample: 'Сайт, Zoom немесе қолданба',
    grades: 'Сыныптар',
    gradesHint: 'Сыныбына қарай іс-шара оқушының таңдамасына түседі',
    subject: 'Пән',
    noSubject: 'Пәнсіз',
    cost: 'Құны',
    free: 'Тегін',
    paid: 'Ақылы',
    prize: 'Қатысушылар не алады',
    prizeExample: 'Грант, диплом, тағылымдама',
    registration: 'Тіркелу сілтемесі',
    registrationExample: 'Форма, чат немесе тіркелу беті',
    registrationHint: 'Сілтемесіз іс-шарада «Тіркелу» батырмасы болмайды',
    source: 'Ресми беті',
    sourceHint: 'Мерзімдер осы бетпен салыстырылады, оқушы дереккөзді аша алады',
    photos: 'Фото',
    photosHint: 'Фото болмаса, карточкада AltynJol қаласының суреті тұрады',
    preview: 'Іс-шара афишада осылай көрінеді',
    previewTitle: 'Іс-шара атауы',
    publish: 'Жариялау',
    propose: 'Тексеруге жіберу',
    save: 'Сақтау',
    cancel: 'Бас тарту',
    publishNote: 'Іс-шара афишада бірден шығады, мерзімдері тексерілген деп белгіленеді.',
    proposeNote: 'Модератор мерзімдерді дереккөзбен салыстырады, содан кейін іс-шараны бәрі көреді.',
    resubmitNote: 'Сақталған соң іс-шара қайта тексеруге кетеді.',
    titleError: 'Атауы 3-тен 200 таңбаға дейін болуы керек',
    startsError: 'Өтетін күні керек',
    deadlineError: 'Тіркелудің соңғы күні керек',
    orderError: 'Тіркелу іс-шарадан кеш жабыла алмайды',
    urlError: 'Мекенжайда қате бар: ол example.kz түрінде болуы керек',
    photoError: 'Фото жүктелмеді. Интернетті тексеріп, қайталап көріңіз, толтырғаныңыз орнында.',
    tooMany: 'Бүгін 10 іс-шара жіберілді, бұл тәуліктік шек. Қалғанын ертең жіберуге болады, жоба сақталады.',
    denied: 'Өзгерістер қабылданбады: іс-шараны тексеруде тұрғанда авторы немесе модератор өңдей алады.',
    failed: 'Жіберу мүмкін болмады. Интернетті тексеріп, қайталап көріңіз, толтырғаныңыз орнында.',
    leaveTitle: 'Сақтамай шығу керек пе?',
    leaveText: 'Іс-шарадағы өзгерістер жоғалады.',
    leave: 'Шығу',
    stay: 'Өңдеуді жалғастыру',
  },
  en: {
    main: 'About the event',
    when: 'When and where',
    who: 'Who it is for',
    terms: 'Taking part',
    type: 'What it is',
    title: 'Name',
    titleExample: 'For example, a physics olympiad',
    organizer: 'Who runs it',
    organizerExample: 'A school, university or foundation',
    description: 'Description',
    descriptionExample: 'What happens, how it runs and what to prepare for',
    startsAt: 'Event date',
    deadline: 'Register by',
    deadlineHint: 'The last day to sign up',
    format: 'Format',
    offline: 'In person',
    online: 'Online',
    place: 'Place',
    placeExample: 'City and address',
    platform: 'Platform',
    platformExample: 'Website, Zoom or an app',
    grades: 'Grades',
    gradesHint: 'The grade decides whose picks the event lands in',
    subject: 'Subject',
    noSubject: 'No subject',
    cost: 'Cost',
    free: 'Free',
    paid: 'Paid',
    prize: 'What participants get',
    prizeExample: 'A grant, a diploma, an internship',
    registration: 'Sign-up link',
    registrationExample: 'A form, a chat or a sign-up page',
    registrationHint: 'Without it the event has no “Register” button',
    source: 'Official page',
    sourceHint: 'Dates are checked against it, and students can open the source',
    photos: 'Photos',
    photosHint: 'Without a photo the card shows a view of the AltynJol city',
    preview: 'How it will look on the events page',
    previewTitle: 'Event name',
    publish: 'Publish',
    propose: 'Send for review',
    save: 'Save',
    cancel: 'Cancel',
    publishNote: 'The event appears right away, marked as having verified dates.',
    proposeNote: 'A moderator checks the dates against the source, then everyone sees the event.',
    resubmitNote: 'After saving, the event goes back for review.',
    titleError: 'The name needs 3 to 200 characters',
    startsError: 'The event date is missing',
    deadlineError: 'The last day to register is missing',
    orderError: 'Registration cannot close after the event itself',
    urlError: 'There is a typo in the address: it should look like example.kz',
    photoError: 'The photos did not upload. Check your internet and try again, everything you filled in is still here.',
    tooMany: 'You have sent 10 events today, which is the daily limit. Send the rest tomorrow, the draft will be kept.',
    denied: 'The changes were not accepted: an event can be edited by its author while in review, or by a moderator.',
    failed: 'It did not go through. Check your internet and try again, everything you filled in is still here.',
    leaveTitle: 'Leave without saving?',
    leaveText: 'Changes to the event will be lost.',
    leave: 'Leave',
    stay: 'Keep editing',
  },
};

export interface EventDraft {
  type: EventType;
  title: string;
  organizer: string;
  description: string;
  /** «ГГГГ-ММ-ДД». */
  startsAt: string;
  deadline: string;
  online: boolean;
  location: string;
  grades: number[];
  subjectId: string;
  free: boolean;
  prize: string;
  /** Пустая строка — ссылки нет. */
  registrationUrl: string;
  sourceUrl: string;
  photos: Photo[];
}

const BLANK: EventDraft = {
  type: 'olympiad',
  title: '',
  organizer: '',
  description: '',
  startsAt: '',
  deadline: '',
  online: false,
  location: '',
  grades: [],
  subjectId: '',
  free: true,
  prize: '',
  registrationUrl: '',
  sourceUrl: '',
  photos: [],
};

const FILES = ['photos'] as const;

/** Поля готового события для правки. Пути фото, а не публичные ссылки. */
export function eventDraft(event: SchoolEvent, coverPaths: string[]): EventDraft {
  return {
    type: event.type,
    title: event.title,
    organizer: event.organizer,
    description: event.description,
    startsAt: event.startsAt.slice(0, 10),
    deadline: event.registrationDeadline.slice(0, 10),
    online: event.online,
    location: event.location,
    grades: event.grades,
    subjectId: event.subjectId ?? '',
    free: event.free,
    prize: event.prize ?? '',
    registrationUrl: event.registrationUrl ?? '',
    sourceUrl: event.sourceUrl ?? '',
    photos: keptPhotos(createClient(), coverPaths),
  };
}

type Errors = Partial<Record<'title' | 'startsAt' | 'deadline' | 'registrationUrl' | 'sourceUrl', string>>;

const badUrl = (value: string) => value.trim() !== '' && normalizeSocialUrl(value) === null;

export function EventForm({
  profile,
  edit,
  onDone,
}: {
  profile: { id: string; role: string };
  /** Правка готового события. Без неё форма создаёт новое. */
  edit?: { id: string; draft: EventDraft; onCancel: () => void };
  onDone: (eventId: string) => void;
}) {
  const { state } = useStore();
  const { language } = state;
  const t = TEXT[language];
  const staff = isStaff(profile.role);
  const formRef = useRef<HTMLFormElement>(null);
  const { draft, patch, dirty, restored, reset, finish } = useDraft<EventDraft>(edit ? null : `event:${profile.id}`, edit?.draft ?? BLANK, FILES);
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  const [today] = useState(() => almatyDateIso());

  function findErrors(): Errors {
    const errors: Errors = {};
    const length = draft.title.trim().length;
    if (length < 3 || length > 200) errors.title = t.titleError;
    if (!draft.startsAt) errors.startsAt = t.startsError;
    if (!draft.deadline) errors.deadline = t.deadlineError;
    else if (draft.startsAt && draft.deadline > draft.startsAt) errors.deadline = t.orderError;
    if (badUrl(draft.registrationUrl)) errors.registrationUrl = t.urlError;
    if (badUrl(draft.sourceUrl)) errors.sourceUrl = t.urlError;
    return errors;
  }
  // До первой отправки ошибок нет: нельзя ругать за поле, до которого не дошли.
  const errors = checked ? findErrors() : {};

  async function submit() {
    if (sending) return;
    setChecked(true);
    if (Object.keys(findErrors()).length > 0) {
      revealFirstError(formRef.current ?? undefined);
      return;
    }
    setSending(true);
    const supabase = createClient();
    const paths = await uploadPhotos(supabase, profile.id, draft.photos);
    if (typeof paths === 'string') {
      setSending(false);
      toast.error(paths === 'refused' ? NO_RIGHTS[language].photo : t.photoError, { duration: 8000 });
      return;
    }

    const row = {
      cover_paths: paths,
      type: draft.type,
      title: draft.title.trim(),
      organizer: draft.organizer.trim(),
      description: draft.description.trim(),
      starts_at: draft.startsAt,
      registration_deadline: draft.deadline,
      location: draft.location.trim(),
      online: draft.online,
      grades: draft.grades,
      subject_id: draft.subjectId || null,
      prize: draft.prize.trim() || null,
      free: draft.free,
      registration_url: normalizeSocialUrl(draft.registrationUrl),
      source_url: normalizeSocialUrl(draft.sourceUrl),
    };
    /*
      Строка возвращается обязательно: чужую правку политика отсекает не
      ошибкой, а нулём изменённых строк. cover_path — старая одиночная
      обложка: при правке гасится, иначе убранное фото вернулось бы.
    */
    const { data, error } = edit
      ? await supabase
          .from('published_events')
          .update({
            ...row,
            cover_path: null,
            ...(staff ? {} : { status: 'pending', reviewed_by: null, reviewed_at: null, rejection_reason: null }),
          })
          .eq('id', edit.id)
          .select('id')
      : await supabase
          .from('published_events')
          .insert({
            ...row,
            admin_id: profile.id,
            status: staff ? 'approved' : 'pending',
            // Администратор публикует то, что сверил сам: дата проверки ставится сразу. От модератора база её не принимает.
            ...(profile.role === 'admin' ? { verified_at: today } : {}),
          })
          .select('id');
    setSending(false);

    if (error || !data?.length) {
      if (error) console.error('published_events', error.message);
      toast.error(
        !error ? t.denied : /too_many_proposals/.test(error.message) ? t.tooMany : isRefused(error) ? NO_RIGHTS[language].send : t.failed,
        { duration: 8000 },
      );
      return;
    }
    finish();
    eventsChanged();
    onDone(data[0].id as string);
  }

  async function cancel() {
    if (dirty && !(await confirmAction({ title: t.leaveTitle, text: t.leaveText, confirm: t.leave, cancel: t.stay, icon: 'pencil' }))) return;
    finish();
    edit?.onCancel();
  }

  const action = edit ? t.save : staff ? t.publish : t.propose;
  const note = edit ? (staff ? null : t.resubmitNote) : staff ? t.publishNote : t.proposeNote;
  const buttons = (className: string) => (
    <>
      <Button size="lg" type="submit" loading={sending} className={className}>
        {action}
      </Button>
      {edit && (
        <Button size="lg" variant="secondary" disabled={sending} onClick={() => void cancel()}>
          {t.cancel}
        </Button>
      )}
    </>
  );

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8"
    >
      <div className="min-w-0 space-y-4">
        {restored && <DraftNote onReset={reset} />}

        <FormSection title={t.main}>
          <Choices
            label={t.type}
            value={draft.type}
            onChange={(type) => patch({ type })}
            options={EVENT_TYPES.map(({ id, icon }) => ({ value: id, icon, label: EVENT_KIND[id][language] }))}
          />
          <TextField label={t.title} placeholder={t.titleExample} maxLength={200} value={draft.title} onChange={(title) => patch({ title })} error={errors.title} />
          <TextField label={t.organizer} placeholder={t.organizerExample} optional maxLength={200} value={draft.organizer} onChange={(organizer) => patch({ organizer })} />
          <TextArea label={t.description} placeholder={t.descriptionExample} optional maxLength={5000} rows={4} value={draft.description} onChange={(description) => patch({ description })} />
          <PhotosField label={t.photos} hint={draft.photos.length ? undefined : t.photosHint} value={draft.photos} onChange={(photos) => patch({ photos })} />
        </FormSection>

        <FormSection title={t.when}>
          <div className="grid gap-6 sm:grid-cols-2">
            <DateField label={t.startsAt} value={draft.startsAt} onChange={(startsAt) => patch({ startsAt })} min={edit ? undefined : today} error={errors.startsAt} />
            <DateField
              label={t.deadline}
              hint={t.deadlineHint}
              value={draft.deadline}
              onChange={(deadline) => patch({ deadline })}
              min={edit ? undefined : today}
              max={draft.startsAt || undefined}
              error={errors.deadline}
            />
          </div>
          <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)]">
            <Pair label={t.format} value={draft.online} onChange={(online) => patch({ online })} no={t.offline} yes={t.online} />
            <TextField
              label={draft.online ? t.platform : t.place}
              placeholder={draft.online ? t.platformExample : t.placeExample}
              optional
              icon={draft.online ? 'globe' : 'pin'}
              maxLength={200}
              value={draft.location}
              onChange={(location) => patch({ location })}
            />
          </div>
        </FormSection>

        <FormSection title={t.who}>
          <GradePicker label={t.grades} hint={t.gradesHint} value={draft.grades} onChange={(grades) => patch({ grades })} />
          <SelectField
            label={t.subject}
            optional
            value={draft.subjectId}
            onChange={(subjectId) => patch({ subjectId })}
            placeholder={t.noSubject}
            options={EVENT_SUBJECTS.map((subject) => ({ value: subject.id, label: subject.title[language] }))}
          />
        </FormSection>

        <FormSection title={t.terms}>
          <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)]">
            <Pair label={t.cost} value={!draft.free} onChange={(paid) => patch({ free: !paid })} no={t.free} yes={t.paid} />
            <TextField label={t.prize} placeholder={t.prizeExample} optional icon="medal" maxLength={300} value={draft.prize} onChange={(prize) => patch({ prize })} />
          </div>
          <TextField
            label={t.registration}
            hint={t.registrationHint}
            placeholder={t.registrationExample}
            optional
            type="url"
            inputMode="url"
            autoCapitalize="none"
            icon="link"
            maxLength={2000}
            value={draft.registrationUrl}
            onChange={(registrationUrl) => patch({ registrationUrl })}
            error={errors.registrationUrl}
          />
          <TextField
            label={t.source}
            hint={t.sourceHint}
            placeholder="example.kz"
            optional
            type="url"
            inputMode="url"
            autoCapitalize="none"
            icon="shieldCheck"
            maxLength={2000}
            value={draft.sourceUrl}
            onChange={(sourceUrl) => patch({ sourceUrl })}
            error={errors.sourceUrl}
          />
        </FormSection>
      </div>

      <aside className="min-w-0 lg:sticky lg:top-24">
        <h2 className="mb-3 text-[15px] font-bold text-ink-2">{t.preview}</h2>
        <div inert className="max-w-[420px]">
          <EventCard variant="card" lang={language} saved={false} event={preview(draft, today, t.previewTitle)} />
        </div>
        {note && <p className="mt-4 max-w-[420px] text-[15px] leading-snug text-ink-2">{note}</p>}
        <div className="mt-5 hidden flex-col gap-2.5 lg:flex">{buttons('w-full')}</div>
      </aside>

      <ActionBar>{buttons('min-w-0 flex-1 px-4')}</ActionBar>
    </form>
  );
}

/** Два варианта одним переключателем с подписью. */
function Pair({ label, value, onChange, no, yes }: { label: string; value: boolean; onChange: (value: boolean) => void; no: string; yes: string }) {
  return (
    <FieldShell id={`pair-${label}`} group label={label}>
      <Segmented
        label={label}
        size="lg"
        tone="soft"
        value={value ? 'yes' : 'no'}
        onChange={(next) => onChange(next === 'yes')}
        options={[
          { value: 'no', label: no },
          { value: 'yes', label: yes },
        ]}
        fill
      />
    </FieldShell>
  );
}

/** Карточка из недописанной формы: пока срока нет, показываем условный, через две недели. */
function preview(draft: EventDraft, today: string, title: string): SchoolEvent {
  const deadline = draft.deadline || draft.startsAt || addDaysIso(today, 14);
  return {
    id: 'preview',
    type: draft.type,
    title: draft.title.trim() || title,
    organizer: draft.organizer.trim(),
    description: draft.description,
    startsAt: draft.startsAt || deadline,
    registrationDeadline: deadline,
    location: draft.location.trim(),
    online: draft.online,
    grades: draft.grades as SchoolEvent['grades'],
    subjectId: draft.subjectId || undefined,
    prize: draft.prize.trim() || undefined,
    free: draft.free,
    coverUrls: draft.photos.map((photo) => photo.url),
  };
}
