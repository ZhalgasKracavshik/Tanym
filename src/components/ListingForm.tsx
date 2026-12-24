'use client';

/**
 * Форма объявления «Возможностей»: одна на всех и для правки тоже.
 *
 * Ученик, учитель и учебный центр размещают своё, и оно ждёт модератора.
 * Модератор публикует сразу: у него добавляются автор карточки и отметка
 * «Проверено школой». Кому что можно, решает база (политики INSERT и
 * UPDATE у published_listings), форма только не показывает лишнего.
 *
 * Цена бывает трёх видов: бесплатно, сумма и «по запросу». Подпись к цене
 * пишется в базу по-русски, как раньше (PRICE_PERIODS в lib/listings).
 */

import { useId, useRef, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import { LISTING_TYPES, PRICE_ON_REQUEST, PRICE_PERIODS, isPriceOnRequest, pricePeriod, type Listing, type ListingType } from '@/lib/listings';
import { keptPhotos, uploadPhotos, type Photo } from '@/lib/photos';
import { isStaff, type SchoolRole } from '@/lib/roles';
import { normalizeSocialUrl } from '@/lib/social';
import { createClient } from '@/lib/supabase/client';
import type { ListingRow } from '@/lib/supabase/listings';
import { isRefused, NO_RIGHTS } from '@/lib/supabase/refusal';
import { useDraft } from '@/lib/useDraft';
import { DraftNote } from './DraftNote';
import { ListingCard } from './ListingCard';
import { useStore } from './StoreProvider';
import { Button } from './ui';
import { ActionBar } from './ui/ActionBar';
import { confirmAction } from './ui/Confirm';
import { FieldShell, FormSection, SelectField, SwitchRow, TextArea, TextField, revealFirstError } from './ui/fields';
import { PhotosField } from './ui/PhotosField';
import { Choices, Segmented } from './ui/Segmented';
import { toast } from './ui/Toast';

interface FormText {
  main: string;
  when: string;
  terms: string;
  contacts: string;
  author: string;
  type: string;
  title: string;
  titleExample: string;
  description: string;
  descriptionExample: string;
  category: string;
  categoryExample: string;
  categories: string[];
  photo: string;
  photoHint: string;
  schedule: string;
  scheduleExample: string;
  format: string;
  offline: string;
  online: string;
  both: string;
  place: string;
  placeExample: string;
  platform: string;
  platformExample: string;
  price: string;
  free: string;
  fixed: string;
  request: string;
  amount: string;
  period: string;
  once: string;
  spots: string;
  spotsHint: string;
  contact: string;
  contactExample: string;
  contactHint: string;
  link: string;
  linkExample: string;
  linkHint: string;
  authorName: string;
  authorNameExample: string;
  authorRole: string;
  authorRoleExample: string;
  verified: string;
  verifiedHint: string;
  preview: string;
  previewTitle: string;
  publish: string;
  propose: string;
  save: string;
  cancel: string;
  publishNote: string;
  proposeNote: string;
  titleError: string;
  descriptionError: string;
  categoryError: string;
  scheduleError: string;
  placeError: string;
  amountError: string;
  contactError: string;
  urlError: string;
  photoError: string;
  denied: string;
  failed: string;
  leaveTitle: string;
  leaveText: string;
  leave: string;
  stay: string;
}

const TEXT: Dict<FormText> = {
  ru: {
    main: 'О предложении',
    when: 'Когда и где',
    terms: 'Условия',
    contacts: 'Связь',
    author: 'От чьего имени',
    type: 'Что это',
    title: 'Название',
    titleExample: 'Помогу с алгеброй, 7–9 класс',
    description: 'Описание',
    descriptionExample: 'Что именно, для кого и как проходит',
    category: 'Направление',
    categoryExample: 'Математика или спорт',
    categories: ['Математика', 'Физика', 'Информатика', 'Английский язык', 'Казахский язык', 'Химия', 'Биология', 'Спорт', 'Музыка', 'Рисование', 'Волонтёрство', 'Подготовка к ЕНТ'],
    photo: 'Картинка',
    photoHint: 'Без неё на карточке будет картинка из города AltynJol',
    schedule: 'Дни и время',
    scheduleExample: 'Суббота, 11:00–13:00',
    format: 'Формат',
    offline: 'Очно',
    online: 'Онлайн',
    both: 'По-разному',
    place: 'Место',
    placeExample: 'Город и адрес',
    platform: 'Площадка',
    platformExample: 'Zoom, Google Meet или сайт',
    price: 'Стоимость',
    free: 'Бесплатно',
    fixed: 'Платно',
    request: 'По запросу',
    amount: 'Сумма',
    period: 'За что',
    once: 'Без уточнения',
    spots: 'Свободных мест',
    spotsHint: 'Только если набор ограничен',
    contact: 'Как связаться',
    contactExample: 'Телефон, @имя или почта',
    contactHint: 'Контакт увидят все, кто откроет объявление. По номеру появятся кнопки звонка и WhatsApp',
    link: 'Ссылка для записи',
    linkExample: 'Форма или страница записи',
    linkHint: 'С ней появится кнопка «Записаться»',
    authorName: 'Кто проводит',
    authorNameExample: 'Имя, секция или центр',
    authorRole: 'Кто это',
    authorRoleExample: 'Учитель физики, тренер, учебный центр',
    verified: 'Проверено школой',
    verifiedHint: 'Включайте, если школа знает автора. На карточке появится зелёный щит',
    preview: 'Так объявление увидят другие',
    previewTitle: 'Название объявления',
    publish: 'Опубликовать',
    propose: 'Отправить на проверку',
    save: 'Сохранить',
    cancel: 'Отмена',
    publishNote: 'Объявление сразу появится в «Возможностях».',
    proposeNote: 'Модератор посмотрит объявление, и его увидят все.',
    titleError: 'Нужно название от 3 до 160 символов',
    descriptionError: 'Нужна хотя бы пара предложений о том, что предлагаете',
    categoryError: 'Нужно направление: по нему объявление находят',
    scheduleError: 'Нужны дни и время, хотя бы примерно',
    placeError: 'Нужно место, где проходят занятия',
    amountError: 'Нужна сумма в тенге',
    contactError: 'Нужен контакт: телефон, @имя или почта',
    urlError: 'В адресе опечатка: он должен быть вида example.kz',
    photoError: 'Картинка не загрузилась. Проверьте интернет и попробуйте ещё раз, всё заполненное на месте.',
    denied: 'Изменения не приняты: править объявление может только модератор, вошедший с кодом.',
    failed: 'Не получилось отправить. Проверьте интернет и попробуйте ещё раз, всё заполненное на месте.',
    leaveTitle: 'Выйти без сохранения?',
    leaveText: 'Изменения в объявлении пропадут.',
    leave: 'Выйти',
    stay: 'Продолжить правку',
  },
  kk: {
    main: 'Ұсыныс туралы',
    when: 'Қашан және қайда',
    terms: 'Шарттары',
    contacts: 'Байланыс',
    author: 'Кімнің атынан',
    type: 'Түрі',
    title: 'Атауы',
    titleExample: 'Алгебрадан көмек, 7–9 сынып',
    description: 'Сипаттама',
    descriptionExample: 'Нақты не, кімге арналған және қалай өтеді',
    category: 'Бағыты',
    categoryExample: 'Математика немесе спорт',
    categories: ['Математика', 'Физика', 'Информатика', 'Ағылшын тілі', 'Қазақ тілі', 'Химия', 'Биология', 'Спорт', 'Музыка', 'Сурет салу', 'Еріктілік', 'ҰБТ-ға дайындық'],
    photo: 'Сурет',
    photoHint: 'Сурет болмаса, карточкада AltynJol қаласының суреті тұрады',
    schedule: 'Күндері мен уақыты',
    scheduleExample: 'Сенбі, 11:00–13:00',
    format: 'Форматы',
    offline: 'Офлайн',
    online: 'Онлайн',
    both: 'Екеуі де',
    place: 'Өтетін жері',
    placeExample: 'Қала мен мекенжай',
    platform: 'Алаңы',
    platformExample: 'Zoom, Google Meet немесе сайт',
    price: 'Құны',
    free: 'Тегін',
    fixed: 'Ақылы',
    request: 'Сұрау бойынша',
    amount: 'Сомасы',
    period: 'Не үшін',
    once: 'Нақтыламай',
    spots: 'Бос орын саны',
    spotsHint: 'Орын шектеулі болса ғана',
    contact: 'Қалай байланысуға болады',
    contactExample: 'Телефон, @есім немесе пошта',
    contactHint: 'Байланысты хабарландыруды ашқан адамның бәрі көреді. Нөмір арқылы қоңырау мен WhatsApp батырмалары шығады',
    link: 'Жазылу сілтемесі',
    linkExample: 'Форма немесе жазылу беті',
    linkHint: 'Сілтеме болса, «Жазылу» батырмасы шығады',
    authorName: 'Кім жүргізеді',
    authorNameExample: 'Есімі, үйірме немесе орталық',
    authorRole: 'Ол кім',
    authorRoleExample: 'Физика мұғалімі, жаттықтырушы, оқу орталығы',
    verified: 'Мектеп тексерген',
    verifiedHint: 'Мектеп авторды білсе ғана қосыңыз. Карточкада жасыл қалқан пайда болады',
    preview: 'Хабарландыру басқаларға осылай көрінеді',
    previewTitle: 'Хабарландыру атауы',
    publish: 'Жариялау',
    propose: 'Тексеруге жіберу',
    save: 'Сақтау',
    cancel: 'Бас тарту',
    publishNote: 'Хабарландыру «Мүмкіндіктерде» бірден шығады.',
    proposeNote: 'Модератор хабарландыруды қарайды, содан кейін оны бәрі көреді.',
    titleError: 'Атауы 3-тен 160 таңбаға дейін болуы керек',
    descriptionError: 'Не ұсынатыныңызды кемінде екі сөйлеммен жазыңыз',
    categoryError: 'Бағыты керек: хабарландыруды сол арқылы табады',
    scheduleError: 'Күндері мен уақыты керек, шамамен болса да',
    placeError: 'Сабақ өтетін жер керек',
    amountError: 'Теңгемен сомасы керек',
    contactError: 'Байланыс керек: телефон, @есім немесе пошта',
    urlError: 'Мекенжайда қате бар: ол example.kz түрінде болуы керек',
    photoError: 'Сурет жүктелмеді. Интернетті тексеріп, қайталап көріңіз, толтырғаныңыз орнында.',
    denied: 'Өзгерістер қабылданбады: хабарландыруды кодпен кірген модератор ғана өңдей алады.',
    failed: 'Жіберу мүмкін болмады. Интернетті тексеріп, қайталап көріңіз, толтырғаныңыз орнында.',
    leaveTitle: 'Сақтамай шығу керек пе?',
    leaveText: 'Хабарландырудағы өзгерістер жоғалады.',
    leave: 'Шығу',
    stay: 'Өңдеуді жалғастыру',
  },
  en: {
    main: 'About the offer',
    when: 'When and where',
    terms: 'Terms',
    contacts: 'Contact',
    author: 'Posted on behalf of',
    type: 'What it is',
    title: 'Name',
    titleExample: 'Algebra help, grades 7–9',
    description: 'Description',
    descriptionExample: 'What exactly, who it is for and how it runs',
    category: 'Field',
    categoryExample: 'Maths or sport',
    categories: ['Maths', 'Physics', 'Computer science', 'English', 'Kazakh', 'Chemistry', 'Biology', 'Sport', 'Music', 'Drawing', 'Volunteering', 'UNT preparation'],
    photo: 'Picture',
    photoHint: 'Without it the card shows a view of the AltynJol city',
    schedule: 'Days and time',
    scheduleExample: 'Saturday, 11:00–13:00',
    format: 'Format',
    offline: 'In person',
    online: 'Online',
    both: 'Both',
    place: 'Place',
    placeExample: 'City and address',
    platform: 'Platform',
    platformExample: 'Zoom, Google Meet or a website',
    price: 'Price',
    free: 'Free',
    fixed: 'Paid',
    request: 'On request',
    amount: 'Amount',
    period: 'Charged',
    once: 'Not specified',
    spots: 'Spots left',
    spotsHint: 'Only if places are limited',
    contact: 'How to get in touch',
    contactExample: 'Phone, @name or email',
    contactHint: 'Everyone who opens the offer sees the contact. A number adds call and WhatsApp buttons',
    link: 'Sign-up link',
    linkExample: 'A form or a sign-up page',
    linkHint: 'It adds a “Sign up” button',
    authorName: 'Who runs it',
    authorNameExample: 'A name, a club or a centre',
    authorRole: 'Who they are',
    authorRoleExample: 'Physics teacher, coach, learning centre',
    verified: 'Checked by school',
    verifiedHint: 'Turn on if the school knows the author. The card gets a green shield',
    preview: 'How others will see it',
    previewTitle: 'Offer name',
    publish: 'Publish',
    propose: 'Send for review',
    save: 'Save',
    cancel: 'Cancel',
    publishNote: 'The offer appears in Opportunities right away.',
    proposeNote: 'A moderator looks it over, then everyone sees the offer.',
    titleError: 'The name needs 3 to 160 characters',
    descriptionError: 'Add at least a couple of sentences about the offer',
    categoryError: 'Add a field: people find offers by it',
    scheduleError: 'Add days and time, even roughly',
    placeError: 'Add the place where it happens',
    amountError: 'Add the amount in tenge',
    contactError: 'Add a contact: a phone number, @name or email',
    urlError: 'There is a typo in the address: it should look like example.kz',
    photoError: 'The picture did not upload. Check your internet and try again, everything you filled in is still here.',
    denied: 'The changes were not accepted: only a moderator signed in with a code can edit an offer.',
    failed: 'It did not go through. Check your internet and try again, everything you filled in is still here.',
    leaveTitle: 'Leave without saving?',
    leaveText: 'Changes to the offer will be lost.',
    leave: 'Leave',
    stay: 'Keep editing',
  },
};

type PriceMode = 'free' | 'fixed' | 'request';

export interface ListingDraft {
  type: ListingType;
  title: string;
  description: string;
  category: string;
  photos: Photo[];
  schedule: string;
  format: Listing['format'];
  location: string;
  priceMode: PriceMode;
  /** Только цифры. */
  price: string;
  /** Подпись к цене как в базе, пустая строка — без неё. */
  period: string;
  spots: string;
  contact: string;
  registrationUrl: string;
  authorName: string;
  authorRole: string;
  verified: boolean;
}

const FILES = ['photos'] as const;
const digits = (value: string, length: number) => value.replace(/\D/g, '').slice(0, length);

/** Поля готового объявления для правки. */
export function listingDraft(row: ListingRow): ListingDraft {
  const priced = { price: row.price, priceNote: row.price_note ?? undefined };
  return {
    type: row.type,
    title: row.title,
    description: row.description,
    category: row.category,
    photos: row.cover_path ? keptPhotos(createClient(), [row.cover_path]) : [],
    schedule: row.schedule,
    format: row.format,
    location: row.location ?? '',
    priceMode: isPriceOnRequest(priced) ? 'request' : row.price ? 'fixed' : 'free',
    price: row.price ? String(row.price) : '',
    // Незнакомую подпись не теряем: она останется как есть, пока её не сменят.
    period: pricePeriod(row.price_note)?.stored ?? (row.price ? (row.price_note ?? '') : ''),
    spots: row.spots === null ? '' : String(row.spots),
    contact: row.contact,
    registrationUrl: row.registration_url ?? '',
    authorName: row.author_name,
    authorRole: row.author_role,
    verified: row.verified,
  };
}

/** От чьего имени можно размещать: секции школы не объявляет ученик. */
function allowedTypes(role: SchoolRole): ListingType[] {
  if (isStaff(role)) return LISTING_TYPES.map(({ id }) => id);
  if (role === 'teacher') return ['teacher-course', 'school-club'];
  if (role === 'center') return ['external-center'];
  return ['student-service'];
}

/** Подпись автора пишется по-русски: на другие языки её переводит authorRoleText. */
function ownRole(profile: { role: SchoolRole; grade: number | null }): string {
  if (profile.role === 'teacher') return 'учитель';
  if (profile.role === 'center') return 'учебный центр';
  return profile.grade ? `ученик ${profile.grade} класса` : 'ученик';
}

type Errors = Partial<Record<'title' | 'description' | 'category' | 'schedule' | 'location' | 'price' | 'contact' | 'registrationUrl', string>>;

export function ListingForm({
  profile,
  edit,
  onDone,
}: {
  profile: { id: string; name: string; role: SchoolRole; grade: number | null; org_contact?: string | null };
  /** Правка готового объявления. Без неё форма создаёт новое. */
  edit?: { id: string; draft: ListingDraft; onCancel: () => void };
  onDone: (listingId: string) => void;
}) {
  const { state } = useStore();
  const { language } = state;
  const t = TEXT[language];
  const staff = isStaff(profile.role);
  const types = allowedTypes(profile.role);
  const listId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const { draft, patch, dirty, restored, reset, finish } = useDraft<ListingDraft>(
    edit ? null : `listing:${profile.id}`,
    edit?.draft ?? {
      type: types[0],
      title: '',
      description: '',
      category: '',
      photos: [],
      schedule: '',
      format: 'offline',
      location: '',
      priceMode: 'free',
      price: '',
      period: PRICE_PERIODS[0].stored,
      spots: '',
      contact: profile.org_contact ?? '',
      registrationUrl: '',
      authorName: '',
      authorRole: '',
      verified: true,
    },
    FILES,
  );
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);

  function findErrors(): Errors {
    const errors: Errors = {};
    const length = draft.title.trim().length;
    if (length < 3 || length > 160) errors.title = t.titleError;
    // Модератор переносит чужие карточки: чего нет в источнике, он не выдумывает.
    if (!staff) {
      if (draft.description.trim().length < 20) errors.description = t.descriptionError;
      if (!draft.category.trim()) errors.category = t.categoryError;
      if (!draft.schedule.trim()) errors.schedule = t.scheduleError;
      if (draft.format !== 'online' && !draft.location.trim()) errors.location = t.placeError;
    }
    if (draft.priceMode === 'fixed' && !(Number(draft.price) > 0)) errors.price = t.amountError;
    if (draft.contact.trim().length < 5) errors.contact = t.contactError;
    if (draft.registrationUrl.trim() !== '' && normalizeSocialUrl(draft.registrationUrl) === null) errors.registrationUrl = t.urlError;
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
      type: draft.type,
      title: draft.title.trim(),
      description: draft.description.trim(),
      category: draft.category.trim(),
      cover_path: paths[0] ?? null,
      schedule: draft.schedule.trim(),
      format: draft.format,
      location: draft.location.trim() || null,
      price: draft.priceMode === 'fixed' ? Number(draft.price) : null,
      // Пустая цена без подписи читается как «бесплатно», поэтому «по запросу» пишется словами.
      price_note: draft.priceMode === 'request' ? PRICE_ON_REQUEST : draft.priceMode === 'fixed' ? draft.period || null : null,
      spots: draft.spots === '' ? null : Number(draft.spots),
      contact: draft.contact.trim(),
      registration_url: normalizeSocialUrl(draft.registrationUrl),
      ...(staff
        ? { author_name: draft.authorName.trim(), author_role: draft.authorRole.trim(), verified: draft.verified }
        : { author_name: profile.name, author_role: ownRole(profile), verified: false }),
    };
    // Строка возвращается обязательно: отказ политики приходит не ошибкой, а нулём строк.
    const { data, error } = edit
      ? await supabase.from('published_listings').update(row).eq('id', edit.id).select('id')
      : await supabase
          .from('published_listings')
          .insert({ ...row, admin_id: profile.id, status: staff ? 'approved' : 'pending' })
          .select('id');
    setSending(false);

    if (error || !data?.length) {
      if (error) console.error('published_listings', error.message);
      toast.error(isRefused(error) ? NO_RIGHTS[language].send : error ? t.failed : t.denied, { duration: 8000 });
      return;
    }
    finish();
    onDone(data[0].id as string);
  }

  async function cancel() {
    if (dirty && !(await confirmAction({ title: t.leaveTitle, text: t.leaveText, confirm: t.leave, cancel: t.stay, icon: 'pencil' }))) return;
    finish();
    edit?.onCancel();
  }

  const note = edit ? null : staff ? t.publishNote : t.proposeNote;
  const buttons = (className: string) => (
    <>
      <Button size="lg" type="submit" loading={sending} className={className}>
        {edit ? t.save : staff ? t.publish : t.propose}
      </Button>
      {edit && (
        <Button size="lg" variant="secondary" disabled={sending} onClick={() => void cancel()}>
          {t.cancel}
        </Button>
      )}
    </>
  );

  const periods = PRICE_PERIODS.map(({ stored, title }) => ({ value: stored, label: title[language] }));
  const ownPeriod = draft.period !== '' && !pricePeriod(draft.period);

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
          {types.length > 1 && (
            <Choices
              label={t.type}
              value={draft.type}
              onChange={(type) => patch({ type })}
              options={LISTING_TYPES.filter(({ id }) => types.includes(id)).map(({ id, icon, one }) => ({ value: id, icon, label: one[language] }))}
            />
          )}
          <TextField label={t.title} placeholder={t.titleExample} maxLength={160} value={draft.title} onChange={(title) => patch({ title })} error={errors.title} />
          <TextArea
            label={t.description}
            placeholder={t.descriptionExample}
            optional={staff}
            maxLength={3000}
            rows={4}
            value={draft.description}
            onChange={(description) => patch({ description })}
            error={errors.description}
          />
          <TextField
            label={t.category}
            placeholder={t.categoryExample}
            optional={staff}
            icon="tag"
            maxLength={80}
            list={listId}
            autoComplete="off"
            value={draft.category}
            onChange={(category) => patch({ category })}
            error={errors.category}
          />
          <datalist id={listId}>
            {t.categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
          <PhotosField label={t.photo} max={1} hint={draft.photos.length ? undefined : t.photoHint} value={draft.photos} onChange={(photos) => patch({ photos })} />
        </FormSection>

        <FormSection title={t.when}>
          <TextField
            label={t.schedule}
            placeholder={t.scheduleExample}
            optional={staff}
            icon="calendar"
            maxLength={160}
            value={draft.schedule}
            onChange={(schedule) => patch({ schedule })}
            error={errors.schedule}
          />
          <FieldShell id={`${listId}-format`} group label={t.format}>
            <Segmented
              label={t.format}
              size="lg"
              tone="soft"
              fill
              value={draft.format}
              onChange={(format) => patch({ format })}
              options={[
                { value: 'offline', label: t.offline },
                { value: 'online', label: t.online },
                { value: 'both', label: t.both },
              ]}
            />
          </FieldShell>
          <TextField
            label={draft.format === 'online' ? t.platform : t.place}
            placeholder={draft.format === 'online' ? t.platformExample : t.placeExample}
            optional={staff || draft.format === 'online'}
            icon={draft.format === 'online' ? 'globe' : 'pin'}
            maxLength={200}
            value={draft.location}
            onChange={(location) => patch({ location })}
            error={errors.location}
          />
        </FormSection>

        <FormSection title={t.terms}>
          <FieldShell id={`${listId}-price`} group label={t.price}>
            <Segmented
              label={t.price}
              size="lg"
              tone="soft"
              fill
              value={draft.priceMode}
              onChange={(priceMode) => patch({ priceMode })}
              options={[
                { value: 'free', label: t.free },
                { value: 'fixed', label: t.fixed },
                { value: 'request', label: t.request },
              ]}
            />
          </FieldShell>
          {draft.priceMode === 'fixed' && (
            <div className="aj-rise grid gap-6 sm:grid-cols-2">
              <TextField
                label={t.amount}
                inputMode="numeric"
                suffix={language === 'en' ? 'KZT' : 'тг'}
                placeholder="1500"
                value={draft.price}
                onChange={(price) => patch({ price: digits(price, 8) })}
                error={errors.price}
              />
              <SelectField
                label={t.period}
                value={draft.period}
                onChange={(period) => patch({ period })}
                options={[...(ownPeriod ? [{ value: draft.period, label: draft.period }] : []), ...periods]}
                placeholder={t.once}
              />
            </div>
          )}
          <TextField
            label={t.spots}
            hint={t.spotsHint}
            optional
            icon="users"
            inputMode="numeric"
            placeholder="8"
            value={draft.spots}
            onChange={(spots) => patch({ spots: digits(spots, 4) })}
          />
        </FormSection>

        <FormSection title={t.contacts}>
          <TextField
            label={t.contact}
            hint={t.contactHint}
            placeholder={t.contactExample}
            icon="phone"
            maxLength={200}
            value={draft.contact}
            onChange={(contact) => patch({ contact })}
            error={errors.contact}
          />
          <TextField
            label={t.link}
            hint={t.linkHint}
            placeholder={t.linkExample}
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
        </FormSection>

        {staff && (
          <FormSection title={t.author}>
            <div className="grid gap-6 sm:grid-cols-2">
              <TextField label={t.authorName} placeholder={t.authorNameExample} optional maxLength={120} value={draft.authorName} onChange={(authorName) => patch({ authorName })} />
              <TextField label={t.authorRole} placeholder={t.authorRoleExample} optional maxLength={120} value={draft.authorRole} onChange={(authorRole) => patch({ authorRole })} />
            </div>
            <SwitchRow icon="shieldCheck" label={t.verified} hint={t.verifiedHint} checked={draft.verified} onChange={(verified) => patch({ verified })} />
          </FormSection>
        )}
      </div>

      <aside className="min-w-0 lg:sticky lg:top-24">
        <h2 className="mb-3 text-[15px] font-bold text-ink-2">{t.preview}</h2>
        <div inert className="max-w-[420px]">
          <ListingCard
            variant="card"
            lang={language}
            listing={{
              id: 'preview',
              type: draft.type,
              title: draft.title.trim() || t.previewTitle,
              authorName: staff ? draft.authorName.trim() : profile.name,
              authorRole: staff ? draft.authorRole.trim() : ownRole(profile),
              description: draft.description,
              category: draft.category,
              // Пока сумма не вписана, карточка показывает ту же, что в подсказке поля.
              price: draft.priceMode === 'fixed' ? Number(draft.price) || 1500 : null,
              priceNote: draft.priceMode === 'request' ? PRICE_ON_REQUEST : draft.priceMode === 'fixed' ? draft.period || undefined : undefined,
              format: draft.format,
              schedule: draft.schedule.trim(),
              location: draft.location,
              contact: draft.contact,
              spots: draft.spots === '' ? undefined : Number(draft.spots),
              verified: staff && draft.verified,
              coverUrl: draft.photos[0]?.url ?? null,
            }}
          />
        </div>
        {note && <p className="mt-4 max-w-[420px] text-[15px] leading-snug text-ink-2">{note}</p>}
        <div className="mt-5 hidden flex-col gap-2.5 lg:flex">{buttons('w-full')}</div>
      </aside>

      <ActionBar>{buttons('min-w-0 flex-1 px-4')}</ActionBar>
    </form>
  );
}
