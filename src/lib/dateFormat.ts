import type { Language } from '@/lib/types';

/**
 * Дата на языке интерфейса.
 *
 * В Chrome нет казахских названий месяцев: `Intl` с `kk-KZ` отдаёт «M12 23».
 * Поэтому для казахского части даты берём у `Intl` числами, а слова подставляем
 * сами. Для остальных языков это обычный `Intl.DateTimeFormat`.
 */
const KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
const KK_MONTHS_SHORT = ['қаң.', 'ақп.', 'нау.', 'сәу.', 'мам.', 'мау.', 'шіл.', 'там.', 'қыр.', 'қаз.', 'қар.', 'жел.'];
const KK_WEEKDAYS: Record<string, [string, string]> = {
  Mon: ['дүйсенбі', 'дс'],
  Tue: ['сейсенбі', 'сс'],
  Wed: ['сәрсенбі', 'ср'],
  Thu: ['бейсенбі', 'бс'],
  Fri: ['жұма', 'жм'],
  Sat: ['сенбі', 'сб'],
  Sun: ['жексенбі', 'жс'],
};

export function dateFormat(language: Language, options: Intl.DateTimeFormatOptions): { format: (date: Date) => string } {
  if (language === 'en') return new Intl.DateTimeFormat('en-GB', options);
  if (language === 'ru') {
    const russian = new Intl.DateTimeFormat('ru-RU', options);
    // «24 декабря 2026 г.» в интерфейсе читается канцелярски: год понятен и без «г.».
    return { format: (date) => russian.format(date).replace(/\sг\.(?=$|,|\s)/, '') };
  }

  const numeric = new Intl.DateTimeFormat('en-US', {
    timeZone: options.timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  return {
    format(date) {
      const part = Object.fromEntries(numeric.formatToParts(date).map(({ type, value }) => [type, value]));
      const month = (options.month === 'short' ? KK_MONTHS_SHORT : KK_MONTHS)[Number(part.month) - 1];
      const day = [options.year && `${part.year} ж.`, options.day && part.day, options.month && month].filter(Boolean).join(' ');
      const weekday = options.weekday && KK_WEEKDAYS[part.weekday][options.weekday === 'long' ? 0 : 1];
      const time = options.hour && `${part.hour}:${part.minute}`;
      return [weekday, day, time].filter(Boolean).join(', ');
    },
  };
}
