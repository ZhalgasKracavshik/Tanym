/**
 * Поиск, который прощает: опечатки, другую форму слова, казахские буквы в
 * русской раскладке и «стокгольм» вместо Stockholm.
 *
 * Раньше слово искали в названии как есть, и «вода», «экология», «робот»
 * или «олемпиада» отвечали «Ничего не нашлось», хотя событие стояло рядом.
 *
 * Кириллица и латиница сводятся к одной записи («свифт» и Swift дают svift),
 * поэтому сравнивать можно слова из любого из трёх языков.
 */

import type { SchoolEvent } from './events';

const LETTERS: Record<string, string> = {
  а: 'a', ә: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', і: 'i', й: 'i',
  к: 'k', қ: 'k', л: 'l', м: 'm', н: 'n', ң: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ұ: 'u',
  ү: 'u', ф: 'f', х: 'h', һ: 'h', ц: 's', ч: 'q', ш: 's', щ: 's', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'u', я: 'a',
};

/** Одно слово в общей записи. Латиница читается так, как её услышали бы по-русски. */
function fold(word: string): string {
  const latin = word
    .replace(/q/g, 'k')
    .replace(/sch/g, 'sk')
    .replace(/sh/g, 's')
    .replace(/ch/g, 'q')
    .replace(/ck/g, 'c')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/kh/g, 'h')
    .replace(/zh/g, 'j')
    .replace(/ts/g, 's')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/w/g, 'v')
    .replace(/y/g, 'i')
    .replace(/[а-яёәғқңөұүһі]/g, (letter) => LETTERS[letter] ?? '');
  // Удвоения теряют чаще всего: «програмирование». Короткие «ИИ» и «99» не трогаем.
  return latin.length > 3 ? latin.replace(/([a-z])\1/g, '$1') : latin;
}

const MEMORY = new Map<string, string[]>();

