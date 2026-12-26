'use client';

/**
 * Форма материала: сборник или вариант экзамена от учителя.
 *
 * Обязательны название, предмет и содержимое: PDF или хотя бы одно
 * задание. Когда модель включена, задания из файла выписывает сервер
 * (/api/archive/extract), и набирать их не нужно. Когда выключена, форма
 * честно говорит, что наставнику нужны задания, набранные здесь.
 */

import { useRef, useState } from 'react';
import { ARCHIVE_CATEGORIES, DIFFICULTY_TITLE, type ArchiveCategory, type ArchiveTaskKind } from '@/lib/archive';
import { EVENT_SUBJECTS } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import { isStaff, type SchoolRole } from '@/lib/roles';
import { storageObjectName } from '@/lib/storageKey';
import { createClient } from '@/lib/supabase/client';
import { isRefused, NO_RIGHTS } from '@/lib/supabase/refusal';
import { extractTasks, type Extraction } from '@/lib/taskExtraction';
import type { Difficulty } from '@/lib/types';
import { useDraft } from '@/lib/useDraft';
import { DraftNote } from '../DraftNote';
import { MathKeys } from '../MathKeys';
import { useStore } from '../StoreProvider';
import { Icon } from '../Icon';
import { Button, IconButton } from '../ui';
import { ActionBar } from '../ui/ActionBar';
import { FieldShell, FileDrop, FormSection, GradePicker, SelectField, TextArea, TextField, revealFirstError } from '../ui/fields';
import { Chip, Segmented } from '../ui/Segmented';
import { toast } from '../ui/Toast';
import { MaterialCard } from './MaterialCard';

interface FormText {
  file: string;
  fileLabel: string;
  fileLive: string;
  fileOff: string;
  fileNoTasks: string;
  notPdf: string;
  tooBig: string;
  needContent: string;
  about: string;
  title: string;
  titleExample: string;
  titleError: string;
  category: string;
  subject: string;
  subjectPick: string;
  subjectError: string;
  year: string;
  yearNone: string;
  difficulty: string;
  source: string;
  sourceExample: string;
  description: string;
  descriptionExample: string;
  tasks: string;
  tasksLive: string;
  tasksOff: string;
  taskN: (n: number) => string;
  add: string;
  addMore: string;
  remove: string;
  removed: string;
  undo: string;
  kind: string;
  open: string;
  single: string;
  multiple: string;
  prompt: string;
  promptExample: string;
  promptError: string;
  answer: string;
  answerError: string;
  unit: string;
  unitExample: string;
  options: string;
  optionsHintOne: string;
  optionsHintMany: string;
  optionN: (n: number) => string;
  correctN: (n: number) => string;
  optionsError: string;
  addOption: string;
  removeOption: string;
  opening: string;
  openingExample: string;
  explanation: string;
  explanationExample: string;
  explanationError: string;
  preview: string;
  previewTitle: string;
  publish: string;
  propose: string;
  publishNote: string;
  proposeNote: string;
  uploadError: string;
  failed: string;
}

