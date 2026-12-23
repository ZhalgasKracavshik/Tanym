/**
 * Наставник без модели.
 *
 * Модель бывает выключена, недоступна или отвечает так, что показать
 * нельзя. Разговор от этого не обрывается: подсказки берутся из готового
 * решения по одному шагу, а ответ и так проверяет код. Шаг, в котором уже
 * стоит ответ, не показывается никогда: его ученик делает сам.
 */

import type { ArchiveTask } from '../archive';
import type { ChatMessage, Language } from '../types';

const HINT_REQUEST = /подска|помог|не знаю|не понима|застрял|кеңес|көмек|білмей|түсінбе|\bhint\b|\bhelp\b|don.?t know|do not know|\bstuck\b/i;

/** Просит ли ученик помощи, а не называет ответ. */
export const asksForHint = (message: string): boolean => HINT_REQUEST.test(message);

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Стоит ли в тексте ответ отдельным словом или числом: «5» в «15» и «5y» не считается. */
function names(text: string, answer: string): boolean {
  const said = answer.trim().toLowerCase().replace(/,/g, '.');
  if (!said) return false;
  return new RegExp(`(?<![\\p{L}\\d.])${escape(said)}(?!\\.?\\d|\\p{L})`, 'iu').test(text.toLowerCase().replace(/(\d),(\d)/g, '$1.$2'));
}

/** Начало фразы до выкладки: «Правило: выкладка = ответ» → «Правило.» */
function ruleOnly(sentence: string, answer: string): string {
  let rule = '';
  for (const { index } of sentence.matchAll(/:\s| — это /g)) {
    const part = sentence.slice(0, index).trim();
    if (!names(part, answer)) rule = part;
  }
  return rule.split(/\s+/).length >= 4 ? `${rule}.` : '';
}

/** Шаги решения, которые можно показать, не называя ответа. */
export function hintSteps(explanation: string, answer: string): string[] {
  const steps: string[] = [];
  for (const sentence of explanation.split(/\n+|(?<=[.!?])\s+(?=[\p{Lu}\d])/u).map((part) => part.trim())) {
    const named = names(sentence, answer);
    const step = named ? ruleOnly(sentence, answer) : sentence;
    if (step.length > 12) steps.push(step);
    // Дальше пояснения к готовому ответу: «это на 1000 больше, чем…» выдаёт его.
    if (named && steps.length > 0) break;
  }
  return steps;
}

interface Texts {
  right: (answer: string) => string;
  wrong: string;
  wrongChoice: string;
  thought: string;
  step: (text: string) => string;
  noSteps: string;
  refusal: string;
}

const TEXT: Record<Language, Texts> = {
  ru: {
    right: (answer) => `Верно! Ответ: ${answer}.`,
    wrong: 'Пока не сходится. Проверь вычисления по шагам или попроси подсказку.',
    wrongChoice: 'Пока не сходится. Просмотри варианты ещё раз или попроси подсказку.',
    thought: 'Хорошо, считай дальше. Напиши, что получилось, и я проверю ответ. Если застрянешь, попроси подсказку.',
    step: (text) => `Вот шаг из решения. ${text}\n\nПопробуй продолжить отсюда.`,
    noSteps: 'Подсказки закончились: остался последний шаг. Если он не выходит, открой разбор.',
    refusal: 'Готовый ответ не назову, но дойти до него помогу. Какой шаг кажется тебе первым?',
  },
  kk: {
    right: (answer) => `Дұрыс! Жауабы: ${answer}.`,
    wrong: 'Әзірге сәйкес келмейді. Есептеуіңді қадамдап тексер немесе кеңес сұра.',
    wrongChoice: 'Әзірге сәйкес келмейді. Нұсқаларды қайта қарап шық немесе кеңес сұра.',
    thought: 'Жақсы, әрі қарай есепте. Не шыққанын жаз, мен жауабыңды тексеремін. Қиналсаң, кеңес сұра.',
    step: (text) => `Шешімінің бір қадамы. ${text}\n\nОсы жерден әрі қарай жалғастырып көр.`,
    noSteps: 'Кеңестер бітті: соңғы қадам қалды. Шықпаса, шешімін аш.',
    refusal: 'Дайын жауапты айтпаймын, бірақ оған жетуге көмектесемін. Сенің ойыңша, алғашқы қадам қандай?',
  },
  en: {
    right: (answer) => `Correct! The answer is ${answer}.`,
    wrong: 'That does not match yet. Check your working step by step or ask for a hint.',
    wrongChoice: 'That does not match yet. Look through the options again or ask for a hint.',
    thought: 'Good, keep going. Write what you get and I will check it. If you are stuck, ask for a hint.',
    step: (text) => `Here is a step from the solution. ${text}\n\nTry to continue from here.`,
    noSteps: 'No more hints: only the last step is left. If it does not work out, open the solution.',
    refusal: 'I will not give you the answer, but I will help you get to it. What do you think the first step is?',
  },
};

/** Похоже ли сообщение на названный ответ, а не на ход мысли. */
const looksLikeAnswer = (message: string): boolean => message.length <= 24 || /ответ|жауап|answer|=/i.test(message);

export const refusalReply = (language: Language): string => TEXT[language].refusal;

/** Что скажет наставник, когда модели нет. Решена ли задача, уже определил код. */
export function offlineReply({
  task,
  message,
  history,
  solved,
  language,
}: {
  task: Pick<ArchiveTask, 'answer' | 'unit' | 'explanation' | 'options'>;
  message: string;
  history: ChatMessage[];
  solved: boolean;
  language: Language;
}): string {
  const t = TEXT[language];
  if (solved) return t.right(task.unit ? `${task.answer} ${task.unit}` : task.answer);
  if (asksForHint(message)) {
    // Каждая следующая просьба открывает следующий шаг.
    const asked = history.filter((item) => item.role === 'user' && asksForHint(item.content)).length;
    const step = hintSteps(task.explanation, task.answer)[asked];
    return step ? t.step(step) : t.noSteps;
  }
  if (task.options?.length) return t.wrongChoice;
  return looksLikeAnswer(message) ? t.wrong : t.thought;
}
