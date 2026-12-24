import assert from 'node:assert/strict';
import { glue } from '../src/lib/typo.ts';

const show = (text) => glue(text).replaceAll('\u00a0', '_');

assert.equal(show('ТЖБ / БЖБ: алгебра, 9 класс'), 'ТЖБ / БЖБ: алгебра, 9_класс');
assert.equal(show('Tech Youth 2027: программа в США'), 'Tech Youth 2027: программа в_США');
assert.equal(show('Помогу с физикой 8–9 класс'), 'Помогу с_физикой 8–9_класс');
assert.equal(show('Фестиваль роботов для школ'), 'Фестиваль роботов для школ');
// Год в конце и слово после двоеточия не склеиваются, знаки не трогаем
assert.equal(show('Canadian Computing Competition 2027'), 'Canadian Computing Competition 2027');
assert.equal(show('IELTS: Reading, True / False'), 'IELTS: Reading, True / False');
// Длинная цепочка предлогов и лишние пробелы переживаются без потерь
assert.equal(show('и в а с'), 'и_в_а_с');
assert.equal(show('  два  пробела '), '  два  пробела ');
assert.equal(glue('').length, 0);
assert.equal(glue('9 класс').replace('\u00a0', ' '), '9 класс');
console.log('typo: ок');