const TEXT: Dict<FormText> = {
  ru: {
    file: 'Файл',
    fileLabel: 'PDF-файл',
    fileLive: 'До 20 МБ. Задания для наставника выпишем из файла сами, это займёт около минуты',
    fileOff: 'До 20 МБ. Ученики откроют его и скачают',
    fileNoTasks: 'Файл больше 15 МБ: ученики его откроют, но выписать из него задания не получится',
    notPdf: 'Подойдёт только PDF',
    tooBig: 'Файл больше 20 МБ не загрузится. Попробуйте сжать его или разделить на части',
    needContent: 'Нужен файл или хотя бы одно задание',
    about: 'О материале',
    title: 'Название',
    titleExample: 'Пробный ЕНТ по физике, вариант 3',
    titleError: 'Нужно название от 3 до 160 символов',
    category: 'Экзамен',
    subject: 'Предмет',
    subjectPick: 'Выберите предмет',
    subjectError: 'Нужен предмет: по нему материал находят',
    year: 'Год',
    yearNone: 'Не указан',
    difficulty: 'Сложность',
    source: 'Источник',
    sourceExample: 'Составлено учителями школы',
    description: 'Описание',
    descriptionExample: 'Какие темы внутри и чем материал полезен',
    tasks: 'Задания для наставника',
    tasksLive: 'Необязательно: из файла они появятся сами. Здесь можно добавить свои.',
    tasksOff: 'По ним наставник ведёт ученика к решению вопросами. Без заданий материал останется файлом.',
    taskN: (n) => `Задание ${n}`,
    add: 'Добавить задание',
    addMore: 'Ещё задание',
    remove: 'Убрать задание',
    removed: 'Задание убрано',
    undo: 'Вернуть',
    kind: 'Как отвечают',
    open: 'Свой ответ',
    single: 'Один верный',
    multiple: 'Несколько',
    prompt: 'Условие',
    promptExample: 'Текст задачи целиком, как в сборнике',
    promptError: 'Нужно условие',
    answer: 'Верный ответ',
    answerError: 'Нужен ответ: по нему задача засчитывается',
    unit: 'Единица',
    unitExample: 'км/ч',
    options: 'Варианты ответа',
    optionsHintOne: 'Отметьте верный',
    optionsHintMany: 'Отметьте все верные',
    optionN: (n) => `Вариант ${n}`,
    correctN: (n) => `Вариант ${n} верный`,
    optionsError: 'Нужно хотя бы два варианта и отметка у верного',
    addOption: 'Ещё вариант',
    removeOption: 'Убрать вариант',
    opening: 'Первый вопрос наставника',
    openingExample: 'Что в условии главное?',
    explanation: 'Решение',
    explanationExample: 'По шагам: из него берутся подсказки',
    explanationError: 'Нужно решение: по нему наставник ведёт и подсказывает',
    preview: 'Так материал увидят другие',
    previewTitle: 'Название материала',
    publish: 'Опубликовать',
    propose: 'Отправить на проверку',
    publishNote: 'Материал сразу появится в архиве.',
    proposeNote: 'Модератор посмотрит материал, и его увидят все.',
    uploadError: 'Файл не загрузился. Проверьте интернет и попробуйте ещё раз, всё заполненное на месте.',
    failed: 'Не получилось отправить. Проверьте интернет и попробуйте ещё раз, всё заполненное на месте.',
  },
  kk: {
    file: 'Файл',
    fileLabel: 'PDF файлы',
    fileLive: '20 МБ-қа дейін. Тәлімгерге арналған тапсырмаларды файлдан өзіміз жазып аламыз, бір минуттай уақыт алады',
    fileOff: '20 МБ-қа дейін. Оқушылар оны ашып, жүктеп алады',
    fileNoTasks: 'Файл 15 МБ-тан үлкен: оқушылар оны ашады, бірақ одан тапсырма жазып алу мүмкін болмайды',
    notPdf: 'Тек PDF жарайды',
    tooBig: '20 МБ-тан үлкен файл жүктелмейді. Оны сығып немесе бөліктерге бөліп көріңіз',
    needContent: 'Файл немесе кемінде бір тапсырма керек',
    about: 'Материал туралы',
    title: 'Атауы',
    titleExample: 'Физикадан сынақ ҰБТ, 3-нұсқа',
    titleError: 'Атауы 3-тен 160 таңбаға дейін болуы керек',
    category: 'Емтихан',
    subject: 'Пән',
    subjectPick: 'Пәнді таңдаңыз',
    subjectError: 'Пән керек: материалды сол арқылы табады',
    year: 'Жылы',
    yearNone: 'Көрсетілмеген',
    difficulty: 'Күрделілігі',
    source: 'Дереккөзі',
    sourceExample: 'Мектеп мұғалімдері құрастырған',
    description: 'Сипаттама',
    descriptionExample: 'Ішінде қандай тақырыптар бар және несімен пайдалы',
    tasks: 'Тәлімгерге арналған тапсырмалар',
    tasksLive: 'Міндетті емес: файлдан олар өздері шығады. Мұнда өзіңіздікін қосуға болады.',
    tasksOff: 'Тәлімгер солар арқылы оқушыны сұрақпен шешімге жеткізеді. Тапсырмасыз материал файл күйінде қалады.',
    taskN: (n) => `${n}-тапсырма`,
    add: 'Тапсырма қосу',
    addMore: 'Тағы тапсырма',
    remove: 'Тапсырманы алып тастау',
    removed: 'Тапсырма алынды',
    undo: 'Қайтару',
    kind: 'Жауап түрі',
    open: 'Өз жауабы',
    single: 'Бір дұрыс',
    multiple: 'Бірнеше',
    prompt: 'Шарты',
    promptExample: 'Есептің толық мәтіні, жинақтағыдай',
    promptError: 'Шарты керек',
    answer: 'Дұрыс жауабы',
    answerError: 'Жауабы керек: есеп сол бойынша есептеледі',
    unit: 'Өлшем бірлігі',
    unitExample: 'км/сағ',
    options: 'Жауап нұсқалары',
    optionsHintOne: 'Дұрысын белгілеңіз',
    optionsHintMany: 'Дұрысының бәрін белгілеңіз',
    optionN: (n) => `${n}-нұсқа`,
    correctN: (n) => `${n}-нұсқа дұрыс`,
    optionsError: 'Кемінде екі нұсқа және дұрысында белгі керек',
    addOption: 'Тағы нұсқа',
    removeOption: 'Нұсқаны алып тастау',
    opening: 'Тәлімгердің алғашқы сұрағы',
    openingExample: 'Шартта ең бастысы не?',
    explanation: 'Шешімі',
    explanationExample: 'Қадам бойынша: кеңестер содан алынады',
    explanationError: 'Шешімі керек: тәлімгер соған сүйеніп жетелейді',
    preview: 'Материал басқаларға осылай көрінеді',
    previewTitle: 'Материал атауы',
    publish: 'Жариялау',
    propose: 'Тексеруге жіберу',
    publishNote: 'Материал мұрағатта бірден шығады.',
    proposeNote: 'Модератор материалды қарайды, содан кейін оны бәрі көреді.',
    uploadError: 'Файл жүктелмеді. Интернетті тексеріп, қайталап көріңіз, толтырғаныңыз орнында.',
    failed: 'Жіберу мүмкін болмады. Интернетті тексеріп, қайталап көріңіз, толтырғаныңыз орнында.',
  },
  en: {
    file: 'File',
    fileLabel: 'PDF file',
    fileLive: 'Up to 20 MB. We pick out the tasks for the mentor ourselves, it takes about a minute',
    fileOff: 'Up to 20 MB. Students will open and download it',
    fileNoTasks: 'The file is over 15 MB: students can open it, but tasks cannot be picked out of it',
    notPdf: 'Only PDF works here',
    tooBig: 'A file over 20 MB will not upload. Try compressing it or splitting it into parts',
    needContent: 'Add a file or at least one task',
    about: 'About the material',
    title: 'Name',
    titleExample: 'Physics UNT practice, paper 3',
    titleError: 'The name needs 3 to 160 characters',
    category: 'Exam',
    subject: 'Subject',
    subjectPick: 'Choose a subject',
    subjectError: 'Add a subject: people find materials by it',
    year: 'Year',
    yearNone: 'Not specified',
    difficulty: 'Difficulty',
    source: 'Source',
    sourceExample: 'Written by the school’s teachers',
    description: 'Description',
    descriptionExample: 'What topics are inside and why it is useful',
    tasks: 'Tasks for the mentor',
    tasksLive: 'Optional: they will come from the file. You can add your own here.',
    tasksOff: 'The mentor uses them to lead a student to the solution with questions. Without tasks the material stays a file.',
    taskN: (n) => `Task ${n}`,
    add: 'Add a task',
    addMore: 'One more task',
    remove: 'Remove the task',
    removed: 'Task removed',
    undo: 'Undo',
    kind: 'How to answer',
    open: 'Own answer',
    single: 'One correct',
    multiple: 'Several',
    prompt: 'Task',
    promptExample: 'The full text, as in the booklet',
    promptError: 'Add the task text',
    answer: 'Correct answer',
    answerError: 'Add the answer: the task is checked against it',
    unit: 'Unit',
    unitExample: 'km/h',
    options: 'Options',
    optionsHintOne: 'Mark the correct one',
    optionsHintMany: 'Mark all correct ones',
    optionN: (n) => `Option ${n}`,
    correctN: (n) => `Option ${n} is correct`,
    optionsError: 'Add at least two options and mark the correct one',
    addOption: 'One more option',
    removeOption: 'Remove the option',
    opening: 'The mentor’s first question',
    openingExample: 'What matters most here?',
    explanation: 'Solution',
    explanationExample: 'Step by step: hints are taken from it',
    explanationError: 'Add the solution: the mentor relies on it',
    preview: 'How others will see it',
    previewTitle: 'Material name',
    publish: 'Publish',
    propose: 'Send for review',
    publishNote: 'The material appears in the archive right away.',
    proposeNote: 'A moderator looks it over, then everyone sees the material.',
    uploadError: 'The file did not upload. Check your internet and try again, everything you filled in is still here.',
    failed: 'It did not go through. Check your internet and try again, everything you filled in is still here.',
  },
};

