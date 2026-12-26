/**
 * Строгие схемы тел запросов к API (Zod).
 *
 * Правило проекта: верхний уровень каждого тела — `.strict()`. Лишнее поле
 * («role», «student_id», «class_id», «status»…) — это не «проигнорируем»,
 * а отказ 400: так Mass Assignment виден сразу, а не тихо отбрасывается
 * где-то в середине обработчика.
 *
 * Схемы проверяют форму и предельные размеры. Смысловую нормализацию
 * (справочники, обрезка, проверка имени) делают сами роуты — она там уже
 * была и покрыта тестами.
 *
 * Идентификатор пользователя и его роль в схемах не встречаются ни разу
 * и встречаться не должны: они берутся только из серверной сессии.
 */

import { z } from 'zod';
import { CITY_CATEGORIES } from '../city';
import { isPushEndpoint } from '../pushEndpoint';
import { QUICK_CHECK_SIZE } from '../quickCheck';
import { safeExternalUrl } from '../safeUrl';

export const CitySubmissionSchema = z.object({
  title: z.string().trim().min(3).max(140),
  category: z.enum(CITY_CATEGORIES),
  level: z.enum(['school', 'city', 'region', 'national', 'international']),
  place: z.enum(['first', 'second', 'third', 'participant']),
  happened_on: z.iso.date().refine(value => value >= '2000-01-01'),
  description: z.string().trim().max(600).default(''),
  organizer: z.string().trim().max(120).default(''),
  proof_url: z.string().trim().max(1000).default('').transform((value, ctx) => {
    if (!value) return null;
    const href = safeExternalUrl(value);
    if (href && /^https:\/\//i.test(value) && href.length <= 1000) {
      const parsed = new URL(href);
      if (!parsed.username && !parsed.password) return href;
    }
    ctx.addIssue({ code: 'custom', message: 'invalid_url' });
    return z.NEVER;
  }),
}).strict();

export const LanguageSchema = z.enum(['ru', 'kk', 'en']);

/** POST /api/events/[id]/check — ответы «Проверь себя». Ни баллов, ни вердикта от клиента не принимаем. */
export const QuickCheckBody = z
  .object({
    answers: z
      .array(z.object({ taskId: z.string().min(1).max(200), answer: z.string().max(300) }).strict())
      .length(QUICK_CHECK_SIZE),
  })
  .strict();

const PushEndpoint = z.string().refine(isPushEndpoint, 'invalid_endpoint');

/** POST /api/push — адрес браузера для уведомлений. Чей он, решает сессия. */
export const PushSubscribeBody = z
  .object({
    endpoint: PushEndpoint,
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{40,200}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
    lang: LanguageSchema,
  })
  .strict();

export const PushUnsubscribeBody = z.object({ endpoint: PushEndpoint }).strict();

/** Реплика истории диалога. Вложенные объекты не strict: клиент хранит в них служебные поля (live). */
const HistoryMessage = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().max(10_000),
  at: z.string().max(64).optional(),
  live: z.boolean().optional(),
});

/** Профиль уходит в промпт только через sanitizeProfile — здесь проверяем лишь, что это объект. */
const PromptProfile = z.record(z.string(), z.unknown()).nullable().optional();

const History = z.array(HistoryMessage).max(500).optional();

export const SocraticBody = z
  .object({
    taskId: z.string().min(1).max(200),
    message: z.string().max(4_000),
    language: LanguageSchema.optional(),
    history: History,
    profile: PromptProfile,
  })
  .strict();

export const ChatBody = z
  .object({
    question: z.string().max(4_000),
    language: LanguageSchema.optional(),
    history: History,
    profile: PromptProfile,
    subjectId: z.string().max(100).nullable().optional(),
    topicId: z.string().max(200).nullable().optional(),
  })
  .strict();

export const FeedbackBody = z
  .object({
    taskId: z.string().min(1).max(200),
    topicId: z.string().max(200).optional(),
    language: LanguageSchema.optional(),
    answer: z.string().max(2_000),
    profile: PromptProfile,
    skillMastery: z.number().optional(),
    /** Тему учителя клиент присылает целиком, но сервер берёт задание из базы, а не отсюда. */
    task: z.record(z.string(), z.unknown()).optional(),
    explain: z.boolean().optional(),
  })
  .strict();

