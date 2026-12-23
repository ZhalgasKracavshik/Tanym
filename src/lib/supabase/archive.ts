'use client';

/**
 * Архив заданий: готовые материалы сайта и материалы учителей одним списком.
 *
 * Разделения на вкладки нет намеренно: ученику, который ищет задачи по
 * теме, оно не помогает, а заставляет открыть обе и сравнить. От кого
 * материал, написано на самой карточке.
 */

import { useCallback, useEffect, useState } from 'react';
import { ARCHIVE } from '@/data/archive';
import type { ArchiveCategory } from '@/lib/archive';
import type { Difficulty } from '@/lib/types';
import { createClient } from './client';

export interface ArchiveEntry {
  id: string;
  href: string;
  title: string;
  category: ArchiveCategory;
  description: string;
  difficulty: Difficulty;
  year: number | null;
  /** Имя учителя. У готовых материалов сайта его нет. */
  teacher: string | null;
  /** Ключи заданий для наставника: по ним видно, сколько уже решено. */
  taskKeys: string[];
  hasFile: boolean;
  /** Код предмета из афиши или то, что записано в базе. */
  subject: string;
  grades: number[];
}

/** Ключ задания материала из базы: по нему сервер знает, где искать условие. */
export const communityTaskKey = (materialId: string, taskId: string) => `db:${materialId}:${taskId}`;

const BUILT_IN: ArchiveEntry[] = ARCHIVE.map((item) => ({
  id: item.id,
  href: `/archive/${item.id}`,
  title: item.title,
  category: item.category,
  description: item.description,
  difficulty: item.difficulty,
  year: item.year,
  teacher: null,
  taskKeys: item.tasks.map((task) => task.id),
  hasFile: Boolean(item.filePath),
  subject: item.subjectId ?? '',
  grades: item.grades,
}));

interface Row {
  id: string;
  title: string;
  subject: string | null;
  category: string | null;
  description: string | null;
  file_path: string | null;
  tasks: unknown;
  teacher_id: string;
  difficulty: number | null;
  year: number | null;
  grades: number[] | null;
}

let snapshot: ArchiveEntry[] | null = null;

async function load(): Promise<ArchiveEntry[] | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('archive_materials')
    .select('id, title, subject, category, description, file_path, tasks, teacher_id, difficulty, year, grades')
    // Явный фильтр, а не только RLS: автору и модератору база отдаёт и непроверенное.
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    console.error('Материалы учителей не загрузились:', error.message);
    return null;
  }
  const rows = (data ?? []) as Row[];
  const ids = [...new Set(rows.map((row) => row.teacher_id))];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: people } = await supabase.from('profiles').select('id, name').in('id', ids);
    for (const person of (people ?? []) as { id: string; name: string }[]) names.set(person.id, person.name);
  }
  return rows.map((row) => ({
    id: row.id,
    href: `/archive/community/${row.id}`,
    title: row.title,
    category: (row.category ?? 'ent') as ArchiveCategory,
    description: row.description ?? '',
    difficulty: (row.difficulty ?? 3) as Difficulty,
    year: row.year,
    teacher: names.get(row.teacher_id) ?? '',
    taskKeys: Array.isArray(row.tasks) ? row.tasks.map((task: { id?: unknown }) => communityTaskKey(row.id, String(task?.id ?? ''))) : [],
    hasFile: Boolean(row.file_path),
    subject: row.subject ?? '',
    grades: row.grades ?? [],
  }));
}

/** Готовые материалы есть всегда, учительские догружаются следом. */
export function useArchive() {
  const [published, setPublished] = useState<ArchiveEntry[] | null>(() => snapshot);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void load().then((entries) => {
      if (entries) snapshot = entries;
      if (cancelled) return;
      setPublished(snapshot ?? []);
      // Прежний список полезнее сообщения об ошибке.
      setError(!entries && !snapshot);
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setPublished(null);
    setError(false);
    setAttempt((value) => value + 1);
  }, []);

  return { entries: published ? [...BUILT_IN, ...published] : BUILT_IN, loading: published === null, error, retry };
}

/** Что уже известно о материале учителя из списка: пока грузится его страница. */
export const knownMaterial = (id: string): ArchiveEntry | null => snapshot?.find((entry) => entry.id === id) ?? null;