interface TaskDraft {
  id: string;
  kind: ArchiveTaskKind;
  prompt: string;
  answer: string;
  unit: string;
  opening: string;
  explanation: string;
  options: string[];
  /** Номера верных вариантов в `options`. */
  correct: number[];
}

interface MaterialDraft {
  file: File | null;
  title: string;
  category: ArchiveCategory;
  subject: string;
  year: string;
  grades: number[];
  difficulty: Difficulty;
  source: string;
  description: string;
  tasks: TaskDraft[];
}

const FILES = ['file'] as const;
const MB = 1024 * 1024;
/** Предел бакета и предел разбора на сервере. */
const MAX_FILE = 20 * MB;
const MAX_EXTRACT = 15 * MB;
const MAX_OPTIONS = 6;
const LEVELS: Difficulty[] = [1, 2, 3, 4, 5];

const newTask = (): TaskDraft => ({ id: crypto.randomUUID(), kind: 'open', prompt: '', answer: '', unit: '', opening: '', explanation: '', options: ['', '', '', ''], correct: [] });

/** «Пробный_ЕНТ-физика v3.pdf» → «Пробный ЕНТ физика v3». */
const titleFromFile = (name: string) => name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

type TaskErrors = Partial<Record<'prompt' | 'answer' | 'options' | 'explanation', string>>;