export const PlanBody = z
  .object({
    subjectId: z.string().max(100),
    language: LanguageSchema.optional(),
    profile: PromptProfile,
    diagnostic: z.record(z.string(), z.unknown()).nullable().optional(),
    ranked: z.array(z.record(z.string(), z.unknown())).max(50).optional(),
    weakSkills: z.array(z.record(z.string(), z.unknown())).max(50).optional(),
    daysLeft: z.number().nullable().optional(),
  })
  .strict();

const Uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export const ExtractBody = z.object({ materialId: Uuid }).strict();

export const TopicBody = z
  .object({
    subjectId: z.string().max(100),
    title: z.string().max(200),
    summary: z.string().max(2_000),
    grades: z.array(z.number()).max(12).optional(),
    difficulty: z.number().optional(),
    estimatedMinutes: z.number().optional(),
    tasks: z.array(z.record(z.string(), z.unknown())).max(50),
  })
  .strict();

/**
 * POST /api/profile — создание профиля. Роль здесь — только выбор между
 * «ученик» и «родитель» (остальное роут отклоняет); назначение учителя,
 * модератора и админа идёт через admin_set_role в базе.
 */
export const ProfileCreateBody = z
  .object({
    role: z.enum(['student', 'parent', 'auto']),
    inviteCode: z.string().max(32).optional(),
  })
  .strict();

const nullableString = (max: number) => z.string().max(max).nullable().optional();

/**
 * PATCH /api/profile — только поля персонализации. Ни role, ни class_id,
 * ни id здесь нет: такой запрос получает 400 ещё до базы (а в базе их
 * дополнительно закрывают гранты на уровне колонок).
 */
export const ProfilePatchBody = z
  .object({
    name: z.string().max(200).optional(),
    orgName: z.string().max(200).optional(),
    orgContact: z.string().max(400).optional(),
    orgSite: z.string().max(400).optional(),
    grade: z.number().optional(),
    subjectIds: z.array(z.string().max(100)).max(50).optional(),
    goal: z.string().max(60).optional(),
    goalCustom: z.string().max(400).optional(),
    targetDate: nullableString(40),
    targetLabel: nullableString(400),
    avatarColor: z.string().max(40).optional(),
    avatarPhotoPath: nullableString(300),
    avatar_photo_path: nullableString(300),
    socialLinks: z.array(z.unknown()).max(20).optional(),
    phone: nullableString(40),
    knowledgeLevel: nullableString(40),
    interests: z.array(z.string().max(60)).max(40).optional(),
    coverStyle: nullableString(40),
    bio: z.string().max(4_000).optional(),
    availability: z.string().max(2_000).optional(),
    leaderboardAnonymous: z.boolean().optional(),
    profileVisible: z.boolean().optional(),
    progressVisible: z.boolean().optional(),
    notifyLearning: z.boolean().optional(),
    notifyOrg: z.boolean().optional(),
    notifyMarketing: z.boolean().optional(),
    notifyDigest: z.boolean().optional(),
    discoverable: z.boolean().optional(),
    friendsSeeEvents: z.boolean().optional(),
    friendsVisibleToParents: z.boolean().optional(),
    studyDays: z.array(z.number()).max(7).optional(),
    studyTime: nullableString(40),
    reminderLead: z.number().nullable().optional(),
  })
  .strict();

/** Цвет аватара — из палитры CSS-переменных или hex, без произвольного CSS. */
export const AVATAR_COLOR_RE = /^(?:#[0-9a-f]{3,8}|[a-z][a-z0-9-]{0,30})$/i;

/** Путь фото аватара: только в собственной папке пользователя в бакете avatars. */
export function isOwnStoragePath(path: string, userId: string): boolean {
  return new RegExp(`^${userId}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$`).test(path) && !path.includes('..');
}

/**
 * Разобрать JSON-тело и проверить схемой. Возвращает данные или код
 * ошибки без подробностей валидатора: подробности клиенту не нужны,
 * а сообщения Zod раскрывают внутреннее устройство API.
 */
export async function parseBody<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; error: 'invalid_json' | 'invalid_body'; fields: string[] }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { ok: false, error: 'invalid_json', fields: [] };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    // Имена полей (не значения) — достаточно, чтобы фронтенд понял, что не так.
    const fields = [...new Set(parsed.error.issues.flatMap((issue) => issue.path.map(String).concat(
      issue.code === 'unrecognized_keys' ? (issue as { keys?: string[] }).keys ?? [] : [],
    )))].slice(0, 10);
    return { ok: false, error: 'invalid_body', fields };
  }
  return { ok: true, data: parsed.data };
}
