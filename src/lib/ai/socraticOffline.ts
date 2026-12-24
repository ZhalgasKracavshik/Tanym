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
import { checkStep } from './steps';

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
  /** Первый неверный ответ и все следующие. */
  wrong: [string, string];
  wrongChoice: [string, string];
  stepRight: string;
  stepWrong: string;
  /** Мысль словами: проверить нечего, поэтому ни похвалы, ни «неверно». */
  thought: [string, string];
  step: (text: string) => string;
  noSteps: string;
  refusal: string;
}

const TEXT: Record<Language, Texts> = {
  ru: {
    right: (answer) => `Верно! Ответ: ${answer}.`,
    wrong: [
      'Пока не сходится. Проверь вычисления по шагам или попроси подсказку.',
      'Снова не сходится. Напиши вычисления по шагам, например «12 * 3 = 36»: я проверю каждое.',
    ],
    wrongChoice: [
      'Пока не сходится. Просмотри варианты ещё раз или попроси подсказку.',
      'Снова не сходится. Попроси подсказку: она поможет отсеять лишнее.',
    ],
    stepRight: 'Этот шаг верный. Что получится дальше?',
    stepWrong: 'Здесь ошибка: левая и правая части не равны. Пересчитай этот шаг.',
    thought: [
      'С этого можно начать. Запиши шаг числами или формулой: я проверю, верно ли он посчитан.',
      'Продолжай. Когда получится ответ, напиши его, я проверю. Если застрянешь, попроси подсказку.',
    ],
    step: (text) => `Вот шаг из решения. ${text}\n\nПопробуй продолжить отсюда.`,
    noSteps: 'Подсказки закончились: остался последний шаг. Если он не выходит, открой разбор.',
    refusal: 'Готовый ответ не назову, но дойти до него помогу. Какой шаг кажется тебе первым?',
  },
  kk: {
    right: (answer) => `Дұрыс! Жауабы: ${answer}.`,
    wrong: [
      'Әзірге сәйкес келмейді. Есептеуіңді қадамдап тексер немесе кеңес сұра.',
      'Тағы да сәйкес келмейді. Есептеуіңді қадамдап жаз, мысалы «12 * 3 = 36»: әрқайсысын тексеремін.',
    ],
    wrongChoice: [
      'Әзірге сәйкес келмейді. Нұсқаларды қайта қарап шық немесе кеңес сұра.',
      'Тағы да сәйкес келмейді. Кеңес сұра: ол артық нұсқаларды алып тастауға көмектеседі.',
    ],
    stepRight: 'Бұл қадам дұрыс. Әрі қарай не шығады?',
    stepWrong: 'Мұнда қате бар: сол және оң жағы тең емес. Осы қадамды қайта есепте.',
    thought: [
      'Осыдан бастауға болады. Қадамды санмен немесе формуламен жаз: дұрыс есептелгенін тексеремін.',
      'Жалғастыр. Жауап шыққанда жаз, мен тексеремін. Қиналсаң, кеңес сұра.',
    ],
    step: (text) => `Шешімінің бір қадамы. ${text}\n\nОсы жерден әрі қарай жалғастырып көр.`,
    noSteps: 'Кеңестер бітті: соңғы қадам қалды. Шықпаса, шешімін аш.',
    refusal: 'Дайын жауапты айтпаймын, бірақ оған жетуге көмектесемін. Сенің ойыңша, алғашқы қадам қандай?',
  },
  en: {
    right: (answer) => `Correct! The answer is ${answer}.`,
    wrong: [
      'That does not match yet. Check your working step by step or ask for a hint.',
      'Still no match. Write your working step by step, for example “12 * 3 = 36”, and I will check each one.',
    ],
    wrongChoice: [
      'That does not match yet. Look through the options again or ask for a hint.',
      'Still no match. Ask for a hint: it will help you rule some options out.',
    ],
    stepRight: 'This step is right. What comes next?',
    stepWrong: 'There is a mistake here: the two sides are not equal. Work this step out again.',
    thought: [
      'That is a place to start. Write the step with numbers or a formula and I will check the maths.',
      'Keep going. When you have an answer, write it and I will check it. If you are stuck, ask for a hint.',
    ],
    step: (text) => `Here is a step from the solution. ${text}\n\nTry to continue from here.`,
    noSteps: 'No more hints: only the last step is left. If it does not work out, open the solution.',
    refusal: 'I will not give you the answer, but I will help you get to it. What do you think the first step is?',
  },
};

const NUMBER = String.raw`[-−]?\d+(?:[.,]\d+)?(?![\p{L}\d])`;
/** Сообщение кончается числом-ответом: «48», «48 км/ч», «x = 48», «получилось 48 метров». */
const NAMED_NUMBER = new RegExp(
  String.raw`(?:^|(?:^|[^\p{L}\d])\p{L}\s*=\s*|(?:ответ|получ|итог|равн|выход|выш|будет|жауа|шық|шығ|бол|answer|get|got|equals|result|\bis\b)[^\d=]{0,20})${NUMBER}\s*\D{0,14}$`,
  'iu',
);

const isNumber = (answer: string): boolean => Number.isFinite(Number(answer.trim().replace(',', '.')));

/** Назвал ли ученик ответ, а не ход мысли: «вычту 7 из обеих частей» ответом не считается. */
export function namesAnswer(message: string, answer: string): boolean {
  const said = message.trim();
  if (isNumber(answer)) return NAMED_NUMBER.test(said);
  return said.length <= 24 && said.split(/\s+/).length <= 3;
}

export const refusalReply = (language: Language): string => TEXT[language].refusal;

/** Что скажет наставник, когда модели нет. Решена ли задача, уже определил код. */
export function offlineReply({
  task,
  message,
  history,
  solved,
  language,
}: {
  task: Pick<ArchiveTask, 'prompt' | 'answer' | 'unit' | 'explanation' | 'options'>;
  message: string;
  history: ChatMessage[];
  solved: boolean;
  language: Language;
}): string {
  const t = TEXT[language];
  if (solved) return t.right(task.unit ? `${task.answer} ${task.unit}` : task.answer);

  const said = history.filter((item) => item.role === 'user').map((item) => item.content);
  if (asksForHint(message)) {
    // Каждая следующая просьба открывает следующий шаг.
    const step = hintSteps(task.explanation, task.answer)[said.filter(asksForHint).length];
    return step ? t.step(step) : t.noSteps;
  }

  const tries = said.filter((text) => !asksForHint(text));
  if (task.options?.length) return t.wrongChoice[tries.length > 0 ? 1 : 0];
  const answered = (text: string) => namesAnswer(text, task.answer);
  if (answered(message)) return t.wrong[tries.some(answered) ? 1 : 0];

  const step = checkStep(message, task);
  if (step) return step === 'right' ? t.stepRight : t.stepWrong;
  // Просить «запиши числами» незачем, если ученик так и делает или ответ не число.
  const askForNumbers = isNumber(task.answer) && !message.includes('=') && tries.every(answered);
  return t.thought[askForNumbers ? 0 : 1];
}
