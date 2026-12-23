import { Icon, type IconName } from '@/components/Icon';

/** Круглая кнопка со значком поверх города: название в подсказке. */
export function Tool({
  icon,
  label,
  onClick,
  pressed,
  side,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  /** Куда выезжает подсказка, если снизу для неё нет места. */
  side?: 'top' | 'left';
}) {
  return (
    <button type="button" aria-label={label} aria-pressed={pressed} data-tip={label} data-tip-side={side} onClick={onClick}>
      {/* Новый значок появляется, а не подменяется: видно, что режим сменился. */}
      <Icon key={icon} name={icon} size={20} className="aj-pop" />
    </button>
  );
}