function taskErrors(task: TaskDraft, t: FormText): TaskErrors {
  const errors: TaskErrors = {};
  if (!task.prompt.trim()) errors.prompt = t.promptError;
  if (!task.explanation.trim()) errors.explanation = t.explanationError;
  if (task.kind === 'open') {
    if (!task.answer.trim()) errors.answer = t.answerError;
  } else if (task.options.filter((option) => option.trim()).length < 2 || !task.correct.some((index) => task.options[index]?.trim())) {
    errors.options = t.optionsError;
  }
  return errors;
}

/** Задание в том виде, в котором его читают страница материала и наставник. */
function taskRow(task: TaskDraft) {
  const row = {
    id: task.id,
    kind: task.kind,
    prompt: task.prompt.trim(),
    opening: task.opening.trim(),
    explanation: task.explanation.trim(),
  };
  if (task.kind === 'open') return { ...row, answer: task.answer.trim(), unit: task.unit.trim() || undefined };
  /*
    Номера верных вариантов пересчитываются на список без пустых полей:
    иначе при пустом поле перед верным вариантом верным стал бы соседний.
  */
  const options = task.options.map((option) => option.trim());
  const filled = options.filter(Boolean);
  const correctIndexes = task.correct.filter((index) => options[index]).map((index) => options.slice(0, index).filter(Boolean).length);
  // Эталон у вариантов — их текст: наставник проверяет все виды одинаково.
  return { ...row, options: filled, correctIndexes, answer: correctIndexes.map((index) => filled[index]).join(', ') };
}

