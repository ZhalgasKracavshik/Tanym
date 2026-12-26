'use client';

/**
 * «Родителям» в профиле ученика: одноразовый код и связанные родители.
 *
 * Код живёт сутки и работает один раз; новый код гасит прежний. Его можно
 * продиктовать или отправить ссылкой: она открывает регистрацию родителя, где
 * код уже вписан. Что родитель видит, а чего нет, сказано прямо здесь, чтобы
 * ученик понимал, чем делится.
 *
 * Полный вид — в настройках «Семья», короткий (compact) — в профиле.
 */

import { useEffect, useRef, useState } from 'react';
import { dateFormat } from '@/lib/dateFormat';
import { haptic } from '@/lib/haptics';
import type { Dict } from '@/lib/i18n';
import { smooth } from '@/lib/scroll';
import { shareLink } from '@/lib/share';
import { SITE_URL } from '@/lib/site';
import { formatParentCode, useFamily, useParentInvite, type FamilyMember } from '@/lib/supabase/family';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { LoadFailed } from './LoadFailed';
import { ProfileCard } from './profile/ProfileParts';
import { useStore } from './StoreProvider';
import { Button, IconButton, Skeleton } from './ui';
import { confirmAction } from './ui/Confirm';
import { CopyIconButton } from './ui/CopyButton';
import { toast } from './ui/Toast';

const TEXT: Dict<{
  title: string;
  onlyYou: string;
  intro: string;
  create: string;
  another: string;
  code: string;
  copy: string;
  until: (time: string) => string;
  send: string;
  message: (code: string) => string;
  copied: string;
  renew: string;
  failed: string;
  linked: string;
  sees: string;
  unlink: string;
  unlinkTitle: string;
  unlinkText: (name: string) => string;
  unlinked: string;
  none: string;
  visible: string;
  yes: string;
  no: string;
}> = {
  ru: {
    title: 'Родителям',
    onlyYou: 'видно только тебе',
    intro: 'По коду родитель увидит твои сохранённые события и сроки. Менять он ничего не сможет.',
    create: 'Создать код',
    another: 'Добавить ещё одного',
    code: 'Код для родителя',
    copy: 'Скопировать код',
    until: (time) => `Работает один раз, до ${time}. Новый код отменит этот.`,
    send: 'Отправить родителю',
    message: (code) => `Мой код в AltynJol: ${code}. По ссылке он уже вписан, останется создать аккаунт родителя. Код действует сутки.`,
    copied: 'Ссылка с кодом скопирована, отправь её родителю',
    renew: 'Новый код',
    failed: 'Код не создался. Проверь связь и попробуй ещё раз.',
    linked: 'Уже видят',
    sees: 'видит твои события и сроки',
    unlink: 'Отвязать',
    unlinkTitle: 'Отвязать родителя?',
    unlinkText: (name) => `${name}: доступ к твоим событиям и срокам закроется. Вернуть его можно новым кодом.`,
    unlinked: 'Доступ закрыт',
    none: 'Пока никто не привязан.',
    visible: 'Что видит родитель',
    yes: 'Сохранённые события, статусы заявок и сроки',
    no: 'Ответы в архиве, контакты и переписку не видит',
  },
  kk: {
    title: 'Ата-аналарға',
    onlyYou: 'тек саған көрінеді',
    intro: 'Код арқылы ата-анаң сақтаған іс-шараларың мен мерзімдерді көреді. Ештеңе өзгерте алмайды.',
    create: 'Код жасау',
    another: 'Тағы біреуін қосу',
    code: 'Ата-анаға арналған код',
    copy: 'Кодты көшіру',
    until: (time) => `Бір рет қолданылады, мерзімі: ${time}. Жаңа код мұны жарамсыз етеді.`,
    send: 'Ата-анаға жіберу',
    message: (code) => `AltynJol-дағы кодым: ${code}. Сілтемеде ол жазулы тұр, ата-ана аккаунтын ашу ғана қалады. Код бір тәулік жарамды.`,
    copied: 'Коды бар сілтеме көшірілді, ата-анаңа жібер',
    renew: 'Жаңа код',
    failed: 'Код жасалмады. Байланысты тексеріп, қайталап көр.',
    linked: 'Көріп отыр',
    sees: 'іс-шараларың мен мерзімдерді көреді',
    unlink: 'Ажырату',
    unlinkTitle: 'Ата-ананы ажырату керек пе?',
    unlinkText: (name) => `${name}: іс-шараларың мен мерзімдерге қолжетімділік жабылады. Оны жаңа кодпен қайтаруға болады.`,
    unlinked: 'Қолжетімділік жабылды',
    none: 'Әзірге ешкім байланыспаған.',
    visible: 'Ата-ана не көреді',
    yes: 'Сақталған іс-шаралар, өтінім мәртебесі мен мерзімдер',
    no: 'Мұрағаттағы жауаптарды, байланыстар мен хаттарды көрмейді',
  },
  en: {
    title: 'For parents',
    onlyYou: 'only you see this',
    intro: 'With a code, your parent sees your saved events and deadlines. They cannot change anything.',
    create: 'Create a code',
    another: 'Add another one',
    code: 'Code for a parent',
    copy: 'Copy the code',
    until: (time) => `Works once, until ${time}. A new code cancels this one.`,
    send: 'Send to a parent',
    message: (code) => `My AltynJol code: ${code}. The link has it filled in, you only need to create a parent account. The code is valid for 24 hours.`,
    copied: 'Link with the code copied, send it to your parent',
    renew: 'New code',
    failed: 'The code was not created. Check your connection and try again.',
    linked: 'Can already see',
    sees: 'sees your events and deadlines',
    unlink: 'Unlink',
    unlinkTitle: 'Unlink this parent?',
    unlinkText: (name) => `${name}: access to your events and deadlines will be closed. A new code brings it back.`,
    unlinked: 'Access closed',
    none: 'No one is linked yet.',
    visible: 'What a parent sees',
    yes: 'Saved events, application statuses and deadlines',
    no: 'Does not see archive answers, contacts or messages',
  },
};

