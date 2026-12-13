'use client';

/**
 * Плакат A4 с QR-кодом ссылки для учеников: /school/poster.
 *
 * Учитель открывает и нажимает «Печать» — на листе остаётся только плакат
 * (печатные стили ниже прячут меню приложения). QR рисуется в браузере из
 * той же ссылки /s/<код>, что и в настройках; перевыпустили ссылку —
 * старый плакат перестаёт работать, нужно распечатать новый.
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import QRCode from 'qrcode';
import { useMySchool } from '@/lib/supabase/schools';
import { formatSchoolCode, schoolInviteUrl } from '@/lib/schools';
import { Button, ButtonLink, EmptyState, Skeleton } from '@/components/ui';
import { Icon } from '@/components/Icon';

const noSubscribe = () => () => {};

// Печатаем только плакат: всё остальное на странице скрыто, сам лист — A4 без полей браузера.
const PRINT_CSS = `
@page { size: A4 portrait; margin: 0; }
@media print {
  body * { visibility: hidden !important; }
  #school-poster, #school-poster * { visibility: visible !important; }
  #school-poster { position: fixed; inset: 0; margin: 0 !important; border: 0 !important; box-shadow: none !important; border-radius: 0 !important; }
}
`;

export default function SchoolPosterPage() {
  const { school } = useMySchool();
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => '');
  const code = school?.studentCode ?? null;
  const url = code && origin ? schoolInviteUrl(origin, code) : null;
  const [qr, setQr] = useState<{ url: string; image: string } | null>(null);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 900, color: { dark: '#14122b', light: '#ffffff' } })
      .then((image) => {
        if (!cancelled) setQr({ url, image });
      })
      .catch(() => {
        // Не нарисовался QR — на плакате остаются ссылка и код.
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (school === undefined) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <Skeleton className="h-[600px] w-full" />
      </div>
    );
  }

  if (!school || !code || !url) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <EmptyState
          icon="qr"
          title="Плакат доступен учителям школы"
          description="Создайте школу или дождитесь подтверждения владельца — тогда здесь появится плакат со ссылкой для учеников."
          action={<ButtonLink href="/settings/school">Раздел «Школа»</ButtonLink>}
        />
      </div>
    );
  }

  const image = qr?.url === url ? qr.image : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <style>{PRINT_CSS}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink-900">Плакат для школы</h1>
          <p className="text-sm text-ink-3">Повесьте в коридоре или у расписания. Подойдёт и чёрно-белая печать.</p>
        </div>
        <Button type="button" onClick={() => window.print()}>
          <Icon name="download" size={16} />
          Печать или PDF
        </Button>
      </div>

      <div
        id="school-poster"
        className="mx-auto flex aspect-[210/297] w-full max-w-[640px] flex-col items-center justify-between overflow-hidden rounded-[var(--radius-card)] border border-line bg-white px-[7%] py-[8%] text-center text-[#14122b] shadow-[var(--shadow-1)]"
      >
        <div>
          <p className="text-[clamp(12px,2.2vw,16px)] font-semibold uppercase tracking-[0.12em] text-[#5b5875]">{school.name}</p>
          <h2 className="mt-3 text-[clamp(26px,5.6vw,44px)] font-bold leading-[1.08] tracking-[-0.02em]">
            Олимпиады и конкурсы
            <br />
            со сроками на виду
          </h2>
          <p className="mt-3 text-[clamp(14px,2.6vw,20px)] leading-snug text-[#3b3856]">
            Олимпиадалар мен байқаулар — мерзімдерімен бір жерде
          </p>
        </div>

        <div className="flex flex-col items-center">
          <div className="aspect-square w-[min(62%,340px)] rounded-2xl border-2 border-[#14122b] bg-white p-3">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element -- data:-URL из браузера, оптимизировать нечего
              <img src={image} alt={`QR-код: ${url}`} className="h-full w-full" />
            ) : (
              <div className="h-full w-full animate-soft-pulse rounded-lg bg-[#eceaf5]" />
            )}
          </div>
          <p className="mt-4 text-[clamp(14px,2.6vw,20px)] font-semibold">Наведите камеру телефона</p>
          <p className="text-[clamp(12px,2.2vw,16px)] text-[#5b5875]">Телефон камерасын бағыттаңыз</p>
        </div>

        <div>
          <p className="text-[clamp(11px,2vw,14px)] text-[#5b5875]">или откройте ссылку · немесе сілтемені ашыңыз</p>
          <p className="mt-1 break-all font-mono text-[clamp(13px,2.4vw,18px)] font-semibold">{url.replace(/^https?:\/\//, '')}</p>
          <p className="mt-2 text-[clamp(11px,2vw,14px)] text-[#5b5875]">
            Код школы: <span className="font-mono font-semibold tracking-[0.12em] text-[#14122b]">{formatSchoolCode(code)}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
