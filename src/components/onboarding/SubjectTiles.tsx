'use client';

/**
 * Шаг «предметы» первого входа. Отдельным файлом: вместе со списком предметов
 * приходят все задания курса, и до этого шага телефону они не нужны.
 */

import { SUBJECTS } from '@/data';
import type { SubjectId } from '@/lib/types';
import { OptionTile } from './OptionTile';

export function SubjectTiles({ topics, selected, onToggle }: { topics: (n: number) => string; selected: SubjectId[]; onToggle: (id: SubjectId) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {SUBJECTS.map((subject) => (
        <OptionTile
          key={subject.id}
          icon={subject.icon}
          title={subject.title}
          text={topics(subject.topics.length)}
          active={selected.includes(subject.id)}
          onClick={() => onToggle(subject.id)}
        />
      ))}
    </div>
  );
}
