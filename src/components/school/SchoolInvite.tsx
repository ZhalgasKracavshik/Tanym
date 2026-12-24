'use client';

/**
 * Приглашение в школу: QR-код, ссылка, код для диктовки.
 *
 * Один блок на обе ссылки: переключатель «Ученикам / Учителям» меняет всё
 * сразу. Главная кнопка ведёт в WhatsApp, потому что чаты классов живут
 * там. На уроке код показывают на весь экран: с последней парты его видно
 * через проектор.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { Button, ButtonLink, IconButton } from '@/components/ui';
import { confirmAction } from '@/components/ui/Confirm';
import { CopyIcon, useCopy } from '@/components/ui/CopyButton';
import { Menu } from '@/components/ui/Menu';
import { QrCode } from '@/components/ui/QrCode';
import { Segmented } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { toast } from '@/components/ui/Toast';
import { useLang, type Dict } from '@/lib/i18n';
import Link from '@/lib/navigation';
import { describeSchoolError, formatSchoolCode, schoolInviteUrl } from '@/lib/schools';
import { SITE_URL } from '@/lib/site';
import { rotateSchoolInvite, type MySchool } from '@/lib/supabase/schools';

type Kind = 'student' | 'teacher';

const TEXT: Dict<{
  title: string;
  who: string;
  tabs: Record<Kind, string>;
  hint: Record<Kind, string>;
  message: Record<Kind, (url: string) => string>;
  whatsapp: string;
  telegram: string;
  copy: string;
  copied: string;
  poster: string;
  code: string;
  codeCopy: string;
  qr: Record<Kind, string>;
  stage: string;
  stageHint: string;
  close: string;
  more: string;
  rotate: string;
  rotateTitle: Record<Kind, string>;
  rotateText: Record<Kind, string>;
  rotated: string;
}> = {
  ru: {
    title: 'Пригласить',
    who: 'Кого пригласить',
    tabs: { student: 'Учеников', teacher: 'Учителей' },
    hint: {
      student: 'Отправьте в чаты классов. Ученик откроет ссылку, войдёт и сам выберет класс.',
      teacher: 'Только для коллег. Каждого, кто откроет ссылку, вы подтвердите в разделе «Школа».',
    },
    message: {
      student: (url) => `Подключайтесь к нашей школе на AltynJol: олимпиады, конкурсы и сроки в одном месте. Откройте ссылку и выберите свой класс: ${url}`,
      teacher: (url) => `Ссылка для учителей нашей школы на AltynJol: ${url}`,
    },
    whatsapp: 'Отправить в WhatsApp',
    telegram: 'Telegram',
    copy: 'Ссылка',
    copied: 'Готово',
    poster: 'Плакат',
    code: 'Код для ввода вручную',
    codeCopy: 'Скопировать код',
    qr: { student: 'QR-код со ссылкой для учеников', teacher: 'QR-код со ссылкой для учителей' },
    stage: 'На весь экран',
    stageHint: 'Наведите камеру телефона',
    close: 'Закрыть',
    more: 'Другие действия со ссылкой',
    rotate: 'Сменить ссылку',
    rotateTitle: { student: 'Сменить ссылку для учеников?', teacher: 'Сменить ссылку для учителей?' },
    rotateText: {
      student: 'Старая ссылка, код и напечатанные плакаты перестанут работать. Те, кто уже в школе, останутся.',
      teacher: 'Старая ссылка перестанет работать. Учителя, которые уже в школе, останутся.',
    },
    rotated: 'Новая ссылка готова',
  },
  kk: {
    title: 'Шақыру',
    who: 'Кімді шақырасыз',
    tabs: { student: 'Оқушыларды', teacher: 'Мұғалімдерді' },
    hint: {
      student: 'Сынып чаттарына жіберіңіз. Оқушы сілтемені ашып, кіреді де, сыныбын өзі таңдайды.',
      teacher: 'Тек әріптестерге. Сілтемені ашқан әр адамды «Мектеп» бөлімінде растайсыз.',
    },
    message: {
      student: (url) => `AltynJol-да мектебімізге қосылыңыздар: олимпиадалар, байқаулар мен мерзімдер бір жерде. Сілтемені ашып, сыныбыңызды таңдаңыз: ${url}`,
      teacher: (url) => `AltynJol-дағы мектебіміздің мұғалімдерге арналған сілтемесі: ${url}`,
    },
    whatsapp: 'WhatsApp арқылы жіберу',
    telegram: 'Telegram',
    copy: 'Сілтеме',
    copied: 'Көшірілді',
    poster: 'Плакат',
    code: 'Қолмен енгізетін код',
    codeCopy: 'Кодты көшіру',
    qr: { student: 'Оқушыларға арналған сілтемесі бар QR-код', teacher: 'Мұғалімдерге арналған сілтемесі бар QR-код' },
    stage: 'Толық экранға',
    stageHint: 'Телефон камерасын бағыттаңыз',
    close: 'Жабу',
    more: 'Сілтемемен басқа әрекеттер',
    rotate: 'Сілтемені ауыстыру',
    rotateTitle: { student: 'Оқушыларға арналған сілтемені ауыстыру керек пе?', teacher: 'Мұғалімдерге арналған сілтемені ауыстыру керек пе?' },
    rotateText: {
      student: 'Ескі сілтеме, код және басылған плакаттар жұмыс істемейді. Мектепке қосылғандар қала береді.',
      teacher: 'Ескі сілтеме жұмыс істемейді. Мектептегі мұғалімдер қала береді.',
    },
    rotated: 'Жаңа сілтеме дайын',
  },
  en: {
    title: 'Invite',
    who: 'Who to invite',
    tabs: { student: 'Students', teacher: 'Teachers' },
    hint: {
      student: 'Send it to class chats. A student opens the link, logs in and picks their class.',
      teacher: 'For colleagues only. You confirm everyone who opens this link in the School section.',
    },
    message: {
      student: (url) => `Join our school on AltynJol: olympiads, contests and deadlines in one place. Open the link and pick your class: ${url}`,
      teacher: (url) => `The link for teachers of our school on AltynJol: ${url}`,
    },
    whatsapp: 'Send on WhatsApp',
    telegram: 'Telegram',
    copy: 'Link',
    copied: 'Copied',
    poster: 'Poster',
    code: 'Code to type in',
    codeCopy: 'Copy the code',
    qr: { student: 'QR code with the student link', teacher: 'QR code with the teacher link' },
    stage: 'Full screen',
    stageHint: 'Point your phone camera here',
    close: 'Close',
    more: 'More link actions',
    rotate: 'Replace the link',
    rotateTitle: { student: 'Replace the student link?', teacher: 'Replace the teacher link?' },
    rotateText: {
      student: 'The old link, code and printed posters will stop working. Everyone already in the school stays.',
      teacher: 'The old link will stop working. Teachers already in the school stay.',
    },
    rotated: 'The new link is ready',
  },
};

/** Плитка под главной кнопкой: значок и короткая подпись. */
const TILE =
  'flex min-h-[68px] flex-1 flex-col items-center justify-center gap-1.5 rounded-[18px] bg-surface-2 px-1 text-[13px] font-bold text-ink-2 outline-none [--press:.95] hover:bg-line hover:text-ink focus-visible:ring-2 focus-visible:ring-brand';

