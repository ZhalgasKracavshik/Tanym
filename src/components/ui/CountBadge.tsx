import { RollingNumber } from './RollingNumber';

/** Число в золотом кружке: очередь модерации или заявки в друзья. */
export function CountBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={`aj-pop inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[12px] font-bold leading-none text-[#3a2500] ${className}`}
    >
      {count > 99 ? '99+' : <RollingNumber value={count} />}
    </span>
  );
}
