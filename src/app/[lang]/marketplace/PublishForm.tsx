'use client';

/**
 * Размещение собственного объявления учеником или учителем.
 *
 * Уходит на модерацию в Supabase (status='pending'), а не сразу в общий
 * список: admin одобряет или отклоняет прямо на сайте (/admin), без выхода
 * в Supabase Dashboard. Раньше это было чисто локальным состоянием
 * (state.myListings) — «отправлено на проверку» никуда не доходило,
 * потому что проверять было некому.
 */

import type { SchoolRole } from '@/lib/roles';
import { useState } from 'react';
import { LISTING_TYPES } from '@/lib/listings';
import { normalizeSocialUrl } from '@/lib/social';
import type { ListingType } from '@/lib/listings';
import type { Language } from '@/lib/types';
import { createClient } from '@/lib/supabase/client';
import { Icon } from '@/components/Icon';
import { ImageField } from '@/components/ImageField';
import { Alert, Button, Panel } from '@/components/ui';
import { coverExtension } from '@/lib/storageKey';

const TEXT = {
  ru: {
    open: 'Разместить своё объявление',
    heading: 'Новое объявление',
    typeLabel: 'Тип объявления',
    titleLabel: 'Заголовок',
    titlePlaceholder: 'Например, помогу с алгеброй, 7–9 класс',
    descriptionLabel: 'Описание',
    descriptionPlaceholder: 'Что именно предлагаешь, для кого и почему тебе можно доверять',
    categoryLabel: 'Направление',
    categoryPlaceholder: 'Математика, спорт, волонтёрство…',
    formatLabel: 'Формат',
    online: 'Онлайн',
    offline: 'Очно',
    both: 'Очно и онлайн',
    freeLabel: 'Бесплатно',
    priceTitle: 'Стоимость',
    priceOnRequest: 'По запросу',
    priceFixed: 'Фиксированная',
    contactLabel: 'Контакт для учеников',
    contactPlaceholder: 'Телефон, WhatsApp или адрес',
    contactHint: 'По нему с вами свяжутся. Показывается на странице объявления.',
    spotsLabel: 'Свободных мест (необязательно)',
    spotsPlaceholder: 'Например, 8',
    priceLabel: 'Цена за занятие, тг',
    pricePlaceholder: '1500',
    scheduleLabel: 'Когда',
    schedulePlaceholder: 'Например, суббота 11:00–13:00',
    locationLabel: 'Где проходит',
    locationPlaceholder: 'Астана, Кабанбай батыра 53 — или «онлайн»',
    linkLabel: 'Ссылка для записи (необязательно)',
    linkPlaceholder: 'https://',
    linkHint: 'Сайт, форма записи или страница в соцсети.',
    coverLabel: 'Изображение',
    coverHint: 'Карточка без картинки покажет цветную плашку.',
    coverFailed: 'Не удалось загрузить изображение. Попробуйте другое.',
    submit: 'Отправить на проверку',
    cancel: 'Отмена',
    published: 'Объявление отправлено на проверку школе.',
    studentTypesOnly: 'Ученики публикуют от своего имени. Секции школы размещает администрация.',
    error: 'Не получилось отправить. Проверьте поля.',
  },
} as const;

const INPUT =
  'w-full rounded-xl border border-transparent bg-surface-2 px-4 py-2.5 text-ink-900 outline-none transition-all duration-150 focus:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500';

interface Profile {
  id: string;
  name: string;
  // SchoolAuthGate типизирует роль как student|teacher|admin в общем случае,
  // хотя сюда admin никогда не попадёт — requireRole на странице это
  // гарантирует раньше, чем этот компонент вообще отрендерится.
  role: SchoolRole;
  grade: number | null;
}

