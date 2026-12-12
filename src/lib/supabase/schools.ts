'use client';

/**
 * Школы — клиентская часть (миграция schools).
 *
 * Все изменения идут через функции базы: таблицы клиенту открыты только на
 * чтение в пределах своей школы, а кто что может, решает база.
 */

import { useCallback, useEffect, useState } from 'react';
import { createClient } from './client';
import { useSchoolAuth } from './useSchoolAuth';

export type SchoolMemberRole = 'student' | 'teacher' | 'owner';

export interface MySchool {
  schoolId: string;
  name: string;
  city: string | null;
  role: SchoolMemberRole;
  status: 'active' | 'pending';
  grade: number | null;
  classLetter: string | null;
  trustTeacherLink: boolean;
  /** Учителю и владельцу. */
  studentCode: string | null;
  /** Только владельцу. */
  teacherCode: string | null;
  students: number;
  teachers: number;
  pendingTeachers: number | null;
}

export interface SchoolPreview {
  name: string;
  city: string | null;
  kind: 'student' | 'teacher';
  students: number;
}

export interface SchoolTeacher {
  userId: string;
  name: string;
  role: 'teacher' | 'owner';
  status: 'active' | 'pending';
  joinedAt: string;
}

interface MySchoolRow {
  school_id: string;
  school_name: string;
  city: string | null;
  my_role: SchoolMemberRole;
  my_status: 'active' | 'pending';
  grade: number | null;
  class_letter: string | null;
  trust_teacher_link: boolean;
  student_code: string | null;
  teacher_code: string | null;
  students: number;
  teachers: number;
  pending_teachers: number | null;
}

type Result = { ok: true } | { ok: false; error: string };

function fail(error: { message?: string } | null): Result {
  return error ? { ok: false, error: error.message ?? 'unknown' } : { ok: true };
}

/** Моя школа. school === undefined — ещё грузим, null — не в школе. */
export function useMySchool() {
  const { profile } = useSchoolAuth();
  const userId = profile && profile.role !== 'parent' ? profile.id : null;
  const [school, setSchool] = useState<MySchool | null | undefined>(undefined);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    createClient()
      .rpc('my_school')
      .then(({ data, error }) => {
        if (cancelled) return;
        const row = !error && Array.isArray(data) ? (data[0] as MySchoolRow | undefined) : undefined;
        setSchool(
          row
            ? {
                schoolId: row.school_id,
                name: row.school_name,
                city: row.city,
                role: row.my_role,
                status: row.my_status,
                grade: row.grade,
                classLetter: row.class_letter,
                trustTeacherLink: row.trust_teacher_link,
                studentCode: row.student_code,
                teacherCode: row.teacher_code,
                students: row.students,
                teachers: row.teachers,
                pendingTeachers: row.pending_teachers,
              }
            : null,
        );
      });
    return () => {
      cancelled = true;
    };
  }, [userId, tick]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { school: userId ? school : null, reload };
}

export async function fetchSchoolPreview(code: string): Promise<SchoolPreview | null> {
  const { data, error } = await createClient().rpc('school_preview', { p_code: code });
  const row = !error && Array.isArray(data) ? data[0] : undefined;
  if (!row) return null;
  return { name: row.school_name, city: row.city, kind: row.kind, students: row.students };
}

export async function joinSchool(
  code: string,
  grade?: number,
  letter?: string | null,
): Promise<{ ok: true; status: 'active' | 'pending' } | { ok: false; error: string }> {
  const { data, error } = await createClient().rpc('join_school', {
    p_code: code,
    p_grade: grade ?? null,
    p_letter: letter ?? null,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, status: data === 'pending' ? 'pending' : 'active' };
}

export async function createSchool(name: string, city: string): Promise<Result> {
  const { error } = await createClient().rpc('create_school', { p_name: name, p_city: city || null });
  return fail(error);
}

export async function setMyClass(grade: number, letter: string | null): Promise<Result> {
  const { error } = await createClient().rpc('set_my_class', { p_grade: grade, p_letter: letter });
  return fail(error);
}

export async function leaveSchool(): Promise<Result> {
  const { error } = await createClient().rpc('leave_school');
  return fail(error);
}

export async function rotateSchoolInvite(kind: 'student' | 'teacher'): Promise<Result> {
  const { error } = await createClient().rpc('rotate_school_invite', { p_kind: kind });
  return fail(error);
}

export async function setSchoolTrust(trust: boolean): Promise<Result> {
  const { error } = await createClient().rpc('set_school_trust', { p_trust: trust });
  return fail(error);
}

export async function fetchSchoolTeachers(): Promise<SchoolTeacher[]> {
  const { data, error } = await createClient().rpc('school_teachers');
  if (error || !Array.isArray(data)) return [];
  return data.map((row) => ({
    userId: row.user_id,
    name: row.name,
    role: row.role,
    status: row.status,
    joinedAt: row.joined_at,
  }));
}

export async function reviewSchoolTeacher(userId: string, approve: boolean): Promise<Result> {
  const { error } = await createClient().rpc('review_school_teacher', { p_user: userId, p_approve: approve });
  return fail(error);
}
