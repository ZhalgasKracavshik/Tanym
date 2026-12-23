'use client';

/**
 * Общие части «Друзей»: действия с заявкой, строка человека, приглашение.
 * Используются на /friends и на странице ученика /u/[id].
 */

import { useState, type ReactNode } from 'react';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { useStore } from '@/components/StoreProvider';
import { Button, IconButton } from '@/components/ui';
import { confirmAction } from '@/components/ui/Confirm';
import { CopyIconButton } from '@/components/ui/CopyButton';
import { Menu } from '@/components/ui/Menu';
import { QrCode } from '@/components/ui/QrCode';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import { haptic } from '@/lib/haptics';
import type { Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { shareLink } from '@/lib/share';
import { SITE_URL } from '@/lib/site';
import { avatarPhotoUrl } from '@/lib/supabase/avatarPhoto';
import { friendRemove, friendRequest, friendRespond, inviteUrl, type FriendError, type FriendResult, type Relation, type StudentBrief } from '@/lib/supabase/friends';

const TEXT: Dict<{
  add: string;
  addFull: string;
  sent: string;
  cancel: string;
  accept: string;
  decline: string;
  friends: string;
  remove: string;
  removeTitle: string;
  removeText: (name: string) => string;
  saidSent: string;
  saidFriends: (name: string) => string;
  saidDeclined: string;
  saidCancelled: string;
  saidRemoved: string;
  saidGone: string;
  undo: string;
  back: string;
  errors: Record<FriendError, string>;
  invite: string;
  inviteText: string;
  inviteOpen: string;
  qr: string;
  qrLabel: string;
  copyLink: string;
  linkCopied: string;
  send: string;
  message: string;
  how: string;
}> = {
  ru: {
    add: 'Добавить',
    addFull: 'Добавить в друзья',
    sent: 'Отправлено',
    cancel: 'Отменить заявку',
    accept: 'Принять',
    decline: 'Отклонить',
    friends: 'В друзьях',
    remove: 'Убрать из друзей',
    removeTitle: 'Убрать из друзей?',
    removeText: (name) => `${name}: вы перестанете видеть события друг друга. Добавить друг друга снова можно в любой момент.`,
    saidSent: 'Заявка отправлена',
    saidFriends: (name) => `${name} теперь у тебя в друзьях`,
    saidDeclined: 'Заявка отклонена',
    saidCancelled: 'Заявка отменена',
    saidRemoved: 'Больше не в друзьях',
    saidGone: 'Эту заявку уже отозвали',
    undo: 'Отменить',
    back: 'Вернуть',
    errors: {
      rate: 'Слишком много заявок за сутки. Попробуй завтра.',
      missing: 'Профиль скрыт из поиска. Попроси ссылку-приглашение.',
      role: 'Добавлять друзей могут только ученики.',
      failed: 'Не получилось. Проверь связь и попробуй ещё раз.',
    },
    invite: 'Позвать друга',
    inviteText: 'Покажи код или отправь ссылку: так вас найдут, даже если ты скрыт из поиска.',
    inviteOpen: 'Показать код и ссылку',
    qr: 'Друг рядом? Пусть наведёт камеру телефона',
    qrLabel: 'QR-код со ссылкой-приглашением',
    copyLink: 'Скопировать ссылку',
    linkCopied: 'Ссылка скопирована, отправь её другу',
    send: 'Отправить ссылку',
    message: 'Добавь меня в друзья в AltynJol: будем видеть, кто идёт на ту же олимпиаду.',
    how: 'По ссылке откроется твоя страница с кнопкой «Добавить в друзья». Останется принять заявку.',
  },
  kk: {
    add: 'Қосу',
    addFull: 'Досқа қосу',
    sent: 'Жіберілді',
    cancel: 'Өтінімді қайтарып алу',
    accept: 'Қабылдау',
    decline: 'Қабылдамау',
    friends: 'Достарыңда',
    remove: 'Достардан алып тастау',
    removeTitle: 'Достардан алып тастау керек пе?',
    removeText: (name) => `${name}: бір-біріңнің іс-шараларыңды көрмейтін боласыңдар. Кейін қайта қосуға болады.`,
    saidSent: 'Өтінім жіберілді',
    saidFriends: (name) => `${name} енді достарыңда`,
    saidDeclined: 'Өтінім қабылданбады',
    saidCancelled: 'Өтінім қайтарып алынды',
    saidRemoved: 'Достардан алынды',
    saidGone: 'Бұл өтінімді қайтарып алған',
    undo: 'Болдырмау',
    back: 'Қайтару',
    errors: {
      rate: 'Бір тәулікте тым көп өтінім жібердің. Ертең қайталап көр.',
      missing: 'Профиль іздеуден жасырылған. Шақыру сілтемесін сұра.',
      role: 'Дос қосу тек оқушыларға қолжетімді.',
      failed: 'Болмады. Байланысты тексеріп, қайталап көр.',
    },
    invite: 'Дос шақыру',
    inviteText: 'Кодты көрсет немесе сілтемені жібер: іздеуден жасырын болсаң да, сені осылай табады.',
    inviteOpen: 'Код пен сілтемені көрсету',
    qr: 'Досың қасыңда ма? Телефон камерасын бағыттасын',
    qrLabel: 'Шақыру сілтемесі бар QR-код',
    copyLink: 'Сілтемені көшіру',
    linkCopied: 'Сілтеме көшірілді, досыңа жібер',
    send: 'Сілтемені жіберу',
    message: 'Мені AltynJol-да досқа қос: бір олимпиадаға кім баратынын көріп отырамыз.',
    how: 'Сілтеме бойынша «Досқа қосу» батырмасы бар бетің ашылады. Саған өтінімді қабылдау ғана қалады.',
  },
  en: {
    add: 'Add',
    addFull: 'Add friend',
    sent: 'Sent',
    cancel: 'Cancel request',
    accept: 'Accept',
    decline: 'Decline',
    friends: 'Friends',
    remove: 'Remove from friends',
    removeTitle: 'Remove from friends?',
    removeText: (name) => `${name}: you will stop seeing each other’s events. You can add each other again at any time.`,
    saidSent: 'Request sent',
    saidFriends: (name) => `${name} is now your friend`,
    saidDeclined: 'Request declined',
    saidCancelled: 'Request cancelled',
    saidRemoved: 'No longer friends',
    saidGone: 'This request was already withdrawn',
    undo: 'Undo',
    back: 'Restore',
    errors: {
      rate: 'Too many requests in one day. Try again tomorrow.',
      missing: 'This profile is hidden from search. Ask for an invite link.',
      role: 'Only students can add friends.',
      failed: 'That did not work. Check your connection and try again.',
    },
    invite: 'Invite a friend',
    inviteText: 'Show the code or send the link: people can find you this way even if you are hidden from search.',
    inviteOpen: 'Show code and link',
    qr: 'Friend nearby? Let them point their phone camera here',
    qrLabel: 'QR code with your invite link',
    copyLink: 'Copy link',
    linkCopied: 'Link copied, send it to your friend',
    send: 'Send the link',
    message: 'Add me as a friend on AltynJol so we can see who is going to the same olympiad.',
    how: 'The link opens your page with an “Add friend” button. All you do is accept the request.',
  },
};

export function useFriendText() {
  return TEXT[useStore().state.language];
}

/* ------------------------------------------------------------------ */
/*  Действия                                                           */
/* ------------------------------------------------------------------ */

/**
 * Показанное отношение и действия с ним.
 *
 * Ответ базы виден сразу на кнопке, а список за ней перечитывается в фоне:
 * как только придёт новое значение, местное забывается.
 */
function useFriendship({ id, name, relation, code, onChange }: { id: string; name: string; relation: Relation; code?: string | null; onChange?: (next: Relation) => void }) {
  const t = useFriendText();
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<Relation | null>(null);
  const [seen, setSeen] = useState(relation);
  if (seen !== relation) {
    setSeen(relation);
    setLocal(null);
  }

  async function run(action: () => Promise<FriendResult>, said: (next: Relation) => void) {
    haptic();
    setBusy(true);
    const result = await action();
    setBusy(false);
    if ('error' in result) {
      toast.error(t.errors[result.error]);
      return;
    }
    setLocal(result.relation);
    onChange?.(result.relation);
    said(result.relation);
  }

  const add = () =>
    run(
      () => friendRequest(id, code),
      (next) => {
        // Встречная заявка уже была: база сразу сделала вас друзьями.
        if (next === 'friends') toast(t.saidFriends(name), { icon: 'userCheck' });
        else toast(t.saidSent, { icon: 'userPlus', action: { label: t.undo, onClick: () => void cancel(false) } });
      },
    );
  const cancel = (offerBack = true) =>
    run(
      () => friendRemove(id),
      () => toast(t.saidCancelled, { icon: 'undo', ...(offerBack ? { action: { label: t.back, onClick: () => void add() } } : {}) }),
    );
  const accept = () =>
    run(
      () => friendRespond(id, true),
      (next) => (next === 'friends' ? toast(t.saidFriends(name), { icon: 'userCheck' }) : toast.info(t.saidGone)),
    );
  const decline = () =>
    run(
      () => friendRespond(id, false),
      () => toast(t.saidDeclined, { icon: 'close' }),
    );
  const remove = async () => {
    if (!(await confirmAction({ title: t.removeTitle, text: t.removeText(name), confirm: t.remove, icon: 'userX' }))) return;
    await run(
      () => friendRemove(id),
      () => toast(t.saidRemoved, { icon: 'userX' }),
    );
  };

  return { t, busy, relation: local ?? relation, add, cancel, accept, decline, remove };
}

interface ActionProps {
  person: Pick<StudentBrief, 'id' | 'name'>;
  relation: Relation;
  /** Код из ссылки-приглашения — открывает заявку тому, кто скрыт из поиска. */
  code?: string | null;
  onChange?: (next: Relation) => void;
}

/**
 * Действие в строке списка. Имя важнее подписи: на телефоне и в узкой
 * колонке (compact) от кнопки остаётся значок, слова есть в подсказке.
 */
export function FriendButton({ person, relation: from, code, onChange, compact = false }: ActionProps & { compact?: boolean }) {
  const { t, busy, relation, add, cancel, accept, decline } = useFriendship({ ...person, relation: from, code, onChange });
  const slim = compact ? '!w-11 !px-0' : 'max-sm:!w-11 max-sm:!px-0';
  const word = compact ? 'sr-only' : 'max-sm:sr-only';

  if (relation === 'friends') {
    return (
      <span className={`aj-pop inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-ok-soft px-3.5 text-[15px] font-bold text-ok ${slim}`}>
        <Icon name="userCheck" size={19} />
        <span className={word}>{t.friends}</span>
      </span>
    );
  }
  if (relation === 'incoming') {
    return (
      <span className="flex shrink-0 items-center gap-1">
        <IconButton icon="close" label={t.decline} tone="danger" disabled={busy} onClick={() => void decline()} />
        <Button loading={busy} onClick={() => void accept()}>
          {t.accept}
        </Button>
      </span>
    );
  }
  const sent = relation === 'outgoing';
  return (
    <Button
      variant={sent ? 'secondary' : 'soft'}
      loading={busy}
      className={`shrink-0 ${slim} ${sent ? '!text-ink-2' : ''}`}
      aria-label={sent ? `${person.name}: ${t.sent}. ${t.cancel}` : `${t.addFull}: ${person.name}`}
      data-tip={sent ? t.cancel : compact ? t.addFull : undefined}
      data-tip-align="end"
      onClick={() => void (sent ? cancel() : add())}
    >
      <Icon key={relation} name={sent ? 'check' : 'userPlus'} size={19} className="aj-pop" />
      <span className={word}>{sent ? t.sent : t.add}</span>
    </Button>
  );
}

/** Входящая заявка: кто это и две большие кнопки, решить можно не открывая. */
export function RequestCard({ person, details }: { person: StudentBrief; details?: ReactNode }) {
  const { t, busy, relation, accept, decline } = useFriendship({ id: person.id, name: person.name, relation: person.relation });
  return (
    <article className="flex h-full flex-col justify-between gap-4 rounded-[var(--radius-card)] bg-surface p-4">
      <PersonRow person={person} details={details} size={56} />
      {relation === 'incoming' ? (
        <div className="grid grid-cols-2 gap-2">
          <Button loading={busy} onClick={() => void accept()}>
            {t.accept}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void decline()}>
            {t.decline}
          </Button>
        </div>
      ) : (
        <p className="aj-pop flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-surface-2 text-[15px] font-bold text-ink-2">
          <Icon name={relation === 'friends' ? 'userCheck' : 'check'} size={18} />
          {relation === 'friends' ? t.friends : t.saidDeclined}
        </p>
      )}
    </article>
  );
}