export function PublishForm({ language, profile, defaultContact }: {
  language: Language;
  profile: Profile;
  /** Контакт из профиля организации — подставляется в поле. */
  defaultContact?: string | null;
}) {
  const t = TEXT.ru;

  const [open, setOpen] = useState(true);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);

  /*
    Тип по умолчанию — первый разрешённый роли. Раньше всегда стоял
    student-service: учителю он не доступен, ни одна кнопка не была
    выбрана, а объявление уходило с плашкой «От учеников».
  */
  const [type, setType] = useState<ListingType>(() =>
    profile.role === 'teacher' ? 'teacher-course' : profile.role === 'center' ? 'external-center' : 'student-service'
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [format, setFormat] = useState<'online' | 'offline' | 'both'>('offline');
  /*
    Цена бывает трёх видов, а не двух.

    Раньше выбор был между «бесплатно» и числом, и число требовалось
    обязательно. Для учебного центра это не работает: стоимость зависит от
    программы и её называют после разговора. Люди обходили это, вписывая
    «требует консультирование» в поле «Когда» — то есть форма заставляла
    портить другое поле.
  */
  const [priceMode, setPriceMode] = useState<'free' | 'fixed' | 'request'>('free');
  const [price, setPrice] = useState('');
  const [schedule, setSchedule] = useState('');
  const [spots, setSpots] = useState('');
  const [location, setLocation] = useState('');
  const [link, setLink] = useState('');
  const [cover, setCover] = useState<File | null>(null);
  /*
    Контакт подставляется из профиля организации: она его уже вводила при
    регистрации, и просить снова — значит собирать расхождения между тем,
    что в профиле, и тем, что в объявлении.
  */
  const [contact, setContact] = useState(defaultContact ?? '');

  /**
   * Ученик публикует только от своего имени.
   *
   * «Секции школы» — это официальный кружок, за который отвечает школа,
   * и объявление от ученика с такой плашкой выглядело бы как заявление
   * от лица школы. Раньше этот тип был ученику доступен — теперь нет.
   *
   * Внешний центр публикует только свой тип и, как ученик с учителем,
   * отправляет объявление на проверку: администрация решает, пускать ли
   * коммерческое предложение к школьникам.
   */
  const allowedTypes = LISTING_TYPES.filter((item) => {
    if (profile.role === 'teacher') return item.id === 'teacher-course' || item.id === 'school-club';
    if (profile.role === 'center') return item.id === 'external-center';
    return item.id === 'student-service';
  });

  const canSave =
    title.trim() !== '' &&
    description.trim() !== '' &&
    category.trim() !== '' &&
    schedule.trim() !== '' &&
    location.trim() !== '' &&
    contact.trim().length >= 5 &&
    (priceMode !== 'fixed' || Number(price) > 0);

  /**
   * Кладёт обложку в бакет и возвращает путь.
   *
   * undefined — настоящая ошибка загрузки, null — картинки просто нет.
   * Разделять важно: публикацию без обложки останавливать не за что, а
   * публикацию с потерянной обложкой — есть.
   */
  async function uploadCover(supabase: ReturnType<typeof createClient>) {
    if (!cover) return null;
    const extension = coverExtension(cover.name);
    const path = `${profile.id}/${Date.now()}-${Math.round(Math.random() * 1e6)}.${extension}`;
    const { error: uploadError } = await supabase.storage.from('card-covers').upload(path, cover);
    return uploadError ? undefined : path;
  }

  async function save() {
    setSending(true);
    setError(false);

    const supabase = createClient();

    const coverPath = await uploadCover(supabase);
    if (coverPath === undefined) {
      setSending(false);
      setError(true);
      return;
    }

    const { error: insertError } = await supabase.from('published_listings').insert({
      cover_path: coverPath,
      admin_id: profile.id,
      status: 'pending',
      type,
      title: title.trim(),
      author_name: profile.name,
      author_role:
        profile.role === 'teacher'
          ? 'учитель'
          : profile.role === 'center'
            ? 'учебный центр'
            : `ученик ${profile.grade ?? ''} класса`,
      description: description.trim(),
      category: category.trim(),
      price: priceMode === 'fixed' ? Number(price) : null,
      /*
        Подпись к цене несёт смысл сама по себе: пустая цена без неё
        читается как «бесплатно», а это разные вещи.
      */
      price_note: priceMode === 'fixed' ? 'за час' : priceMode === 'request' ? t.priceOnRequest : null,
      format,
      schedule: schedule.trim(),
      location: location.trim(),
      /*
        Ссылка нормализуется здесь, а не на странице объявления: адрес без
        схемы («centr.kz») браузер считает относительным путём и уводит
        внутрь AltynJol вместо сайта центра.
      */
      registration_url: link.trim() === '' ? null : normalizeSocialUrl(link.trim()),
      spots: spots.trim() === '' ? null : Number(spots),
      contact: contact.trim(),
      verified: false,
    });

    setSending(false);
    if (insertError) {
      setError(true);
      return;
    }

    setTitle('');
    setDescription('');
    setCategory('');
    setPrice('');
    setSchedule('');
    setPriceMode('free');
    setSpots('');
    setLocation('');
    setLink('');
    setCover(null);
    setSaved(true);
    setOpen(false);
  }

  if (!open) {
    return (
      <div>
        {saved && (
          <div className="mb-4">
            <Alert tone="success">{t.published}</Alert>
          </div>
        )}
        <Button onClick={() => setOpen(true)}>
          <Icon name="plus" size={18} />
          {t.open}
        </Button>
      </div>
    );
  }

  /*
    Форма лежит на панели, а не на карточке.

    Карточка означает самодостаточную единицу, которую можно мысленно перенести
    на другой экран: объявление, событие. Форма размещения существует только
    здесь и только пока она открыта, поэтому ей достаточно рамки без тени.
  */
  return (
    <Panel className="space-y-4 p-5 sm:p-6">
      <h3 className="font-medium text-ink-900">{t.heading}</h3>

      <div>
        <span className="mb-2 block text-sm font-semibold text-ink-800">{t.typeLabel}</span>
        <div className="grid gap-2 sm:grid-cols-2">
          {allowedTypes.map((item) => (
            <button
              key={item.id}
              onClick={() => setType(item.id)}
              aria-pressed={type === item.id}
              className={`flex items-center gap-2 rounded-xl border-2 p-3 text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-brand-500 ${
                type === item.id
                  ? 'border-brand-500 bg-brand-50'
                  : 'border-ink-200 hover:border-brand-300 hover:shadow-[var(--shadow-lift)]'
              }`}
            >
              <Icon name={item.icon} size={18} />
              <span className="text-sm font-semibold text-ink-800">{item.title[language]}</span>
            </button>
          ))}
        </div>
        {profile.role !== 'teacher' && <p className="mt-2 text-xs text-ink-400">{t.studentTypesOnly}</p>}
      </div>

      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-ink-800">{t.titleLabel}</span>
        <input
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t.titlePlaceholder}
          className={INPUT}
        />
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-ink-800">{t.descriptionLabel}</span>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          placeholder={t.descriptionPlaceholder}
          className={INPUT}
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-ink-800">{t.categoryLabel}</span>
          <input
            type="text"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder={t.categoryPlaceholder}
            className={INPUT}
          />
        </label>

        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-ink-800">{t.formatLabel}</span>
          <select
            value={format}
            onChange={(event) => setFormat(event.target.value as 'online' | 'offline' | 'both')}
            className={INPUT}
          >
            <option value="offline">{t.offline}</option>
            <option value="online">{t.online}</option>
            <option value="both">{t.both}</option>
          </select>
        </label>
      </div>

      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-ink-800">{t.scheduleLabel}</span>
        <input
          type="text"
          value={schedule}
          onChange={(event) => setSchedule(event.target.value)}
          placeholder={t.schedulePlaceholder}
          className={INPUT}
        />
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-ink-800">{t.locationLabel}</span>
        <input
          type="text"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          placeholder={t.locationPlaceholder}
          maxLength={200}
          className={INPUT}
        />
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-medium text-ink-800">{t.contactLabel}</span>
        <input
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          placeholder={t.contactPlaceholder}
          maxLength={200}
          className={INPUT}
        />
        <span className="mt-1.5 block text-xs text-ink-400">{t.contactHint}</span>
      </label>

      <label className="block">
        <span className="mb-2 block text-sm font-medium text-ink-800">{t.spotsLabel}</span>
        <input
          type="number"
          min={0}
          value={spots}
          onChange={(event) => setSpots(event.target.value)}
          placeholder={t.spotsPlaceholder}
          className={INPUT}
        />
      </label>

      <div>
        <span className="mb-2 block text-sm font-medium text-ink-800">{t.priceTitle}</span>
        {/*
          Три кнопки вместо галочки «бесплатно». Галочка предлагала выбор
          из двух, а видов цены три, и третий — «назовём после разговора» —
          у учебных центров самый частый.
        */}
        <div className="flex flex-wrap gap-2">
          {(['free', 'request', 'fixed'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setPriceMode(mode)}
              aria-pressed={priceMode === mode}
              className={`rounded-[var(--radius-pill)] border px-4 py-2 text-sm font-medium transition-colors ${
                priceMode === mode
                  ? 'border-transparent bg-marker text-on-marker'
                  : 'border-ink-200 bg-surface text-ink-700 hover:border-ink-400'
              }`}
            >
              {mode === 'free' ? t.freeLabel : mode === 'request' ? t.priceOnRequest : t.priceFixed}
            </button>
          ))}
        </div>

        {priceMode === 'fixed' && (
          <label className="mt-4 block">
            <span className="mb-2 block text-sm font-medium text-ink-800">{t.priceLabel}</span>
            <input
              type="number"
              min={0}
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder={t.pricePlaceholder}
              className={INPUT}
            />
          </label>
        )}
      </div>

      <label className="block">
        <span className="mb-2 block text-sm font-medium text-ink-800">{t.linkLabel}</span>
        <input
          type="url"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          placeholder={t.linkPlaceholder}
          maxLength={300}
          className={INPUT}
        />
        <span className="mt-1.5 block text-xs text-ink-400">{t.linkHint}</span>
      </label>

      <ImageField file={cover} onChange={setCover} label={t.coverLabel} hint={t.coverHint} />

      {error && <Alert tone="danger">{t.error}</Alert>}

      <div className="flex flex-wrap gap-3">
        <Button onClick={save} disabled={!canSave || sending}>
          {t.submit}
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          {t.cancel}
        </Button>
      </div>
    </Panel>
  );
}