export function MaterialForm({
  profile,
  canExtract,
  onDone,
}: {
  profile: { id: string; name: string; role: SchoolRole };
  /** Модель включена: задания из файла выпишет сервер. */
  canExtract: boolean;
  /** Материал создан. `extraction` приходит, если из файла выписываются задания. */
  onDone: (materialId: string, extraction: Promise<Extraction> | null) => void;
}) {
  const { state } = useStore();
  const { language } = state;
  const t = TEXT[language];
  const staff = isStaff(profile.role);
  const formRef = useRef<HTMLFormElement>(null);
  const [thisYear] = useState(() => new Date().getFullYear());
  const { draft, patch, restored, reset, finish } = useDraft<MaterialDraft>(
    `material:${profile.id}`,
    { file: null, title: '', category: 'ent', subject: '', year: String(thisYear), grades: [], difficulty: 3, source: '', description: '', tasks: [] },
    FILES,
  );
  const [fileError, setFileError] = useState('');
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  /** Файл, который уже лежит в хранилище: повторная отправка не грузит его второй раз. */
  const uploaded = useRef<{ file: File; path: string } | null>(null);

  function findErrors() {
    const length = draft.title.trim().length;
    const tasks = new Map(draft.tasks.map((task) => [task.id, taskErrors(task, t)] as const));
    return {
      title: length < 3 || length > 160 ? t.titleError : undefined,
      subject: draft.subject ? undefined : t.subjectError,
      file: !draft.file && draft.tasks.length === 0 ? t.needContent : undefined,
      tasks,
    };
  }
  const found = findErrors();
  const invalid = Boolean(found.title || found.subject || found.file) || [...found.tasks.values()].some((errors) => Object.keys(errors).length > 0);
  // До первой отправки ошибок нет: нельзя ругать за поле, до которого не дошли.
  const errors = checked ? found : null;

  function pickFile(file: File | null) {
    setFileError('');
    if (!file) return patch({ file: null });
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return setFileError(t.notPdf);
    if (file.size > MAX_FILE) return setFileError(t.tooBig);
    patch({ file, ...(draft.title.trim() ? {} : { title: titleFromFile(file.name) }) });
  }

  const setTask = (id: string, change: Partial<TaskDraft>) => patch({ tasks: draft.tasks.map((task) => (task.id === id ? { ...task, ...change } : task)) });

  function removeTask(task: TaskDraft) {
    const before = draft.tasks;
    patch({ tasks: before.filter((item) => item.id !== task.id) });
    if (task.prompt.trim() || task.explanation.trim()) toast(t.removed, { icon: 'trash', action: { label: t.undo, onClick: () => patch({ tasks: before }) } });
  }

  async function submit() {
    if (sending) return;
    setChecked(true);
    if (invalid) {
      revealFirstError(formRef.current ?? undefined);
      return;
    }
    setSending(true);
    const supabase = createClient();
    const { file } = draft;
    if (file && uploaded.current?.file !== file) {
      const path = `${profile.id}/${storageObjectName(file.name)}`;
      // Тип передаём сами: телефон присылает файл без него, и бакет такой не принимает.
      const { error } = await supabase.storage.from('archive-materials').upload(path, file, { contentType: 'application/pdf' });
      if (error) {
        console.error('archive-materials', error.message);
        setSending(false);
        toast.error(isRefused(error) ? NO_RIGHTS[language].send : t.uploadError, { duration: 8000 });
        return;
      }
      uploaded.current = { file, path };
    }

    const { data, error } = await supabase
      .from('archive_materials')
      .insert({
        teacher_id: profile.id,
        status: staff ? 'approved' : 'pending',
        title: draft.title.trim(),
        category: draft.category,
        subject: draft.subject,
        difficulty: draft.difficulty,
        year: draft.year ? Number(draft.year) : null,
        source: draft.source.trim(),
        grades: draft.grades,
        description: draft.description.trim(),
        file_path: file ? uploaded.current?.path : null,
        tasks: draft.tasks.map(taskRow),
      })
      .select('id');
    if (error || !data?.length) {
      if (error) console.error('archive_materials', error.message);
      setSending(false);
      toast.error(isRefused(error) ? NO_RIGHTS[language].send : t.failed, { duration: 8000 });
      return;
    }
    const id = data[0].id as string;
    finish();
    onDone(id, file && canExtract && file.size <= MAX_EXTRACT ? extractTasks(id) : null);
  }

  const button = (className: string) => (
    <Button size="lg" type="submit" loading={sending} className={className}>
      {staff ? t.publish : t.propose}
    </Button>
  );
  const heavy = canExtract && draft.file !== null && draft.file.size > MAX_EXTRACT;

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8"
    >
      <div className="min-w-0 space-y-4">
        {restored && <DraftNote onReset={reset} />}

        <FormSection title={t.file}>
          <FileDrop
            label={t.fileLabel}
            optional
            accept="application/pdf,.pdf"
            file={draft.file}
            onFile={pickFile}
            hint={heavy ? t.fileNoTasks : canExtract ? t.fileLive : t.fileOff}
            error={fileError || errors?.file}
          />
        </FormSection>

        <FormSection title={t.about}>
          <TextField label={t.title} placeholder={t.titleExample} maxLength={160} value={draft.title} onChange={(title) => patch({ title })} error={errors?.title} />
          <FieldShell id="material-category" group label={t.category}>
            <div className="flex flex-wrap gap-2">
              {ARCHIVE_CATEGORIES.map(({ id, title }) => (
                <Chip key={id} steady onSurface selected={draft.category === id} onClick={() => patch({ category: id })}>
                  {title[language]}
                </Chip>
              ))}
            </div>
          </FieldShell>
          <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_180px]">
            <SelectField
              label={t.subject}
              placeholder={t.subjectPick}
              value={draft.subject}
              onChange={(subject) => patch({ subject })}
              options={EVENT_SUBJECTS.map((subject) => ({ value: subject.id, label: subject.title[language] }))}
              error={errors?.subject}
            />
            <SelectField
              label={t.year}
              placeholder={t.yearNone}
              value={draft.year}
              onChange={(year) => patch({ year })}
              options={Array.from({ length: thisYear - 2009 }, (_, i) => String(thisYear + 1 - i)).map((year) => ({ value: year, label: year }))}
            />
          </div>
          <GradePicker optional value={draft.grades} onChange={(grades) => patch({ grades })} />
          <FieldShell id="material-difficulty" group label={t.difficulty}>
            <Segmented
              label={t.difficulty}
              size="lg"
              tone="soft"
              fill
              value={String(draft.difficulty)}
              onChange={(level) => patch({ difficulty: Number(level) as Difficulty })}
              options={LEVELS.map((level) => ({ value: String(level), label: String(level), title: DIFFICULTY_TITLE[language][level] }))}
            />
            <p className="pt-2 text-sm text-ink-3" aria-live="polite">
              {DIFFICULTY_TITLE[language][draft.difficulty]}
            </p>
          </FieldShell>
          <TextField label={t.source} placeholder={t.sourceExample} optional maxLength={160} value={draft.source} onChange={(source) => patch({ source })} />
          <TextArea label={t.description} placeholder={t.descriptionExample} optional maxLength={1000} value={draft.description} onChange={(description) => patch({ description })} />
        </FormSection>

        <section aria-labelledby="material-tasks" className="pt-4">
          <h2 id="material-tasks" className="px-1 text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
            {t.tasks}
          </h2>
          <p className="mt-1.5 max-w-[62ch] px-1 text-[15px] leading-snug text-ink-2">{canExtract ? t.tasksLive : t.tasksOff}</p>
          <div className="mt-4 space-y-4">
            {draft.tasks.map((task, index) => (
              <TaskFields
                key={task.id}
                task={task}
                number={index + 1}
                t={t}
                errors={errors?.tasks.get(task.id) ?? {}}
                onChange={(change) => setTask(task.id, change)}
                onRemove={() => removeTask(task)}
              />
            ))}
            <Button size="lg" variant="secondary" className="w-full !bg-surface hover:!bg-line sm:w-auto" onClick={() => patch({ tasks: [...draft.tasks, newTask()] })}>
              <Icon name="plus" size={19} />
              {draft.tasks.length ? t.addMore : t.add}
            </Button>
          </div>
        </section>
      </div>

      <aside className="min-w-0 lg:sticky lg:top-24">
        <h2 className="mb-3 text-[15px] font-bold text-ink-2">{t.preview}</h2>
        <div inert className="max-w-[420px]">
          <MaterialCard
            lang={language}
            solved={new Set()}
            entry={{
              id: 'preview',
              href: '/archive',
              title: draft.title.trim() || t.previewTitle,
              category: draft.category,
              description: draft.description,
              difficulty: draft.difficulty,
              year: draft.year ? Number(draft.year) : null,
              teacher: profile.name,
              taskKeys: draft.tasks.map((task) => task.id),
              hasFile: draft.file !== null,
              subject: draft.subject,
              grades: draft.grades,
            }}
          />
        </div>
        <p className="mt-4 max-w-[420px] text-[15px] leading-snug text-ink-2">{staff ? t.publishNote : t.proposeNote}</p>
        <div className="mt-5 hidden lg:block">{button('w-full')}</div>
      </aside>

      <ActionBar>{button('w-full')}</ActionBar>
    </form>
  );
}

