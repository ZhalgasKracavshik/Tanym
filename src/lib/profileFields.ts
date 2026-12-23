/**
 * Справочники профиля: уровень подготовки, интересы, расписание.
 *
 * Списки закрытые, а не свободный ввод. Свободные теги в школе быстро
 * превращаются в «матеша», «Матем.» и «математика» — тремя разными
 * строками, по которым уже ничего не порекомендуешь. Закрытый список
 * заодно позволяет серверу отвергнуть всё, чего в нём нет.
 */

/**
 * Уровень подготовки — самооценка ученика.
 *
 * Не Junior/Middle/Senior: эта шкала пришла из переподготовки взрослых и
 * девятикласснику ничего не говорит — он не «джун по физике». Формулировки
 * описывают отношение к предмету, а не должность.
 */
export const KNOWLEDGE_LEVELS = [
  { id: 'beginner', title: 'Начинаю', hint: 'Только знакомлюсь с темой' },
  { id: 'growing', title: 'Разбираюсь', hint: 'Понимаю основы, нужна практика' },
  { id: 'confident', title: 'Уверенно', hint: 'Решаю большинство задач без подсказок' },
  { id: 'advanced', title: 'Углублённо', hint: 'Готовлюсь к олимпиадам' },
] as const;

export type KnowledgeLevel = (typeof KNOWLEDGE_LEVELS)[number]['id'];

/**
 * Направления интересов.
 *
 * Шире школьных предметов намеренно: `subject_ids` отвечает за то, по чему
 * строится учебный план, а здесь — за то, что человеку интересно вообще,
 * включая внешкольное. По этому подбираются кружки, олимпиады и события.
 */
export const INTERESTS = [
  { id: 'programming', title: 'Программирование' },
  { id: 'math', title: 'Математика' },
  { id: 'physics', title: 'Физика' },
  { id: 'chemistry', title: 'Химия' },
  { id: 'biology', title: 'Биология и медицина' },
  { id: 'robotics', title: 'Робототехника' },
  { id: 'design', title: 'Дизайн' },
  { id: 'languages', title: 'Языки' },
  { id: 'history', title: 'История и право' },
  { id: 'economics', title: 'Экономика' },
  { id: 'ecology', title: 'Экология' },
  { id: 'media', title: 'Журналистика и медиа' },
  { id: 'music', title: 'Музыка' },
  { id: 'sport', title: 'Спорт' },
  { id: 'entrepreneurship', title: 'Предпринимательство' },
] as const;

export type InterestId = (typeof INTERESTS)[number]['id'];

/** Дни недели: 1 — понедельник, 0 — воскресенье, как в JS `getDay()`. */
export const WEEKDAYS = [
  { id: 1, short: 'Пн' },
  { id: 2, short: 'Вт' },
  { id: 3, short: 'Ср' },
  { id: 4, short: 'Чт' },
  { id: 5, short: 'Пт' },
  { id: 6, short: 'Сб' },
  { id: 0, short: 'Вс' },
] as const;

export const STUDY_TIMES = [
  { id: 'morning', title: 'Утром', hint: 'до уроков' },
  { id: 'afternoon', title: 'Днём', hint: 'сразу после школы' },
  { id: 'evening', title: 'Вечером', hint: 'после 18:00' },
] as const;

export type StudyTime = (typeof STUDY_TIMES)[number]['id'];

/** За сколько минут напоминать. null — не напоминать вовсе. */
export const REMINDER_LEADS = [15, 60, 180, 1440] as const;

export function reminderLabel(minutes: number): string {
  if (minutes < 60) return `за ${minutes} минут`;
  if (minutes < 1440) {
    const hours = minutes / 60;
    return hours === 1 ? 'за час' : `за ${hours} часа`;
  }
  return 'за сутки';
}

/**
 * Приводит телефон к хранимому виду или отвергает.
 *
 * Не строгая проверка казахстанского формата: ученик может дать номер
 * родителя, номер другой страны или записать его как привык. Смысл здесь
 * только в том, чтобы в колонку не попал абзац текста, — поэтому оставляем
 * цифры и плюс и смотрим на длину.
 */
export function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;

  /*
    Сначала проверяем, из чего вообще состоит строка, и только потом
    вынимаем цифры. Обратный порядок молча склеивал «+7 (700) 123-45-67
    доб. 12» в +7700123456712 — четырнадцать цифр, длина в допустимых
    границах, номер выглядит настоящим и при этом неверен. Отказать
    честнее, чем испортить: человек поправит ввод, а неправильный номер
    он бы не заметил никогда.
  */
  if (!/^[+\d\s()-]+$/.test(trimmed)) return null;

  // Плюс имеет смысл только первым символом — это код страны.
  if (trimmed.slice(1).includes('+')) return null;

  const bare = trimmed.replace(/\D/g, '');
  if (bare.length < 10 || bare.length > 15) return null;

  return trimmed.startsWith('+') ? `+${bare}` : bare;
}

