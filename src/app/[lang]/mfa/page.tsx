'use client';

/**
 * Второй фактор администратора (TOTP: Google Authenticator, Microsoft
 * Authenticator, 2FAS, Яндекс Ключ и т. п.).
 *
 * Два режима:
 * - подключение: QR-код или ключ вручную → первый код из приложения;
 * - вход: шестизначный код из уже подключённого приложения.
 *
 * Сюда приводит src/proxy.ts при входе в /admin без второго фактора.
 * Настоящая защита — в базе (миграция pilot_admin_mfa): без кода админ не
 * может ничего одобрить, опубликовать или поменять роль, даже если
 * обойдёт эту страницу.
 */

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/lib/navigation';
import { createClient } from '@/lib/supabase/client';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';
import { safeNextPath } from '@/lib/security/redirect';
import { useLang, type Dict } from '@/lib/i18n';
import { AuthShell, FormMessage, SubmitButton } from '@/components/auth-ui';
import { Button, Skeleton } from '@/components/ui';
import { CodeField } from '@/components/ui/CodeField';
import { CopyButton } from '@/components/ui/CopyButton';
import { revealFirstError } from '@/components/ui/fields';
import { SITE_NAME } from '@/lib/site';

type Mode = 'loading' | 'enroll' | 'verify' | 'error';

const TEXT: Dict<{
  heroTitle: string;
  heroText: string;
  enrollTitle: string;
  enrollSubtitle: string;
  verifyTitle: string;
  verifySubtitle: string;
  step1: string;
  step2: string;
  manualKey: string;
  code: string;
  codeHint: string;
  submit: string;
  wrongCode: string;
  loadError: string;
  retry: string;
  lostPhone: string;
  signOut: string;
}> = {
  ru: {
    heroTitle: 'Админка под двумя ключами',
    heroText: `Пароль может утечь, код из телефона нет. Без него никто не опубликует событие от имени ${SITE_NAME} и не увидит почты учеников.`,
    enrollTitle: 'Подключите приложение-аутентификатор',
    enrollSubtitle: 'Это нужно один раз. Потом при входе в админку понадобится только код.',
    verifyTitle: 'Код из приложения',
    verifySubtitle: `Откройте приложение-аутентификатор и введите шесть цифр для ${SITE_NAME}.`,
    step1: '1. Откройте Google Authenticator, Microsoft Authenticator или 2FAS и отсканируйте QR-код.',
    step2: '2. Введите шесть цифр, которые покажет приложение.',
    manualKey: 'Не сканируется? Введите ключ вручную:',
    code: 'Код из приложения',
    codeHint: 'Код меняется каждые 30 секунд.',
    submit: 'Подтвердить',
    wrongCode: 'Код не подошёл. Проверьте, что время на телефоне выставлено автоматически, и введите новый код.',
    loadError: 'Не получилось связаться с сервером. Проверьте интернет.',
    retry: 'Попробовать ещё раз',
    lostPhone: 'Потеряли телефон? Напишите владельцу платформы: второй фактор сбросят, и приложение можно будет подключить заново.',
    signOut: 'Выйти',
  },
  kk: {
    heroTitle: 'Әкімші бөлімі екі кілтпен',
    heroText: `Құпия сөз жылыстауы мүмкін, ал телефондағы код жылыстамайды. Онсыз ешкім ${SITE_NAME} атынан іс-шара жарияламайды және оқушылардың поштасын көрмейді.`,
    enrollTitle: 'Аутентификатор қосымшасын қосыңыз',
    enrollSubtitle: 'Мұны бір рет қана жасайсыз. Кейін әкімші бөліміне кіргенде тек код керек болады.',
    verifyTitle: 'Қосымшадағы код',
    verifySubtitle: `Аутентификаторды ашып, ${SITE_NAME} үшін алты санды енгізіңіз.`,
    step1: '1. Google Authenticator, Microsoft Authenticator немесе 2FAS ашып, QR-кодты сканерлеңіз.',
    step2: '2. Қосымша көрсеткен алты санды енгізіңіз.',
    manualKey: 'Сканерленбей ме? Кілтті қолмен енгізіңіз:',
    code: 'Қосымшадағы код',
    codeHint: 'Код әр 30 секунд сайын өзгереді.',
    submit: 'Растау',
    wrongCode: 'Код сәйкес келмеді. Телефондағы уақыт автоматты екенін тексеріп, жаңа кодты енгізіңіз.',
    loadError: 'Сервермен байланыс жоқ. Интернетті тексеріңіз.',
    retry: 'Қайталап көру',
    lostPhone: 'Телефон жоғалды ма? Платформа иесіне жазыңыз: екінші фактор өшіріледі, содан кейін қосымшаны қайта қосуға болады.',
    signOut: 'Шығу',
  },
  en: {
    heroTitle: 'Admin under two keys',
    heroText: `A password can leak, the code on your phone cannot. Without it nobody can publish an event as ${SITE_NAME} or see student emails.`,
    enrollTitle: 'Connect an authenticator app',
    enrollSubtitle: 'You do this once. After that only a code is needed to open the admin panel.',
    verifyTitle: 'Code from your app',
    verifySubtitle: `Open your authenticator app and enter the six digits for ${SITE_NAME}.`,
    step1: '1. Open Google Authenticator, Microsoft Authenticator or 2FAS and scan the QR code.',
    step2: '2. Enter the six digits the app shows.',
    manualKey: "Can't scan? Enter the key manually:",
    code: 'Code from the app',
    codeHint: 'The code changes every 30 seconds.',
    submit: 'Confirm',
    wrongCode: "The code didn't match. Make sure your phone's time is set automatically and try a fresh code.",
    loadError: 'Could not reach the server. Check your internet.',
    retry: 'Try again',
    lostPhone: 'Lost your phone? Contact the platform owner: they will reset the second factor so you can connect the app again.',
    signOut: 'Log out',
  },
};

function MfaForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNextPath(params.get('next'), '/admin');
  const { signOut } = useSchoolAuth();
  const t = TEXT[useLang()];

  const [mode, setMode] = useState<Mode>('loading');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const supabase = createClient();
      const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (cancelled) return;
      if (level?.currentLevel === 'aal2') {
        window.location.replace(next);
        return;
      }
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
      if (cancelled) return;
      if (listError || !factors) {
        setMode('error');
        return;
      }
      const verified = factors.totp.find((factor) => factor.status === 'verified');
      if (verified) {
        setFactorId(verified.id);
        setMode('verify');
        return;
      }
      // Брошенная на середине попытка подключения мешает новой — убираем.
      for (const factor of factors.all) {
        if (factor.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: factor.id });
      }
      const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `${SITE_NAME} ${new Date().toISOString().slice(0, 10)}`,
      });
      if (cancelled) return;
      if (enrollError || !enrolled) {
        setMode('error');
        return;
      }
      setFactorId(enrolled.id);
      setQr(enrolled.totp.qr_code);
      setSecret(enrolled.totp.secret);
      setMode('enroll');
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [next, router]);

  /** Код берём из аргумента: сразу после последней цифры состояние ещё прежнее. */
  async function submit(clean = code) {
    if (!factorId || busy || done) return;
    setError(null);
    if (clean.length !== 6) {
      setError(t.wrongCode);
      revealFirstError();
      return;
    }
    setBusy(true);
    const { error: verifyError } = await createClient().auth.mfa.challengeAndVerify({ factorId, code: clean });
    setBusy(false);
    if (verifyError) {
      setError(t.wrongCode);
      setCode('');
      revealFirstError();
      return;
    }
    setDone(true);
    /*
      Полная навигация, а не router.replace + router.refresh. Связка из
      двух вызовов гонялась: refresh() перерисовывал текущий /mfa и отменял
      переход, а клиентский кэш роутера ещё помнил редирект «/dashboard →
      /mfa», сделанный до ввода кода. Кнопка оставалась с галочкой, и
      ничего не происходило. Новый запрос гарантированно уходит с куками
      aal2, и прокси пускает дальше.
    */
    window.location.replace(next);
  }

  const enrolling = mode === 'enroll';

  return (
    <AuthShell
      heroTitle={t.heroTitle}
      heroText={t.heroText}
      title={enrolling ? t.enrollTitle : t.verifyTitle}
      subtitle={enrolling ? t.enrollSubtitle : t.verifySubtitle}
      footer={
        <Button variant="ghost" onClick={() => void signOut()}>
          {t.signOut}
        </Button>
      }
    >
      {mode === 'loading' && <Skeleton className="h-40" />}
      {mode === 'error' && (
        <>
          <FormMessage tone="error">{t.loadError}</FormMessage>
          <Button size="lg" className="mt-4 w-full" onClick={() => window.location.reload()}>
            {t.retry}
          </Button>
        </>
      )}

      {(mode === 'enroll' || mode === 'verify') && (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {enrolling && qr && (
            <div className="space-y-4 text-[15px] leading-relaxed text-ink-2">
              <p>{t.step1}</p>
              {/* Белая подложка и в тёмной теме: иначе камера не прочитает код. */}
              {/* eslint-disable-next-line @next/next/no-img-element -- QR приходит data-URL от Supabase */}
              <img src={qr} alt="QR" width={200} height={200} className="mx-auto rounded-[24px] bg-white p-3" />
              {secret && (
                <div className="rounded-[20px] bg-surface p-4">
                  <p className="text-sm text-ink-3">{t.manualKey}</p>
                  <code className="mt-1 block break-all font-sans text-[15px] font-bold tracking-[0.06em] text-ink">{secret}</code>
                  <CopyButton value={secret} size="sm" className="mt-3" />
                </div>
              )}
              <p>{t.step2}</p>
            </div>
          )}

          <CodeField
            plain
            numeric
            length={6}
            group={3}
            label={t.code}
            hint={t.codeHint}
            autoComplete="one-time-code"
            value={code}
            onChange={(next) => {
              setCode(next);
              setError(null);
            }}
            onComplete={(next) => void submit(next)}
            error={error}
            done={done}
            readOnly={busy || done}
            autoFocus
          />
          <SubmitButton loading={busy} success={done}>
            {t.submit}
          </SubmitButton>
          <p className="text-sm leading-relaxed text-ink-3">{t.lostPhone}</p>
        </form>
      )}
    </AuthShell>
  );
}

export default function MfaPage() {
  return (
    <Suspense>
      <MfaForm />
    </Suspense>
  );
}
