/**
 * Проверка промежуточного шага без модели.
 *
 * «3x = 15» или «12000 * 1,2 = 14400» ещё не ответ, но и «не сходится»
 * сказать нельзя: шаг бывает верным. Поэтому равенство считается честно:
 * обе части вычисляются, а на место неизвестного встаёт ответ задачи, если
 * он и правда подходит к уравнению из условия. Во всём, что посчитать
 * нельзя, проверка молчит.
 */

import type { ArchiveTask } from '../archive';

export type StepVerdict = 'right' | 'wrong';

/** Знаки из телефонной клавиатуры и русские «х», «у» приводятся к одному виду. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/х/g, 'x')
    .replace(/у(?!\p{L})/gu, 'y')
    // Номер шага: «1) 3x = 15».
    .replace(/^\s*\d{1,2}[.)]\s+/gm, '')
    .replace(/(\d),(\d)/g, '$1.$2')
    // Тысячи через пробел: «12 000».
    .replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g, '$1')
    // Точка в конце предложения не часть числа.
    .replace(/\.(?!\d)/g, ' ')
    .replace(/[·×∙]/g, '*')
    // Двоеточие делит в «240 : 5» и «240:5», но не в «шаг 1: 3x».
    .replace(/([\da-z)])( ?):\2(?=[\da-z(])/g, '$1/')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');

/**
 * Равенства в тексте: по обе стороны от «=» только числа, действия и
 * отдельные буквы. За шаг берётся ровно один знак: вложенный повтор вроде
 * (\d+)+ на длинной строке цифр подвесил бы сервер.
 */
const EQUALITY = /(?:[\d.\s()+*/^-]|(?<!\p{L})[a-z](?!\p{L}))+(?:=(?:[\d.\s()+*/^-]|(?<!\p{L})[a-z](?!\p{L}))+)+/gu;
/** Длиннее ученик не пишет, а разбор скобок идёт вглубь. */
const MAX_LENGTH = 200;

/** Значение выражения. null, если это не выражение или в нём есть чужая буква. */
function calc(source: string, unknown: Record<string, number>): number | null {
  const tokens = source.match(/\d+(?:\.\d+)?|\S/g) ?? [];
  let at = 0;

  const sum = (): number => {
    let total = product();
    while (tokens[at] === '+' || tokens[at] === '-') total += tokens[at++] === '+' ? product() : -product();
    return total;
  };
  const product = (): number => {
    let total = power();
    for (;;) {
      const next = tokens[at] ?? '';
      // Знак умножения опускают перед буквой и скобкой, но не между числами.
      const implied = /^[a-z(]/.test(next);
      if (!implied && next !== '*' && next !== '/') return total;
      if (!implied) at += 1;
      total = next === '/' ? total / power() : total * power();
    }
  };
  const power = (): number => {
    if (tokens[at] === '-') {
      at += 1;
      return -power();
    }
    const base = atom();
    if (tokens[at] !== '^') return base;
    at += 1;
    return base ** power();
  };
  const atom = (): number => {
    const token = tokens[at++] ?? '';
    if (/^\d/.test(token)) return Number(token);
    if (token === '(') {
      const inside = sum();
      return tokens[at++] === ')' ? inside : NaN;
    }
    return unknown[token] ?? NaN;
  };

  const value = tokens.length > 0 ? sum() : NaN;
  return at === tokens.length && Number.isFinite(value) ? value : null;
}

/** Равны ли части. Записанное с округлением «100 / 3 = 33.3» тоже верно. */
function same(left: number, right: number, written: string): boolean {
  const gap = Math.abs(left - right);
  if (gap < 1e-9) return true;
  if (Number.isInteger(left) || !/^\s*-?\d+(\.\d+)?\s*$/.test(written)) return false;
  const digits = written.trim().split('.')[1]?.length ?? 0;
  return digits > 0 ? gap <= 10 ** -digits : gap < 0.5;
}

/** Слова, после которых равенство начинается с чистого листа: «потом 22 - 7 = 15». */
const OPENS = /(?:^|[:;,]|(?:^|\s)(?:сначала|сперва|потом|затем|дальше|далее|тогда|теперь|значит|итак|получа\p{L}+|алдымен|содан кейін|сонда|демек|енді|first|then|now|so|next|we get|i get))$/iu;

/** Переводы единиц: «500 * 4 = 2 км» верно, хотя числа и не равны. */
const SCALES = [3.6, 10, 24, 60, 100, 1000, 3600, 10_000, 1_000_000];

/** strict: сообщение ученика, где перед равенством могли остаться слова. В условии задачи это не важно. */
function verdict(text: string, unknown: Record<string, number>, strict: boolean): StepVerdict | null {
  // Проценты каждый понимает по-своему («12000 + 20 %»), их не судим.
  if (text.includes('%')) return null;
  let found: StepVerdict | null = null;
  // Каждая строка сама по себе: иначе «= 15» и «x =» под ней слились бы в «15x».
  for (const line of plain(text).split('\n')) {
    for (const match of line.matchAll(EQUALITY)) {
      if (match[0].length > MAX_LENGTH) continue;
      const parts = match[0].split('=');
      const after = line.slice(match.index + match[0].length);
      for (let i = 1; i < parts.length; i += 1) {
        // «√(9) = 3» и «корень из 9 = 3»: слева не всё выражение, судить нельзя.
        if (strict && i === 1 && !OPENS.test(line.slice(0, match.index).trimEnd())) continue;
        const last = i === parts.length - 1;
        if (last && /^[√∛°|!]/.test(after)) continue;
        const left = calc(parts[i - 1], unknown);
        const right = calc(parts[i], unknown);
        if (left === null || right === null) continue;
        if (same(left, right, parts[i])) found = 'right';
        else if (last && /^\p{L}/u.test(after) && SCALES.some((scale) => same(left, right * scale, '') || same(left * scale, right, ''))) continue;
        else return 'wrong';
      }
    }
  }
  return found;
}

/** Верен ли шаг, который написал ученик. null, если судить не по чему. */
export function checkStep(message: string, task: Pick<ArchiveTask, 'prompt' | 'answer'>): StepVerdict | null {
  const answer = Number(task.answer.trim().replace(',', '.'));
  const letters = new Set(plain(task.prompt).match(/(?<!\p{L})[a-z](?!\p{L})/gu) ?? []);
  const [letter] = letters;
  const candidate: Record<string, number> = letters.size === 1 && Number.isFinite(answer) ? { [letter]: answer } : {};
  // Буква из условия означает ответ, только если он подходит к уравнению из условия.
  const unknown = letter && verdict(task.prompt, candidate, false) === 'right' ? candidate : {};
  return verdict(message, unknown, true);
}
