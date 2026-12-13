/**
 * Блок «Для школ» на лендинге.
 *
 * Отдельный компонент, чтобы редизайн лендинга мог перенести или
 * перекрасить его целиком, не трогая логику: здесь только текст и ссылки.
 */

import Link from '@/lib/navigation';
import { Icon, type IconName } from '@/components/Icon';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'school',
    title: 'Учитель создаёт школу',
    text: 'Одна минута в настройках. Сразу появляется ссылка для учеников и отдельная для коллег.',
  },
  {
    icon: 'send',
    title: 'Ссылка уходит в чаты классов',
    text: 'Ученик открывает её, входит и сам выбирает класс. Списки собирать и загружать не нужно.',
  },
  {
    icon: 'users',
    title: 'Учителя подключаются сами',
    text: 'По своей ссылке. Владелец школы подтверждает их одним нажатием или включает автоподтверждение.',
  },
];

export function ForSchools() {
  return (
    <section id="schools" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-3">Для школ</p>
        <h2 className="mt-1 max-w-2xl text-2xl font-bold tracking-[-0.01em] text-ink-900 sm:text-3xl">
          Подключить всю школу без нагрузки на учителей и завуча
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-2">
          Платформа открыта любому школьнику и без школы. Школа нужна, чтобы учитель мог рекомендовать классу олимпиады и видеть,
          кто подал заявку.
        </p>
        <ol className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-xl bg-surface-2 p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface text-ink-2">
                  <Icon name={step.icon} size={16} />
                </span>
                <span className="font-mono text-xs text-ink-3">0{index + 1}</span>
              </div>
              <h3 className="mt-3 text-[15px] font-semibold text-ink-900">{step.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-3">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Link
            href="/settings/school"
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-brand px-4 text-sm font-semibold text-on-brand"
          >
            Подключить школу
            <Icon name="arrow-right" size={16} />
          </Link>
          <Link href="/settings/school" className="text-sm font-semibold text-brand-ink hover:underline">
            У меня есть код школы
          </Link>
        </div>
      </div>
    </section>
  );
}
