/**
 * Профиль пользователя: чтение (GET), создание при первом входе (POST) и
 * правка полей персонализации (PATCH).
 *
 * POST выбирает роль один раз: ученик — сразу, родитель — по одноразовому
 * коду от ребёнка. Учителя и модератора назначает админ.
 */

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { parseSocialLinks } from '@/lib/social';
import {
  sanitizeInterests,
  KNOWLEDGE_LEVELS,
  REMINDER_LEADS,
  STUDY_TIMES,
  normalizePhone,
} from '@/lib/profileFields';
import { getServerProfile } from '@/lib/supabase/serverProfile';
import { CUSTOM_GOAL_MAX, GRADES, LEARNING_GOALS } from '@/lib/types';
import type { Grade } from '@/lib/types';
import { checkPersonName } from '@/lib/personName';
import { safeExternalUrl } from '@/lib/safeUrl';
import { SUBJECTS } from '@/data';
import { AVATAR_COLOR_RE, ProfileCreateBody, ProfilePatchBody, isOwnStoragePath, parseBody } from '@/lib/security/schemas';

export async function GET() {
  // Та же функция, что вызывает layout при серверном рендере — иначе две
  // копии логики разошлись бы при первом же изменении схемы профиля.
  const { userId, profile, email, emailConfirmed, schoolClass, failed } = await getServerProfile();
  return NextResponse.json({ userId, profile, email, emailConfirmed, class: schoolClass, failed });
}

/**
 * Донаполнение профиля данными онбординга (класс, предметы, цель, дата).
 *
 * Отдельно от POST: POST создаёт профиль и выбирает роль один раз при
 * регистрации, PATCH правит поля персонализации сколько угодно раз потом.
 * Роль и класс через PATCH не проходят — их менять пользователю нельзя,
 * это дополнительно закрыто грантами на уровне колонок в самой базе.
 */