function TaskFields({
  task,
  number,
  t,
  errors,
  onChange,
  onRemove,
}: {
  task: TaskDraft;
  number: number;
  t: FormText;
  errors: TaskErrors;
  onChange: (change: Partial<TaskDraft>) => void;
  onRemove: () => void;
}) {
  const id = `task-${task.id}`;
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const single = task.kind === 'single';

  const setOption = (index: number, value: string) => onChange({ options: task.options.map((option, i) => (i === index ? value : option)) });
  const mark = (index: number) =>
    onChange({ correct: single ? [index] : task.correct.includes(index) ? task.correct.filter((i) => i !== index) : [...task.correct, index].sort((a, b) => a - b) });
  const dropOption = (index: number) =>
    onChange({ options: task.options.filter((_, i) => i !== index), correct: task.correct.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i)) });

  return (
    <section aria-labelledby={`${id}-title`} className="aj-rise rounded-[28px] bg-surface p-5 sm:p-7">
      <div className="-mr-2 -mt-1.5 flex items-center justify-between gap-3">
        <h3 id={`${id}-title`} className="text-[19px] font-extrabold tracking-[-0.02em] text-ink">
          {t.taskN(number)}
        </h3>
        <IconButton icon="trash" tone="danger" label={t.remove} onClick={onRemove} />
      </div>

      <div className="mt-4 space-y-6">
        <FieldShell id={`${id}-kind`} group label={t.kind}>
          <Segmented
            label={t.kind}
            size="lg"
            tone="soft"
            fill
            value={task.kind}
            // У одного верного варианта отметка тоже одна.
            onChange={(kind) => onChange({ kind, correct: kind === 'single' ? task.correct.slice(0, 1) : task.correct })}
            options={[
              { value: 'open', label: t.open },
              { value: 'single', label: t.single },
              { value: 'multiple', label: t.multiple },
            ]}
          />
        </FieldShell>

        <div>
          <FieldShell id={`${id}-prompt`} label={t.prompt} error={errors.prompt}>
            <textarea
              ref={promptRef}
              id={`${id}-prompt`}
              rows={3}
              maxLength={2000}
              placeholder={t.promptExample}
              value={task.prompt}
              onChange={(event) => onChange({ prompt: event.target.value })}
              aria-invalid={errors.prompt ? true : undefined}
              aria-describedby={errors.prompt ? `${id}-prompt-error` : undefined}
              className="aj-field"
            />
          </FieldShell>
          <div className="mt-2.5">
            <MathKeys target={promptRef} onInsert={(prompt) => onChange({ prompt })} />
          </div>
        </div>

        {task.kind === 'open' ? (
          <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_180px]">
            <TextField label={t.answer} maxLength={200} autoComplete="off" value={task.answer} onChange={(answer) => onChange({ answer })} error={errors.answer} />
            <TextField label={t.unit} placeholder={t.unitExample} optional maxLength={30} autoComplete="off" value={task.unit} onChange={(unit) => onChange({ unit })} />
          </div>
        ) : (
          <FieldShell id={`${id}-options`} group label={t.options} hint={single ? t.optionsHintOne : t.optionsHintMany} error={errors.options}>
            <div className="space-y-2">
              {task.options.map((option, index) => (
                <div key={index} className="flex items-center gap-1">
                  <label className="grid h-12 w-11 shrink-0 cursor-pointer place-items-center" data-press>
                    <input type={single ? 'radio' : 'checkbox'} name={`${id}-correct`} checked={task.correct.includes(index)} onChange={() => mark(index)} aria-label={t.correctN(index + 1)} className="aj-check" />
                  </label>
                  <input
                    aria-label={t.optionN(index + 1)}
                    placeholder={t.optionN(index + 1)}
                    maxLength={200}
                    autoComplete="off"
                    value={option}
                    onChange={(event) => setOption(index, event.target.value)}
                    aria-invalid={errors.options && index === 0 ? true : undefined}
                    className="aj-field"
                  />
                  {task.options.length > 2 && <IconButton icon="close" label={t.removeOption} tip={false} onClick={() => dropOption(index)} />}
                </div>
              ))}
              {task.options.length < MAX_OPTIONS && (
                <Button variant="ghost" className="ml-1" onClick={() => onChange({ options: [...task.options, ''] })}>
                  <Icon name="plus" size={18} />
                  {t.addOption}
                </Button>
              )}
            </div>
          </FieldShell>
        )}

        <TextArea label={t.explanation} placeholder={t.explanationExample} rows={4} maxLength={3000} value={task.explanation} onChange={(explanation) => onChange({ explanation })} error={errors.explanation} />
        <TextField label={t.opening} placeholder={t.openingExample} optional maxLength={400} value={task.opening} onChange={(opening) => onChange({ opening })} />
      </div>
    </section>
  );
}
