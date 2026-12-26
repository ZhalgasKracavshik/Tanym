/**
 * Обновляет сессию Supabase и закрывает продукт от неавторизованных.
 *
 * Две задачи в одном месте намеренно. Обновление токена нужно на каждом
 * запросе (иначе access-токен протухает через час, а сервер продолжает
 * считать пользователя вошедшим), а проверка доступа обязана стоять там же,
 * где уже известен пользователь.
 *
 * Почему проверка здесь, а не на каждой странице: middleware — единственная
 * точка, через которую проходят все маршруты. Проверки на страницах
 * забываются при добавлении новой страницы, и новая страница по умолчанию
 * оказывается открытой. Здесь по умолчанию закрыто всё, а исключения
 * перечислены явным списком ниже.
 */

import { isStaff } from '@/lib/roles';
import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { isDisabledPath } from '@/lib/pilot';
import { buildCsp, generateNonce } from '@/lib/security/csp';
import { checkWriteRateLimit } from '@/lib/security/rate-limit';
import { isAllowedOrigin } from '@/lib/security/origin';
import { LOCALE_COOKIE, localeOfPath, pickLocale, stripLocale, withLocale } from '@/lib/locale';

/** Служебные адреса вне языка: API, возврат OAuth. */
function isServicePath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/') || pathname.startsWith('/auth/');
}

/**
 * Страницы, доступные без входа.
 *
 * Лендинг и экраны входа — очевидно. Страницы для школ и центров тоже:
 * это B2B-предложение о сотрудничестве, и требовать от директора школы
 * регистрацию, чтобы прочитать, что мы предлагаем, — значит потерять его
 * на первом же шаге.
 */
const PUBLIC_PATHS = new Set([
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  // Что хранится об ученике — читают до регистрации, значит без сессии.
  '/privacy',
]);

/**
 * Префиксы, которые обязаны работать до появления сессии.
 *
 * /auth/callback — точка возврата OAuth, вызывается ровно тогда, когда
 * сессии ещё нет. /api/profile — его дёргает сам провайдер авторизации
 * со страниц входа, и он корректно отвечает {profile: null} гостю.
 */
// /api/cron — вызывает Vercel Cron без сессии; роут сам проверяет CRON_SECRET.
// /s/<код> — ссылка школы с QR-плаката: гость видит название школы до входа.
const PUBLIC_PREFIXES = ['/auth/callback', '/api/profile', '/api/csp-report', '/api/cron', '/s', '/consent'];

/**
 * Афиша открыта гостям: ссылку на олимпиаду пересылают в чат класса, и
 * требовать вход, чтобы увидеть срок, значит потерять человека на первом
 * шаге. Открыт список и страницы событий, но не форма публикации.
 * В базе гостю видны только одобренные события (pilot_public_events).
 */
