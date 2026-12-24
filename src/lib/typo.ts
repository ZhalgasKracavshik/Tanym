/**
 * Неразрывные пробелы в заголовках.
 *
 * В узкой карточке «алгебра, 9 класс» рвалось после девятки, а «программа
 * в США» после «в». Число держится за следующее слово, короткий предлог или
 * союз тоже. Только для показа: в базу, поиск и поля формы идёт исходный текст.
 */
export function glue(text: string): string {
  return text
    .split(' ')
    .reduce((line, word, index, words) => {
      if (index === 0) return word;
      const before = words[index - 1];
      const holds = /^\p{L}/u.test(word) && (/^[\d.,–-]*\d$/u.test(before) || /^[(«"]?\p{L}{1,2}$/u.test(before));
      return line + (holds ? '\u00a0' : ' ') + word;
    }, '');
}
