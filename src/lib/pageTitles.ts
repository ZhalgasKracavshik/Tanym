/**
 * Заголовок вкладки и описание разделов.
 *
 * Раньше он был только у афиши и политики данных: у остальных страниц
 * вкладка, история и закладки назывались одинаково, именем сайта.
 * Название сайта добавляет шаблон, поэтому здесь только имя раздела.
 */

import type { Metadata } from 'next';
import type { Dict } from './i18n';
import { DEFAULT_LOCALE, isUrlLocale, languageFromLocale, localeAlternates } from './locale';
import { SITE_NAME } from './site';
import type { Language } from './types';

const TITLES = {
  login: { ru: 'Вход', kk: 'Кіру', en: 'Log in' },
  register: { ru: 'Регистрация', kk: 'Тіркелу', en: 'Sign up' },
  forgotPassword: { ru: 'Забыли пароль', kk: 'Құпия сөзді қалпына келтіру', en: 'Forgot password' },
  resetPassword: { ru: 'Новый пароль', kk: 'Жаңа құпия сөз', en: 'New password' },
  mfa: { ru: 'Код подтверждения', kk: 'Растау коды', en: 'Confirmation code' },
  onboarding: { ru: 'Первые шаги', kk: 'Алғашқы қадамдар', en: 'First steps' },
  dashboard: { ru: 'Мой путь', kk: 'Менің жолым', en: 'My path' },
  events: {
    ru: 'Афиша олимпиад, конкурсов и курсов для школьников',
    kk: 'Оқушыларға арналған олимпиадалар, байқаулар мен курстар афишасы',
    en: 'Olympiads, contests and courses for school students',
  },
  event: { ru: 'Событие', kk: 'Іс-шара', en: 'Event' },
  newEvent: { ru: 'Новое событие', kk: 'Жаңа іс-шара', en: 'New event' },
  marketplace: { ru: 'Возможности', kk: 'Мүмкіндіктер', en: 'Opportunities' },
  listing: { ru: 'Объявление', kk: 'Хабарландыру', en: 'Listing' },
  newListing: { ru: 'Новое объявление', kk: 'Жаңа хабарландыру', en: 'New listing' },
  archive: { ru: 'Архив заданий', kk: 'Тапсырмалар мұрағаты', en: 'Task archive' },
  material: { ru: 'Материал', kk: 'Материал', en: 'Material' },
  newMaterial: { ru: 'Новый материал', kk: 'Жаңа материал', en: 'New material' },
  city: { ru: 'Мой город', kk: 'Менің қалам', en: 'My city' },
  achievements: { ru: 'Достижения', kk: 'Жетістіктер', en: 'Achievements' },
  family: { ru: 'Дети', kk: 'Балалар', en: 'Children' },
  friends: { ru: 'Друзья', kk: 'Достар', en: 'Friends' },
  person: { ru: 'Профиль ученика', kk: 'Оқушы профилі', en: 'Student profile' },
  profile: { ru: 'Профиль', kk: 'Профиль', en: 'Profile' },
  settings: { ru: 'Настройки', kk: 'Баптаулар', en: 'Settings' },
  school: { ru: 'Школа', kk: 'Мектеп', en: 'School' },
  schoolPoster: { ru: 'Плакат для школы', kk: 'Мектепке арналған плакат', en: 'School poster' },
  schoolInvite: { ru: 'Приглашение от школы', kk: 'Мектептен шақыру', en: 'School invitation' },
  consent: { ru: 'Согласие родителя', kk: 'Ата-ананың келісімі', en: 'Parental consent' },
  notFound: { ru: 'Страница не найдена', kk: 'Бет табылмады', en: 'Page not found' },
  publish: { ru: 'Опубликовать', kk: 'Жариялау', en: 'Publish' },
  admin: { ru: 'Админка', kk: 'Админка', en: 'Admin' },
  moderation: { ru: 'Модерация', kk: 'Модерация', en: 'Moderation' },
  content: { ru: 'Контент', kk: 'Контент', en: 'Content' },
  people: { ru: 'Люди и роли', kk: 'Адамдар мен рөлдер', en: 'People and roles' },
} satisfies Record<string, Dict<string>>;

export type PageKey = keyof typeof TITLES;

/** Превью ссылки: язык и картинка (собирает scripts/city3d/share.mjs). */
export const OG_LOCALE: Dict<string> = { ru: 'ru_KZ', kk: 'kk_KZ', en: 'en_US' };
export const OG_IMAGE: Dict<{ url: string; width: number; height: number; alt: string }> = {
  ru: { url: '/og.jpg', width: 1200, height: 630, alt: 'Афиша олимпиад и конкурсов' },
  kk: { url: '/og-kz.jpg', width: 1200, height: 630, alt: 'Олимпиадалар мен байқаулар афишасы' },
  en: { url: '/og-en.jpg', width: 1200, height: 630, alt: 'Olympiads and contests' },
};

/** Название вместе с шаблоном: иначе вложенные страницы остались бы без имени сайта. */
export function pageTitle(title: string): Metadata['title'] {
  return { default: title, template: `%s | ${SITE_NAME}` };
}

export function languageOfParams(lang: string): Language {
  return languageFromLocale(isUrlLocale(lang) ? lang : DEFAULT_LOCALE);
}

type Props = { params: Promise<{ lang: string }> };

/**
 * `generateMetadata` раздела. `path` указывают публичные страницы: у них
 * свой canonical. Остальные закрыты входом, поисковику там делать нечего.
 */
export function sectionMetadata(key: PageKey, { path, description }: { path?: string; description?: Dict<string> } = {}) {
  return async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { lang } = await params;
    const language = languageOfParams(lang);
    return {
      title: pageTitle(TITLES[key][language]),
      ...(description && { description: description[language] }),
      ...(path ? { alternates: localeAlternates(path, lang) } : { robots: { index: false } }),
    };
  };
}