function wordsOf(text: string): string[] {
  let words = MEMORY.get(text);
  if (!words) {
    words = (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(fold).filter(Boolean);
    if (MEMORY.size > 3000) MEMORY.clear();
    MEMORY.set(text, words);
  }
  return words;
}

/** Окончание меняется чаще основы: «вода» и «водных», «физика» и «физике». */
const stem = (word: string) => (word.length > 4 ? word.replace(/[aeiou]{1,2}$/, '') : word.length === 4 ? word.replace(/[aeiou]$/, '') : word);

/** Сколько букв надо исправить, чтобы из `a` вышло `b`. Соседние местами — одна ошибка. Больше `limit` не считаем. */
function slips(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return row[b.length];
}

/** Насколько слово запроса похоже на слово текста: 1 — то же самое, 0 — другое. */
function likeness(asked: string, word: string, typos: boolean): number {
  if (word === asked) return 1;
  // Числа без вольностей: «9 класс» не находит 19 и 2029.
  if (/^\d+$/.test(asked)) return asked.length > 2 && word.startsWith(asked) ? 0.9 : 0;
  if (word.startsWith(asked)) return 0.9;
  const root = stem(asked);
  if (root.length > 2 && word.startsWith(root)) return 0.8;
  if (word.length > 3 && asked.startsWith(word) && asked.length - word.length < 4) return 0.7;
  const limit = !typos || asked.length < 5 ? 0 : asked.length < 8 ? 1 : 2;
  if (!limit || word.length < asked.length - limit) return 0;
  // Слово могли не допечатать, поэтому сравниваем с его началом.
  for (const length of [asked.length, asked.length - 1, asked.length + 1]) {
    if (slips(asked, word.slice(0, length), limit) <= limit) return 0.5;
  }
  return 0;
}

const SMALL = new Set(['и', 'в', 'во', 'на', 'по', 'для', 'с', 'со', 'о', 'об', 'за', 'к', 'из', 'мен', 'үшін', 'the', 'of', 'and', 'for', 'in', 'a', 'to'].map(fold));

export type Find = (names: (string | number | null | undefined)[], text?: string | null) => number;

/**
 * Готовит запрос и возвращает оценку: 0 — не подходит, больше — ближе.
 * `names` — главное первым: название, организатор, предмет. `text` — описание:
 * оно длинное, поэтому там без опечаток и только слова от четырёх букв.
 * Найтись должны все слова запроса. Пустой запрос подходит всему.
 */
export function finder(query: string): Find {
  const all = wordsOf(query);
  const main = all.filter((word) => !SMALL.has(word));
  const asked = main.length ? main : all;
  return (names, text) => {
    let total = 0;
    for (const word of asked) {
      let best = 0;
      names.forEach((name, place) => {
        const weight = Math.max(0.6, 1 - place * 0.15);
        if (name === null || name === undefined || best >= weight) return;
        for (const own of wordsOf(String(name))) best = Math.max(best, likeness(word, own, true) * weight);
      });
      if (!best && text) for (const own of wordsOf(text)) best = Math.max(best, (word.length > 3 || own === word ? likeness(word, own, false) : 0) * 0.4);
      if (!best) return 0;
      total += best;
    }
    return asked.length ? total / asked.length : 1;
  };
}

/* ------------------------------------------------------------------ */
/*  События                                                            */
/* ------------------------------------------------------------------ */

/** Как ещё называют предмет, на трёх языках. */
const SUBJECT_WORDS: Record<string, string> = {
  math: 'математика алгебра геометрия логика maths',
  informatics: 'информатика программирование программист код кодинг алгоритмы айти приложения разработка сайты бағдарламалау computer science coding programming it',
  physics: 'физика механика physics',
  chemistry: 'химия chemistry',
  biology: 'биология экология природа животные медицина здоровье табиғат медицина biology ecology nature environment',
  robotics: 'робототехника роботы инженерия конструирование stem robotics engineering',
  languages: 'языки тілдер languages',
  english: 'английский язык ағылшын тілі english language',
  'kazakh-history': 'история казахстана қазақстан тарихы history',
  geography: 'география geography',
  literature: 'литература книги чтение әдебиет literature reading',
  economics: 'экономика бизнес стартап предпринимательство финансы кәсіпкерлік economics business startup',
  art: 'искусство творчество рисование рисунок дизайн музыка сурет өнер art drawing design music',
  sport: 'спорт соревнования sport',
};

export const subjectWords = (id: string | undefined): string => (id && SUBJECT_WORDS[id]) || '';

const KIND_WORDS: Record<SchoolEvent['type'], string> = {
  olympiad: 'олимпиада olympiad competition',
  contest: 'конкурс байқау соревнование contest competition prize',
  school: 'школьное праздник мектептік school',
  course: 'курс программа летняя школа course program',
};

const MONTHS = [
  'январь қаңтар january', 'февраль ақпан february', 'март наурыз march', 'апрель сәуір april', 'май мамыр may', 'июнь маусым june',
  'июль шілде july', 'август тамыз august', 'сентябрь қыркүйек september', 'октябрь қазан october', 'ноябрь қараша november', 'декабрь желтоқсан december',
];

const ALL_GRADES = Array.from({ length: 12 }, (_, i) => i + 1);

/** Слова, по которым событие находят кроме названия: предмет, вид, формат, класс, месяц срока. */
function eventWords(event: SchoolEvent): string {
  return [
    subjectWords(event.subjectId),
    KIND_WORDS[event.type],
    event.online ? 'онлайн дистанционно online' : 'очно офлайн offline',
    event.free && 'бесплатно тегін free',
    // Пустой список классов у события значит «для всех».
    `${(event.grades.length ? event.grades : ALL_GRADES).join(' ')} класс сынып grade`,
    MONTHS[Number(event.registrationDeadline.slice(5, 7)) - 1],
  ]
    .filter(Boolean)
    .join(' ');
}

export function eventScore(event: SchoolEvent, find: Find): number {
  return find([event.title, event.organizer, eventWords(event), event.location], event.description);
}