/** Действие на визитке ученика: поверх картинки города, на всю ширину телефона. */
export function FriendHeroAction({ person, relation: from, code, onChange }: ActionProps) {
  const { t, busy, relation, add, cancel, accept, decline, remove } = useFriendship({ ...person, relation: from, code, onChange });
  const solid = '!bg-white !text-[#0b2733] hover:!bg-white/90 max-sm:flex-1 [&_.aj-btn-state]:!text-[#0b2733]';
  const glass = '!bg-white/18 !text-white backdrop-blur-md hover:!bg-white/28 [&_.aj-btn-state]:!text-white';

  if (relation === 'friends') {
    return (
      <Menu align="start" actions={[{ icon: 'userX', label: t.remove, danger: true, onSelect: () => void remove() }]}>
        <Button size="lg" loading={busy} className={`${glass} group`}>
          <Icon name="userCheck" size={20} />
          {t.friends}
          <Icon name="chevron-down" size={18} className="!transition-transform !duration-300 group-data-[state=open]:rotate-180" />
        </Button>
      </Menu>
    );
  }
  if (relation === 'incoming') {
    return (
      <>
        <Button size="lg" loading={busy} className={solid} onClick={() => void accept()}>
          <Icon name="userCheck" size={20} />
          {t.accept}
        </Button>
        <Button size="lg" disabled={busy} className={glass} onClick={() => void decline()}>
          {t.decline}
        </Button>
      </>
    );
  }
  if (relation === 'outgoing') {
    return (
      <Button size="lg" loading={busy} className={glass} onClick={() => void cancel()}>
        <Icon name="undo" size={20} />
        {t.cancel}
      </Button>
    );
  }
  return (
    <Button size="lg" loading={busy} className={solid} onClick={() => void add()}>
      <Icon name="userPlus" size={20} />
      {t.addFull}
    </Button>
  );
}