export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });

  /*
    Строгая схема: неизвестное поле (role, class_id, id…) — сразу 400.
    Раньше такие поля молча отбрасывались; теперь попытка Mass Assignment
    видна в ответе и в логах, а не теряется.
  */
  const parsed = await parseBody(request, ProfilePatchBody);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error, fields: parsed.fields }, { status: 400 });
  const body = parsed.data;

  const patch: Record<string, unknown> = {};

  /*
    Роль нужна до проверки имени: у организации и у человека имя устроено
    по-разному, и правила к ним неприменимы взаимно.
  */
  const { data: own } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  const isCenter = own?.role === 'center';

  if (body.name !== undefined) {
    if (isCenter) {
      /*
        Название организации — не имя человека.

        Здесь стояла общая проверка checkPersonName, требующая две части
        из букв: «Иванов Пётр». Любое настоящее название её не проходит —
        «OpenEdu» одно слово, «Учебный центр №5» содержит цифру, — и центр
        не мог сохранить собственное название вовсе. Ошибка при этом
        выглядела как «проверьте связь», хотя связь была ни при чём.
      */
      const orgName = String(body.name).trim();
      if (orgName.length < 2 || orgName.length > 120) {
        return NextResponse.json({ error: 'invalid_org_name' }, { status: 400 });
      }
      patch.name = orgName;
      patch.org_name = orgName;
    } else {
      /*
        У человека имя видно одноклассникам в рейтинге, поэтому проверка
        строже, чем «поле не пустое». PATCH можно вызвать напрямую, минуя
        форму, — значит проверка нужна и здесь.
      */
      const checked = checkPersonName(body.name);
      if (!checked.ok) return NextResponse.json({ error: 'invalid_name', message: checked.reason }, { status: 400 });
      patch.name = checked.value;
    }
  }

  /*
    Контакт и сайт организации меняются только самой организацией:
    ученику и учителю эти поля не принадлежат, и молча принимать их от
    них значило бы завести способ записать чужие данные себе в профиль.
  */
  if (isCenter) {
    if (typeof body.orgName === 'string') {
      const value = body.orgName.trim();
      if (value.length >= 2 && value.length <= 120) {
        patch.org_name = value;
        patch.name = value;
      }
    }
    if (typeof body.orgContact === 'string') {
      const value = body.orgContact.trim();
      patch.org_contact = value ? value.slice(0, 200) : null;
    }
    if (typeof body.orgSite === 'string') {
      const value = body.orgSite.trim();
      // Ссылку пропускаем через ту же проверку, что и остальные внешние
      // адреса: javascript: и data: в профиле не нужны.
      patch.org_site = value ? safeExternalUrl(value) : null;
    }
  }

  /*
    Класс, предметы и цель проверяются по справочникам, а не принимаются
    на веру. Ниже по коду то же самое уже делается для интересов, уровня
    подготовки и расписания — эти три поля просто оставались исключением.
    PATCH — обычный HTTP-запрос: «выбор из списка» существует только в
    форме, а мимо неё сюда приходит что угодно. Класс 99 или цель
    «qwerty» сохранились бы в базу и разъехались бы по расчёту плана,
    который ищет тему по классу и цели.
  */
  if (typeof body.grade === 'number' && GRADES.includes(body.grade as Grade)) {
    patch.grade = body.grade;
  }

  if (Array.isArray(body.subjectIds)) {
    const known = new Set(SUBJECTS.map((subject) => subject.id));
    // Дубли убираем, неизвестные предметы отбрасываем молча: массив
    // уходит в базу как есть и потом используется как источник истины.
    patch.subject_ids = [...new Set(body.subjectIds)].filter(
      (id): id is string => typeof id === 'string' && known.has(id),
    );
  }

  if (typeof body.goal === 'string' && LEARNING_GOALS.some((item) => item.id === body.goal)) {
    patch.goal = body.goal;
    /*
      Своя формулировка хранится только вместе с целью 'custom'. Если
      ученик передумал и выбрал готовый вариант, старый текст стирается:
      иначе он остался бы в базе и продолжал уходить в промпт наставника,
      противореча выбранной цели.

      Обрезаем по той же длине, что стоит в CHECK базы, — иначе вставка
      просто упала бы ошибкой вместо понятного поведения.
    */
    if (body.goal === 'custom') {
      const own = typeof body.goalCustom === 'string' ? body.goalCustom.trim() : '';
      patch.goal_custom = own ? own.slice(0, CUSTOM_GOAL_MAX) : null;
    } else {
      /*
        Готовая цель стирает прежнюю формулировку: иначе она осталась бы в
        базе и продолжала уходить в промпт наставника вопреки выбору.
      */
      patch.goal_custom = null;
    }
  }
  if (typeof body.targetDate === 'string' || body.targetDate === null) patch.target_date = body.targetDate;
  /*
    Подпись к сроку пишет сам ученик, поэтому обрезаем длину и превращаем
    пустую строку в null: «срок без названия» — это отсутствие подписи, а
    не подпись из пробелов.
  */
  if (typeof body.targetLabel === 'string' || body.targetLabel === null) {
    patch.target_label =
      typeof body.targetLabel === 'string' ? body.targetLabel.trim().slice(0, 120) || null : null;
  }
  if (typeof body.avatarColor === 'string') {
    if (!AVATAR_COLOR_RE.test(body.avatarColor)) return NextResponse.json({ error: 'invalid_avatar_color' }, { status: 400 });
    patch.avatar_color = body.avatarColor;
  }
  /*
    Путь к фото — только в собственной папке пользователя. Иначе в профиль
    можно было записать чужой файл (чужое фото как своё) или путь с «..».
  */
  for (const value of [body.avatarPhotoPath, body.avatar_photo_path]) {
    if (value === undefined) continue;
    if (value !== null && !isOwnStoragePath(value, user.id)) {
      return NextResponse.json({ error: 'invalid_avatar_path' }, { status: 400 });
    }
    patch.avatar_photo_path = value;
  }
  /*
    Ссылки чистим на сервере повторно, а не доверяем клиенту.
    Форма уже проверяет адрес, но PATCH — обычный HTTP-запрос: его можно
    отправить в обход интерфейса и положить в профиль javascript:-ссылку,
    которая сработает у того, кто откроет этот профиль.
  */
  if (Array.isArray(body.socialLinks)) patch.social_links = parseSocialLinks(body.socialLinks);

  /*
    Дальше — поля, добавленные вместе с контактами и приватностью.

    Каждое проверяется по своему справочнику, а не принимается как есть.
    PATCH — обычный HTTP-запрос, и «выбор из списка» существует только в
    форме: в обход неё сюда можно прислать любую строку, любой массив и
    любое число, и всё это осталось бы в базе и разъехалось по интерфейсу.
  */
  if (typeof body.phone === 'string' || body.phone === null) {
    const phone = body.phone === null ? null : normalizePhone(body.phone);
    // Пустая строка — это «стереть номер», а мусор — повод отказать целиком,
    // иначе человек увидит «сохранено» там, где ничего не сохранилось.
    if (body.phone !== null && body.phone.trim() !== '' && phone === null) {
      return NextResponse.json({ error: 'invalid_phone' }, { status: 400 });
    }
    patch.phone = phone;
  }

  if (body.knowledgeLevel === null) patch.knowledge_level = null;
  else if (
    typeof body.knowledgeLevel === 'string' &&
    KNOWLEDGE_LEVELS.some((item) => item.id === body.knowledgeLevel)
  ) {
    patch.knowledge_level = body.knowledgeLevel;
  }

  if (Array.isArray(body.interests)) {
    // Готовые id и проверенные свои строки; лишнее отбрасываем молча.
    patch.interests = sanitizeInterests(body.interests);
  }

  // Обложка профиля — только из готовых (проверка повторена в базе).
  if (body.coverStyle === null) patch.cover_style = null;
  else if (typeof body.coverStyle === 'string' && ['indigo', 'waves', 'circles', 'stars'].includes(body.coverStyle)) {
    patch.cover_style = body.coverStyle;
  }
  if (typeof body.bio === 'string') patch.bio = body.bio.trim().slice(0, 800) || null;
  if (typeof body.availability === 'string') patch.availability = body.availability.trim().slice(0, 400) || null;

  for (const [key, column] of [
    ['leaderboardAnonymous', 'leaderboard_anonymous'],
    ['profileVisible', 'profile_visible'],
    ['progressVisible', 'progress_visible'],
    ['notifyLearning', 'notify_learning'],
    ['notifyOrg', 'notify_org'],
    ['notifyMarketing', 'notify_marketing'],
    ['notifyDigest', 'notify_digest'],
    ['discoverable', 'discoverable'],
    ['friendsSeeEvents', 'friends_see_events'],
    ['friendsVisibleToParents', 'friends_visible_to_parents'],
  ] as const) {
    if (typeof body[key] === 'boolean') patch[column] = body[key];
  }

  if (Array.isArray(body.studyDays)) {
    patch.study_days = [...new Set(body.studyDays)].filter(
      (day) => typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6,
    );
  }

  if (body.studyTime === null) patch.study_time = null;
  else if (typeof body.studyTime === 'string' && STUDY_TIMES.some((item) => item.id === body.studyTime)) {
    patch.study_time = body.studyTime;
  }

  if (body.reminderLead === null) patch.reminder_lead_minutes = null;
  else if (typeof body.reminderLead === 'number' && REMINDER_LEADS.includes(body.reminderLead as 15)) {
    patch.reminder_lead_minutes = body.reminderLead;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'nothing_to_update' }, { status: 400 });
  }

  const { error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', user.id);

  if (error) {
    /*
      Сообщение базы уходит в лог, а не только в ответ.

      Доступ к profiles закрыт грантами на уровне колонок, и самая частая
      поломка здесь такая: колонку добавили, а право на неё выдать забыли.
      Снаружи это выглядит как безликий 403 «Не удалось сохранить» на
      последнем шаге регистрации, и по нему невозможно понять, что дело в
      одном недостающем гранте. В логе видно сразу.
    */
    console.error('Профиль не сохранён', { patch: Object.keys(patch), message: error.message });
    return NextResponse.json({ error: 'profile_update_failed' }, { status: 403 });
  }

  /*
    Читаем профиль отдельным вызовом, а не через RETURNING.
    Телефон закрыт правом на колонку, поэтому select('*') на profiles
    больше не проходит даже у владельца: грант выдан роли, а не строке.
    Функция с правами владельца отдаёт свою строку целиком.
  */
  const { data: updated } = await supabase.rpc('get_own_profile').maybeSingle();
  return NextResponse.json({ profile: updated ?? null });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });

  const parsed = await parseBody(request, ProfileCreateBody);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error === 'invalid_body' ? 'invalid_role' : parsed.error, fields: parsed.fields }, { status: 400 });
  const body = parsed.data;
  let role: string = body.role;
  let inviteCode: string = body.inviteCode ?? '';

  /*
    Первый вход просят завершить дважды: письмо открыли в двух вкладках или
    страница перезагрузилась на полпути. Профиль уже есть, значит всё готово:
    отказ здесь показал бы человеку ошибку при удавшейся регистрации.
  */
  const auto = role === 'auto';
  const own = async () => {
    const { data } = await supabase.rpc('get_own_profile').maybeSingle<{ id: string | null }>();
    return data?.id ? data : null;
  };
  if (auto) {
    const ready = await own();
    if (ready) return NextResponse.json({ profile: ready });
  }

  /*
    'auto' — первый вход после регистрации. Родитель, подтвердивший почту
    по письму, приходит сюда без формы: его выбор и код ребёнка лежат в
    метаданных пользователя с момента signUp. Метаданные человек может
    переписать сам — это не страшно, код всё равно проверяет база.
  */
  if (auto) {
    const meta = user.user_metadata ?? {};
    const savedCode = typeof meta.parent_code === 'string' ? meta.parent_code : '';
    if (inviteCode || (meta.signup_role === 'parent' && savedCode)) {
      role = 'parent';
      inviteCode = inviteCode || savedCode;
    } else {
      role = 'student';
    }
  }

  /*
    Сам себе человек выбирает только две роли: ученик или родитель.
    Учителя и модератора назначает админ (admin_set_role), центры на пилоте
    выключены. Любая другая роль в запросе — отказ, а не тихий «ученик».
  */
  if (role !== 'student' && role !== 'parent') {
    return NextResponse.json({ error: 'invalid_role' }, { status: 400 });
  }

  const name: string = user.user_metadata?.full_name || user.user_metadata?.name || user.email || 'Без имени';

  if (role === 'parent') {
    /*
      Родитель приходит с одноразовым кодом от ребёнка. Профиль с ролью
      parent создаёт сама функция в базе: обычной политики на вставку
      родителя нет, иначе любой назвал бы себя родителем без кода.
    */
    const code = inviteCode.trim();
    if (!/^[0-9a-zA-Z]{8}$/.test(code)) {
      return NextResponse.json({ error: 'invite_invalid' }, { status: 400 });
    }
    const { data: childName, error } = await supabase.rpc('redeem_parent_invite', { p_code: code, p_name: name });
    if (error) {
      const known = ['invite_invalid', 'invite_own', 'parents_only'].find((key) => error.message.includes(key));
      // Код одноразовый: соседний запрос успел его принять и создать профиль.
      const ready = auto && known === 'invite_invalid' ? await own() : null;
      if (ready) return NextResponse.json({ profile: ready });
      if (!known) console.error('Код родителя не принят', { code: error.code, message: error.message });
      return NextResponse.json({ error: known ?? 'profile_create_failed' }, { status: known ? 400 : 500 });
    }
    return NextResponse.json({ profile: await own(), childName: childName ?? null });
  }

  const { error } = await supabase.from('profiles').insert({ id: user.id, role, name, class_id: null });
  // 23505: строка уже есть, её успел создать соседний запрос.
  if (error && error.code !== '23505') {
    console.error('Профиль не создан', { code: error.code, message: error.message });
    return NextResponse.json({ error: 'profile_create_failed' }, { status: 403 });
  }

  // Созданную строку читаем функцией: RETURNING не проходит, потому что
  // телефон закрыт правом на колонку (см. get_own_profile).
  return NextResponse.json({ profile: await own() });
}