type L3 = { ru: string; kk: string; en: string };

/** Названия интересов на трёх языках: id стабильны, подписи переводим тут. */
const INTEREST_I18N: Record<InterestId, Omit<L3, 'ru'>> = {
  programming: { kk: 'Бағдарламалау', en: 'Programming' },
  math: { kk: 'Математика', en: 'Math' },
  physics: { kk: 'Физика', en: 'Physics' },
  chemistry: { kk: 'Химия', en: 'Chemistry' },
  biology: { kk: 'Биология және медицина', en: 'Biology and medicine' },
  robotics: { kk: 'Робототехника', en: 'Robotics' },
  design: { kk: 'Дизайн', en: 'Design' },
  languages: { kk: 'Тілдер', en: 'Languages' },
  history: { kk: 'Тарих және құқық', en: 'History and law' },
  economics: { kk: 'Экономика', en: 'Economics' },
  ecology: { kk: 'Экология', en: 'Ecology' },
  media: { kk: 'Журналистика және медиа', en: 'Journalism and media' },
  music: { kk: 'Музыка', en: 'Music' },
  sport: { kk: 'Спорт', en: 'Sport' },
  entrepreneurship: { kk: 'Кәсіпкерлік', en: 'Entrepreneurship' },
};

export function interestTitle(id: string, lang: keyof L3): string | null {
  const item = INTERESTS.find((entry) => entry.id === id);
  if (!item) return null;
  return lang === 'ru' ? item.title : INTEREST_I18N[item.id][lang];
}

/**
 * Свои интересы — сверх готового списка.
 *
 * Список закрыт ради подбора событий, но человеку интересно больше, чем
 * пятнадцать направлений: шахматы, аниме, волонтёрство. Свой интерес
 * хранится как есть, строкой, рядом с id из списка; событий по нему не
 * подбираем, зато он виден в профиле и совпадает у друзей.
 *
 * Строгий фильтр одинаков в браузере и на сервере: буквы любых алфавитов,
 * цифры, пробел и немного знаков (C++, R&D, 3D-моделирование). Ни ссылок,
 * ни угловых скобок, ни переводов строк — строка уходит в чужие профили.
 */
export const CUSTOM_INTEREST_MAX = 32;
/** Сколько всего интересов хранит профиль. На практике — «без ограничений». */
export const INTERESTS_LIMIT = 40;

export function normalizeCustomInterest(raw: string): string | null {
  const text = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (text.length < 2 || text.length > CUSTOM_INTEREST_MAX) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} +#&.'’-]*$/u.test(text)) return null;
  // Готовое направление, введённое руками, — это оно и есть, а не дубль.
  const known = INTERESTS.find(
    (item) => item.id === text.toLowerCase() || item.title.toLowerCase() === text.toLowerCase(),
  );
  return known ? known.id : text;
}

export function isKnownInterest(id: string): boolean {
  return INTERESTS.some((item) => item.id === id);
}

/** Подпись интереса: перевод для готового, сама строка для своего. */
export function interestLabel(id: string, lang: keyof L3): string {
  return interestTitle(id, lang) ?? id;
}

/**
 * Чистит массив интересов перед записью: готовые id и допустимые свои
 * строки, без дублей (свои сравниваются без учёта регистра), не больше
 * INTERESTS_LIMIT. Используется и сервером, и формой.
 */
export function sanitizeInterests(list: readonly unknown[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of list) {
    if (typeof value !== 'string') continue;
    const id = isKnownInterest(value) ? value : normalizeCustomInterest(value);
    if (!id) continue;
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(id);
    if (out.length >= INTERESTS_LIMIT) break;
  }
  return out;
}

const LEVEL_I18N: Record<KnowledgeLevel, { kk: [string, string]; en: [string, string] }> = {
  beginner: { kk: ['Бастап жатырмын', 'Тақырыппен енді танысып жүрмін'], en: ['Just starting', 'Getting to know the topic'] },
  growing: { kk: ['Түсінемін', 'Негізін білемін, жаттығу керек'], en: ['Getting there', 'I know the basics, need practice'] },
  confident: { kk: ['Сенімді', 'Көп есепті өзім шығарамын'], en: ['Confident', 'I solve most problems myself'] },
  advanced: { kk: ['Тереңдетіп', 'Олимпиадаға дайындалып жүрмін'], en: ['Advanced', 'Preparing for olympiads'] },
};

export function knowledgeLevelText(id: string | null | undefined, lang: keyof L3): { title: string; hint: string } | null {
  const item = KNOWLEDGE_LEVELS.find((entry) => entry.id === id);
  if (!item) return null;
  if (lang === 'ru') return { title: item.title, hint: item.hint };
  const [title, hint] = LEVEL_I18N[item.id][lang];
  return { title, hint };
}
