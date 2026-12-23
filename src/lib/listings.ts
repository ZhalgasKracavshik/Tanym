/**
 * Маркетплейс возможностей: секции, курсы, репетиторство и волонтёрство.
 *
 * Четыре типа объявлений живут в одной ленте намеренно. Для ученика это один
 * вопрос — «чем ещё можно заняться и у кого поучиться», и разносить его по
 * четырём разделам значило бы заставить искать в четырёх местах. Разделение
 * даёт фильтр, а не отдельные страницы.
 *
 * Важная деталь: объявления от учеников и учителей помечаются как ожидающие
 * проверки. В школьной среде публикация без модерации — прямой путь к тому,
 * что через платформу начнут продавать что попало.
 */

import type { Language } from './types';
import type { IconName } from '@/components/Icon';

export type ListingType = 'school-club' | 'teacher-course' | 'student-service' | 'external-center';

export const LISTING_TYPES: {
  id: ListingType;
  icon: IconName;
  /** Весь раздел: «Секции школы». */
  title: Record<Language, string>;
  /** Одно объявление: «Секция школы». */
  one: Record<Language, string>;
  description: Record<Language, string>;
}[] = [
  {
    id: 'school-club',
    icon: 'school',
    title: { ru: 'Секции школы', kk: 'Мектеп үйірмелері', en: 'School clubs' },
    one: { ru: 'Секция школы', kk: 'Мектеп үйірмесі', en: 'School club' },
    description: {
      ru: 'Бесплатные кружки и клубы внутри школы',
      kk: 'Мектеп ішіндегі тегін үйірмелер мен клубтар',
      en: 'Free clubs and societies inside the school',
    },
  },
  {
    id: 'teacher-course',
    icon: 'presentation',
    title: { ru: 'Курсы учителей', kk: 'Мұғалім курстары', en: 'Teacher courses' },
    one: { ru: 'Курс учителя', kk: 'Мұғалім курсы', en: 'Teacher course' },
    description: {
      ru: 'Дополнительные занятия, которые ведут школьные учителя',
      kk: 'Мектеп мұғалімдері жүргізетін қосымша сабақтар',
      en: 'Extra lessons run by school teachers',
    },
  },
  {
    id: 'student-service',
    icon: 'backpack',
    title: { ru: 'От учеников', kk: 'Оқушылардан', en: 'From students' },
    one: { ru: 'От ученика', kk: 'Оқушыдан', en: 'From a student' },
    description: {
      ru: 'Помощь старшеклассников и волонтёрские команды',
      kk: 'Жоғары сынып оқушыларының көмегі және волонтёр командалары',
      en: 'Peer tutoring and volunteer teams',
    },
  },
  {
    id: 'external-center',
    icon: 'building',
    title: { ru: 'Внешние центры', kk: 'Сыртқы орталықтар', en: 'External centres' },
    one: { ru: 'Внешний центр', kk: 'Сыртқы орталық', en: 'External centre' },
    description: {
      ru: 'Учебные центры города, на правах рекламы',
      kk: 'Қаладағы оқу орталықтары, жарнама ретінде',
      en: 'City learning centres, paid placements',
    },
  },
];

export interface Listing {
  id: string;
  type: ListingType;
  title: string;
  /** Кто ведёт: имя и роль. Для ученика указывается класс. */
  authorName: string;
  authorRole: string;
  description: string;
  /** Направление: предмет, спорт, творчество и т.д. */
  category: string;
  /** Цена в тенге. null без подписи: бесплатно, null с подписью: цену назовут по запросу. */
  price: number | null;
  priceNote?: string;
  format: 'online' | 'offline' | 'both';
  schedule: string;
  /** Где проходит: адрес или «онлайн». */
  location?: string | null;
  /** Как связаться: телефон, WhatsApp или адрес, который оставил автор. */
  contact: string;
  /** Свободных мест, если набор ограничен. */
  spots?: number;
  /**
   * Проверено ли объявление школой. Непроверенные показываются с плашкой:
   * ученик должен видеть разницу между секцией школы и чьим-то предложением.
   */
  verified: boolean;
  /** Готовая ссылка на обложку. Нет — карточка рисует цветную плашку. */
  coverUrl?: string | null;
}