function Tile({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <>
      <Icon name={icon} size={20} />
      {children}
    </>
  );
}

function InviteBody({ school, onChange, header }: { school: MySchool; onChange: () => void; header: boolean }) {
  const lang = useLang();
  const t = TEXT[lang];
  const [kind, setKind] = useState<Kind>('student');
  const [stage, setStage] = useState(false);
  const link = useCopy();
  const typed = useCopy();

  const both = Boolean(school.teacherCode);
  const shown: Kind = both ? kind : 'student';
  const code = (shown === 'teacher' ? school.teacherCode : school.studentCode) ?? '';
  // Адрес сайта из настроек, а не из строки браузера: с предпросмотра
  // ученики иначе получили бы временный адрес.
  const url = schoolInviteUrl(SITE_URL, code);
  const message = t.message[shown];

  async function rotate() {
    const sure = await confirmAction({ title: t.rotateTitle[shown], text: t.rotateText[shown], confirm: t.rotate, icon: 'refresh', tone: 'danger' });
    if (!sure) return;
    const result = await rotateSchoolInvite(shown);
    if (!result.ok) {
      toast.error(describeSchoolError(result.error, lang));
      return;
    }
    toast(t.rotated, { icon: 'link' });
    onChange();
  }

  const menu = school.role === 'owner' && (
    <Menu actions={[{ icon: 'refresh', label: t.rotate, onSelect: () => void rotate(), danger: true }]}>
      <IconButton icon="dots" label={t.more} tip={false} className={header ? '-mr-2 -mt-1.5' : ''} />
    </Menu>
  );

  return (
    <>
      {header && (
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-[21px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{t.title}</h2>
          {menu}
        </div>
      )}
      <div className="flex items-center gap-2">
        {both && (
          <Segmented fill label={t.who} value={kind} onChange={setKind} options={(['student', 'teacher'] as const).map((value) => ({ value, label: t.tabs[value] }))} className="min-w-0 flex-1" />
        )}
        {!header && menu}
      </div>

      <div className={`flex flex-col items-center ${both ? 'mt-4' : ''}`}>
        <button
          type="button"
          onClick={() => setStage(true)}
          aria-label={t.stage}
          className="group relative w-[min(224px,62vw)] rounded-[28px] outline-none [--press:.97] focus-visible:ring-2 focus-visible:ring-brand"
        >
          <QrCode value={url} label={t.qr[shown]} className="w-full" />
          <span className="absolute -bottom-3 left-1/2 inline-flex min-h-8 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0b2733] px-3 text-[13px] font-bold text-white transition-transform duration-200 group-hover:-translate-y-0.5">
            <Icon name="fit" size={15} />
            {t.stage}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void typed.copy(code)}
          aria-label={`${t.codeCopy}: ${formatSchoolCode(code)}`}
          className="mt-6 rounded-[18px] px-4 py-1.5 text-center outline-none [--press:.97] hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span className="flex items-center justify-center gap-2 text-[28px] font-extrabold leading-tight tracking-[0.08em] text-ink">
            {formatSchoolCode(code)}
            <span className={typed.copied ? 'text-ok' : 'text-ink-3'}>
              <CopyIcon copied={typed.copied} size={19} />
            </span>
          </span>
          <span className="block text-[13.5px] text-ink-3">{t.code}</span>
        </button>
      </div>

      <ButtonLink external size="lg" className="mt-4 w-full" href={`https://wa.me/?text=${encodeURIComponent(message(url))}`}>
        <Icon name="whatsapp" size={21} />
        {t.whatsapp}
      </ButtonLink>
      <div className="mt-2 flex gap-2">
        <a
          href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(message('').replace(/:\s*$/, ''))}`}
          target="_blank"
          rel="noopener noreferrer"
          data-press
          className={TILE}
        >
          <Tile icon="telegram">{t.telegram}</Tile>
        </a>
        <button type="button" onClick={() => void link.copy(url)} className={`${TILE} ${link.copied ? '!text-ok' : ''}`}>
          <CopyIcon copied={link.copied} size={20} />
          <span aria-live="polite">{link.copied ? t.copied : t.copy}</span>
        </button>
        {shown === 'student' && (
          <Link href="/school/poster" data-press className={TILE}>
            <Tile icon="file">{t.poster}</Tile>
          </Link>
        )}
      </div>
      <p className="mt-4 text-pretty text-sm leading-snug text-ink-3">{t.hint[shown]}</p>

      {stage && <Stage name={school.name} code={code} url={url} label={t.qr[shown]} hint={t.stageHint} close={t.close} onClose={() => setStage(false)} />}
    </>
  );
}

/** Карточка на странице школы. */
export function SchoolInvite({ school, onChange, className = '' }: { school: MySchool; onChange: () => void; className?: string }) {
  return (
    <section className={`rounded-[28px] bg-surface p-5 sm:p-6 ${className}`}>
      <InviteBody school={school} onChange={onChange} header />
    </section>
  );
}

/** То же в шторке: на телефоне открывается кнопкой с визитки. */
export function SchoolInviteSheet({ school, onChange, open, onClose }: { school: MySchool; onChange: () => void; open: boolean; onClose: () => void }) {
  const t = TEXT[useLang()];
  return (
    <Sheet open={open} onClose={onClose} title={t.title} width={420}>
      <InviteBody school={school} onChange={onChange} header={false} />
    </Sheet>
  );
}

/**
 * QR-код на весь экран: для проектора и для телефона, который показывают
 * ученику. Фон белый в обеих темах, камеры так читают увереннее.
 */
function Stage({ name, code, url, label, hint, close, onClose }: { name: string; code: string; url: string; label: string; hint: string; close: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="aj-fade m-0 h-dvh max-h-none w-screen max-w-none bg-white text-[#0b2733] backdrop:bg-white"
    >
      <div className="flex h-full flex-col items-center justify-center gap-[2.4vh] px-6 py-[4vh] text-center">
        <p className="max-w-[24ch] text-balance text-[clamp(20px,4.4vh,46px)] font-extrabold leading-tight tracking-[-0.02em]">{name}</p>
        <QrCode value={url} label={label} className="w-[min(58vh,84vw)] !p-0" />
        <div>
          <p className="text-[clamp(15px,2.6vh,28px)] font-semibold text-[#4a626b]">{hint}</p>
          <p className="mt-[1vh] whitespace-nowrap text-[min(max(28px,6.4vh),10.4vw,72px)] font-extrabold leading-none tracking-[0.08em]">{formatSchoolCode(code)}</p>
          <p className="mt-[1.6vh] text-[clamp(13px,2.2vh,24px)] font-semibold text-[#4a626b]">{url.replace(/^https?:\/\//, '')}</p>
        </div>
      </div>
      <Button variant="secondary" onClick={onClose} className="!fixed right-4 top-[max(16px,env(safe-area-inset-top))] !bg-[#eaf1f3] !text-[#0b2733] hover:!bg-[#dbe7ea]">
        <Icon name="close" size={18} />
        {close}
      </Button>
    </dialog>
  );
}