function isPublicEventsPath(pathname: string): boolean {
  if (pathname === '/events') return true;
  // Вторая строка — файл календаря со сроком того же события и «Проверь себя».
  return /^\/events\/[0-9a-f-]{36}$/i.test(pathname) || /^\/api\/events\/[0-9a-f-]{36}\/(?:calendar|check)$/i.test(pathname);
}

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (isPublicEventsPath(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/** Методы, которые что-то меняют: на них действует ограничитель частоты. */
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function proxy(request: NextRequest) {
  const { pathname: rawPath, search } = request.nextUrl;

  /*
    Язык в адресе. Страница без префикса (/events, ссылка со старого
    QR-плаката /s/КОД) уводится на тот же адрес с языком: прошлый выбор
    из cookie, иначе язык браузера, иначе русский. 307, а не 308: ответ
    зависит от cookie, и браузер не должен запоминать его навсегда.
  */
  const service = isServicePath(rawPath);
  const locale = service ? null : localeOfPath(rawPath);
  if (!service && !locale) {
    const target = pickLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get('accept-language'));
    const url = request.nextUrl.clone();
    url.pathname = withLocale(rawPath, target);
    return NextResponse.redirect(url, 307);
  }
  const lang = locale ?? 'ru';
  // Все проверки ниже работают с путём без языка: списки публичных страниц не меняются.
  const pathname = service ? rawPath : stripLocale(rawPath);

  /*
    Разделы, выключенные на пилот (см. lib/pilot.ts), отвечают 404 до
    любой другой работы — и гостю, и вошедшему. Не редирект на главную:
    иначе закрытый раздел выглядел бы как поломка навигации.
  */
  if (isDisabledPath(pathname)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    return NextResponse.rewrite(new URL(`/${lang}/_pilot-disabled`, request.url), { status: 404 });
  }

  /*
    Отчёты CSP шлёт сам браузер, а не человек: считать их в лимит записи
    значит отнимать у ученика попытки сохранить событие из-за чужой ошибки.
  */
  if (pathname.startsWith('/api/') && pathname !== '/api/csp-report' && WRITE_METHODS.has(request.method)) {
    // CSRF: запись в API — только со страниц самого сайта (lib/security/origin.ts).
    if (!isAllowedOrigin(request.headers, request.nextUrl.host)) {
      return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
    }
    const verdict = await checkWriteRateLimit(request);
    if (!verdict.allowed) {
      return NextResponse.json(
        { error: 'rate_limited' },
        { status: 429, headers: { 'Retry-After': String(verdict.retryAfterSeconds) } }
      );
    }
  }

  /*
    CSP с nonce: политика уходит и в заголовок запроса (по нему Next.js
    ставит nonce своим скриптам при рендере), и в ответ (её исполняет
    браузер). Подробности — в lib/security/csp.ts.
  */
  const nonce = generateNonce();
  const csp = buildCsp(nonce);
  request.headers.set('x-nonce', nonce);
  request.headers.set('content-security-policy', csp);

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublic(pathname)) {
    /*
      API отвечает кодом, а не редиректом. Клиентский fetch() молча пошёл бы
      по 302 на HTML-страницу входа и упал бы уже на разборе JSON — ошибка
      выглядела бы как «сломался парсинг», а не «нужно войти».
    */
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
    }

    const loginUrl = new URL(`/${lang}/login`, request.url);
    loginUrl.searchParams.set('next', rawPath + search);
    const redirect = NextResponse.redirect(loginUrl);

    /*
      Куки, обновлённые выше, нужно перенести руками: NextResponse.redirect
      создаёт новый объект ответа, и свежий токен, выданный на этом же
      запросе, иначе потерялся бы — пользователь получил бы разлогинивание
      ровно в тот момент, когда токен успешно обновился.
    */
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  /*
    Админка — только со вторым фактором (TOTP). Сама граница в базе
    (миграция pilot_admin_mfa: без aal2 админ ничего не одобрит и не
    поменяет); здесь — чтобы вместо пустой админки с ошибками человек сразу
    попал на экран кода. Роль смотрим только на /admin и только пока сессия
    без второго фактора: остальным запросам лишний поход в базу не нужен.
  */
  if (user && !isPublic(pathname) && !pathname.startsWith('/api/') && pathname !== '/mfa') {
    // Уровень читается из токена сессии — без запроса к серверу.
    const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (level && level.currentLevel !== 'aal2') {
      const adminPath = pathname === '/admin' || pathname.startsWith('/admin/');
      // Подключил второй фактор, но вошёл только паролем — код нужен на любой странице.
      let needsCode = level.nextLevel === 'aal2';
      if (!needsCode && adminPath) {
        const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
        needsCode = isStaff(profile?.role);
      }
      if (needsCode) {
        const mfaUrl = new URL(`/${lang}/mfa`, request.url);
        mfaUrl.searchParams.set('next', rawPath + search);
        const redirect = NextResponse.redirect(mfaUrl);
        response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
        return redirect;
      }
    }
  }

  response.headers.set('Content-Security-Policy', csp);
  // Запоминаем язык: следующий адрес без префикса откроется на нём же.
  if (locale && request.cookies.get(LOCALE_COOKIE)?.value !== locale) {
    response.cookies.set(LOCALE_COOKIE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  }
  return response;
}

/*
  Статические файлы проходят мимо проверки.

  В списке исключений были только картинки, и всё остальное из public
  попадало в middleware наравне со страницами: гостю вместо файла уходил
  редирект на /login, то есть HTML. На звуке клавиатуры это выражалось в
  «Unable to decode audio data» — декодер получал разметку страницы вместо
  wav. Заодно снимается лишняя проверка сессии на каждый шрифт и значок.
*/
export const config = {
  matcher: [
    /*
      Мимо прокси — только настоящие файлы из public: в корне (og.jpg,
      robots.txt, sitemap.xml…), /sw.js уведомлений, /sounds, картинки города /city/<имя>.webp
      и его 3D-модели /city/m/<имя>.bin (сама страница /city проверяется).
      Раньше исключение срабатывало
      на любой глубине, и «/archive/x.png» открывался гостю без входа и без
      CSP. Страницы приложения теперь всегда проходят проверку.
    */
    '/((?!_next/static|_next/image|favicon.ico|sw\\.js$|sounds/|city/[a-z0-9-]+\\.webp$|city/m/[a-z0-9]+\\.bin$|[^/]+\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|wav|mp3|ogg|m4a|woff|woff2|ttf|otf|webmanifest|txt|xml)$).*)',
  ],
};