/*
  Подпись к цене в базе лежит текстом, по-русски: так её писали обе прежние
  формы. Здесь она узнаётся на любом языке и показывается на языке читателя,
  а незнакомая подпись остаётся как есть.
*/
export const PRICE_PERIODS: { stored: string; also: string[]; title: Record<Language, string> }[] = [
  { stored: 'за занятие', also: ['за урок', 'сабағына'], title: { ru: 'за занятие', kk: 'бір сабағына', en: 'per lesson' } },
  { stored: 'за час', also: ['сағатына'], title: { ru: 'за час', kk: 'сағатына', en: 'per hour' } },
  { stored: 'в месяц', also: ['за месяц', 'айына', 'monthly'], title: { ru: 'в месяц', kk: 'айына', en: 'per month' } },
  { stored: 'за курс', also: ['за весь курс', 'курсқа'], title: { ru: 'за курс', kk: 'бүкіл курсқа', en: 'per course' } },
  { stored: 'в год', also: ['за год', 'жылына', 'yearly'], title: { ru: 'в год', kk: 'жылына', en: 'per year' } },
];

export const PRICE_ON_REQUEST = 'По запросу';

const same = (a: string, b: string) => a.trim().toLocaleLowerCase('ru') === b.trim().toLocaleLowerCase('ru');

export function pricePeriod(note: string | null | undefined) {
  if (!note) return undefined;
  return PRICE_PERIODS.find((period) => [period.stored, ...period.also, ...Object.values(period.title)].some((name) => same(name, note)));
}

type Priced = Pick<Listing, 'price' | 'priceNote'>;

/** Цены нет, но есть подпись: её называют после разговора, это не «бесплатно». */
export const isPriceOnRequest = ({ price, priceNote }: Priced) => price === null && !!priceNote?.trim();
export const isFree = (listing: Priced) => !listing.price && !isPriceOnRequest(listing);

const PRICE_TEXT: Record<Language, { free: string; request: string; currency: string }> = {
  ru: { free: 'Бесплатно', request: 'Цена по запросу', currency: 'тг' },
  kk: { free: 'Тегін', request: 'Бағасы сұрау бойынша', currency: 'тг' },
  en: { free: 'Free', request: 'Price on request', currency: 'KZT' },
};

/** Цена и подпись к ней порознь: «12 000 тг» и «в месяц». */
export function priceParts(listing: Priced, language: Language): { main: string; note?: string } {
  const text = PRICE_TEXT[language];
  if (isPriceOnRequest(listing)) return { main: text.request };
  if (!listing.price) return { main: text.free };
  return {
    main: `${listing.price.toLocaleString(language === 'en' ? 'en-US' : 'ru-RU')} ${text.currency}`,
    note: pricePeriod(listing.priceNote)?.title[language] ?? (listing.priceNote?.trim() || undefined),
  };
}

/** «12 000 тг в месяц», «Бесплатно», «Цена по запросу». */
export function priceText(listing: Priced, language: Language): string {
  const { main, note } = priceParts(listing, language);
  if (!note) return main;
  if (!pricePeriod(listing.priceNote)) return `${main}, ${note}`;
  return language === 'kk' ? `${note} ${main}` : `${main} ${note}`;
}

/** Кто размещает от своего имени: хранится по-русски, читается на своём языке. */
export function authorRoleText(role: string, language: Language): string {
  const grade = role.match(/^ученик\s+(?:(\d{1,2})\s+)?класса$/i);
  if (grade) {
    const n = grade[1];
    if (!n) return { ru: 'ученик', kk: 'оқушы', en: 'student' }[language];
    return { ru: `ученик ${n} класса`, kk: `${n}-сынып оқушысы`, en: `grade ${n} student` }[language];
  }
  if (same(role, 'ученик')) return { ru: 'ученик', kk: 'оқушы', en: 'student' }[language];
  if (same(role, 'учитель')) return { ru: 'учитель', kk: 'мұғалім', en: 'teacher' }[language];
  if (same(role, 'учебный центр')) return { ru: 'учебный центр', kk: 'оқу орталығы', en: 'learning centre' }[language];
  return role;
}