/* ------------------------------------------------------------------ */
/*  Люди                                                               */
/* ------------------------------------------------------------------ */

/** Лицо, имя и строка о человеке; нажимается вся левая часть. */
export function PersonRow({
  person,
  details,
  children,
  size = 48,
  className = '',
}: {
  person: Pick<StudentBrief, 'id' | 'name' | 'avatar_color' | 'avatar_photo_path'>;
  details?: ReactNode;
  children?: ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <Link
        href={`/u/${person.id}`}
        data-press
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-[18px] outline-none [--press:.985] focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Avatar name={person.name} colorId={person.avatar_color} photoUrl={avatarPhotoUrl(person.avatar_photo_path)} size={size} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold leading-snug text-ink group-hover:text-brand-ink">{person.name}</span>
          {details && <span className="mt-0.5 block truncate text-[13.5px] text-ink-3">{details}</span>}
        </span>
      </Link>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Приглашение                                                        */
/* ------------------------------------------------------------------ */

/** Код и ссылка: друг рядом наводит камеру, друг далеко получает ссылку. */
export function InviteSheet({ code, name, open, onClose }: { code: string; name: string; open: boolean; onClose: () => void }) {
  const t = useFriendText();
  // Адрес сайта из настроек, а не из строки браузера: на предпросмотре
  // ссылка иначе вела бы на временный адрес.
  const url = inviteUrl(SITE_URL, code);
  return (
    <Sheet open={open} onClose={onClose} title={t.invite} width={420}>
      <div className="flex flex-col items-center pb-1">
        <QrCode value={url} label={t.qrLabel} className="w-[min(268px,72vw)] shadow-[var(--shadow-1)]" />
        <p className="mt-4 max-w-[26ch] text-balance text-center text-[15px] font-semibold leading-snug text-ink">{t.qr}</p>

        <div className="mt-6 flex w-full items-center gap-1 rounded-[18px] bg-surface-2 p-1 pl-4">
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink-2">{url.replace(/^https?:\/\//, '')}</span>
          <CopyIconButton value={url} label={t.copyLink} />
        </div>
        <Button size="lg" className="mt-3 w-full" onClick={() => void shareLink({ url, title: `${name}, AltynJol`, text: t.message, copied: t.linkCopied })}>
          <Icon name="share" size={20} />
          {t.send}
        </Button>
        <p className="mt-4 text-pretty text-center text-sm leading-snug text-ink-3">{t.how}</p>
      </div>
    </Sheet>
  );
}

export function InviteCard({ onOpen }: { onOpen: () => void }) {
  const t = useFriendText();
  return (
    <section className="rounded-[var(--radius-card)] bg-surface p-5">
      <div className="flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[18px] bg-brand-soft text-brand-ink">
          <Icon name="qr" size={24} />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold leading-tight tracking-[-0.01em] text-ink">{t.invite}</h2>
          <p className="mt-1.5 text-pretty text-[15px] leading-snug text-ink-2">{t.inviteText}</p>
        </div>
      </div>
      <Button variant="secondary" className="mt-4 w-full" onClick={onOpen}>
        {t.inviteOpen}
      </Button>
    </section>
  );
}