/** Адрес с кодом после «#»: такая часть адреса не уходит на сервер и в журналы. */
export function parentInviteUrl(code: string): string {
  return `${SITE_URL}/register?role=parent#code=${code}`;
}

export function ParentLinkCard({ compact = false }: { compact?: boolean }) {
  const lang = useStore().state.language;
  const t = TEXT[lang];
  const { members, failed, reload, unlink } = useFamily();
  const { invite, create: createInvite } = useParentInvite(members);
  const [busy, setBusy] = useState(false);
  /** Код создан сейчас, а не вспомнен: только тогда к нему стоит прокрутить. */
  const [fresh, setFresh] = useState(false);
  const codeRef = useRef<HTMLDivElement>(null);

  // Код появляется внизу карточки: показываем его целиком, а не под панелью вкладок.
  useEffect(() => {
    if (fresh) codeRef.current?.scrollIntoView({ block: 'nearest', behavior: smooth() });
  }, [fresh]);

  async function create() {
    haptic();
    setBusy(true);
    const created = await createInvite();
    setBusy(false);
    if (created) setFresh(true);
    else toast.error(t.failed);
  }

  async function remove(parent: FamilyMember) {
    if (!(await confirmAction({ title: t.unlinkTitle, text: t.unlinkText(parent.name), confirm: t.unlink, icon: 'userX' }))) return;
    if (await unlink(parent.id)) toast(t.unlinked, { icon: 'userX' });
    else toast.error(t.failed);
  }

  const until =
    invite &&
    dateFormat(lang, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' }).format(new Date(invite.expiresAt));

  return (
    <ProfileCard
      title={t.title}
      aside={
        <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-3">
          <Icon name="lock" size={14} />
          {t.onlyYou}
        </span>
      }
    >
      <p className="mt-1.5 text-pretty text-[15px] leading-snug text-ink-2">{t.intro}</p>

      {members === null ? (
        failed ? (
          <div className="mt-4">
            <LoadFailed onRetry={reload} />
          </div>
        ) : (
          <Skeleton className="mt-4 h-12 rounded-[18px]" />
        )
      ) : (
        members.length > 0 && (
          <ul aria-label={t.linked} className="mt-4 space-y-2">
            {members.map((parent) => (
              <li key={parent.id} className="flex items-center gap-3">
                <Avatar name={parent.name} colorId={parent.avatarColor} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold leading-snug text-ink">{parent.name}</span>
                  <span className="block truncate text-[13.5px] text-ink-3">{t.sees}</span>
                </span>
                <IconButton icon="close" tone="danger" label={`${t.unlink}: ${parent.name}`} tip={false} onClick={() => void remove(parent)} />
              </li>
            ))}
          </ul>
        )
      )}

      {invite ? (
        <div ref={codeRef} className="aj-rise mt-4 rounded-[20px] bg-surface-2 p-3">
          <div className="flex items-center justify-between gap-2 pl-1.5">
            <p className="text-sm font-semibold text-ink-2">{t.code}</p>
            <CopyIconButton value={invite.code} label={t.copy} className="-my-1" />
          </div>
          <p aria-label={formatParentCode(invite.code)} className="mt-1 grid grid-cols-8 gap-1">
            {[...invite.code].map((letter, index) => (
              <span
                key={`${invite.code}-${index}`}
                aria-hidden
                style={{ '--i': index } as React.CSSProperties}
                className={`aj-rise grid h-12 place-items-center rounded-[12px] bg-surface text-[21px] font-extrabold text-ink ${index === 4 ? 'ml-1' : index === 3 ? 'mr-1' : ''}`}
              >
                {letter}
              </span>
            ))}
          </p>
          <p className="mt-2.5 px-1.5 text-[13.5px] leading-snug text-ink-3">{t.until(until ?? '')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              className="flex-1 basis-44"
              onClick={() =>
                void shareLink({ url: parentInviteUrl(invite.code), title: 'AltynJol', text: t.message(formatParentCode(invite.code)), copied: t.copied })
              }
            >
              <Icon name="share" size={18} />
              {t.send}
            </Button>
            <Button variant="ghost" className="flex-1 basis-32" loading={busy} onClick={() => void create()}>
              {t.renew}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant={members?.length ? 'secondary' : 'soft'} loading={busy} className="mt-4 w-full" onClick={() => void create()}>
          <Icon name={members?.length ? 'plus' : 'key'} size={18} />
          {members?.length ? t.another : t.create}
        </Button>
      )}

      {!compact && (
        <>
          <h3 className="mt-6 text-[15px] font-bold text-ink">{t.visible}</h3>
          <ul className="mt-2 space-y-2 text-[15px] leading-snug text-ink-2">
            <li className="flex gap-2.5">
              <Icon name="check" size={18} strokeWidth={2.4} className="mt-px shrink-0 text-ok" />
              {t.yes}
            </li>
            <li className="flex gap-2.5">
              <Icon name="eyeOff" size={18} className="mt-px shrink-0 text-ink-3" />
              {t.no}
            </li>
          </ul>
        </>
      )}
    </ProfileCard>
  );
}
