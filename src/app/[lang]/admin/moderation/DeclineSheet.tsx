'use client';

/**
 * Отказ с причиной: готовые варианты, свой текст или и то и другое.
 *
 * Причину видит автор, поэтому без неё отказ не уходит. Закрытое по
 * ошибке окно помнит выбранное, пока открыта та же заявка.
 */

import { useState } from 'react';
import { Button } from '@/components/ui';
import { Chip } from '@/components/ui/Segmented';
import { Sheet } from '@/components/ui/Sheet';
import { FieldShell, TextArea } from '@/components/ui/fields';
import type { Language } from '@/lib/i18n';
import { TEXT } from './text';

/** Причина у события до 500 знаков, у достижения от 3 до 400 (проверяет база). */
const LIMIT = { event: 500, achievement: 400 } as const;
/** Со всеми готовыми вариантами сразу текст ещё помещается. */
const NOTE_MAX = 280;

export function DeclineSheet({
  itemKey,
  kind,
  open,
  busy,
  lang,
  onClose,
  onDecline,
}: {
  itemKey: string;
  kind: keyof typeof LIMIT;
  open: boolean;
  busy: boolean;
  lang: Language;
  onClose: () => void;
  onDecline: (reason: string) => void;
}) {
  const t = TEXT[lang];
  const [forKey, setForKey] = useState(itemKey);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState(false);
  if (open && forKey !== itemKey) {
    setForKey(itemKey);
    setPicked([]);
    setNote('');
    setMissing(false);
  }

  const reason = [...picked, note.trim()].filter(Boolean).join('. ').slice(0, LIMIT[kind]);
  const enough = reason.length >= 3;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t.declineTitle[kind]}
      description={t.declineText[kind]}
      width={520}
      footer={
        <Button
          size="lg"
          variant="danger"
          className="w-full"
          loading={busy}
          onClick={() => {
            if (enough) onDecline(reason);
            else setMissing(true);
          }}
        >
          {t.decline}
        </Button>
      }
    >
      <FieldShell id="decline-reason" group label={t.reason} error={missing && !enough ? t.reasonMissing : null}>
        <div className="flex flex-wrap gap-2">
          {t.reasons[kind].map((option) => {
            const selected = picked.includes(option);
            return (
              <Chip key={option} steady onSurface selected={selected} onClick={() => setPicked(selected ? picked.filter((entry) => entry !== option) : [...picked, option])}>
                {option}
              </Chip>
            );
          })}
        </div>
      </FieldShell>
      <TextArea className="mt-5" label={t.comment} optional value={note} onChange={setNote} maxLength={NOTE_MAX} placeholder={t.commentHint} />
    </Sheet>
  );
}
