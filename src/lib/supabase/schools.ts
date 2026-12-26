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
  schoolId: string;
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

async function fetchMySchool(): Promise<MySchool | null | 'failed'> {
  const { data, error } = await createClient().rpc('my_school');
  if (error) return 'failed';
  const row = Array.isArray(data) ? (data[0] as MySchoolRow | undefined) : undefined;
  if (!row) return null;
  return {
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
  };
}

/**
 * Моя школа. school === undefined — ещё грузим или нет связи (failed),
 * null — точно не в школе: одно за другое выдавать нельзя, иначе при сбое
 * сети ученик видит «ты не в школе».
 */
export function useMySchool(enabled = true) {
  const { profile } = useSchoolAuth();
  const userId = enabled && profile && profile.role !== 'parent' ? profile.id : null;
  const [school, setSchool] = useState<MySchool | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  const apply = useCallback((result: MySchool | null | 'failed') => {
    setFailed(result === 'failed');
    if (result !== 'failed') setSchool(result);
    return result;
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetchMySchool().then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, apply]);

  /** Спросить ещё раз. Прежние данные остаются на экране, пока идёт запрос. */
  const reload = useCallback(() => {
    setFailed(false);
    return fetchMySchool().then(apply);
  }, [apply]);
  return { school: userId ? school : null, failed: Boolean(userId) && failed && school === undefined, reload };
}

/** null — такой ссылки нет, 'failed' — не удалось спросить. */
export async function fetchSchoolPreview(code: string): Promise<SchoolPreview | null | 'failed'> {
  const { data, error } = await createClient().rpc('school_preview', { p_code: code });
  if (error) return 'failed';
  const row = Array.isArray(data) ? data[0] : undefined;
  if (!row) return null;
  return { schoolId: row.school_id, name: row.school_name, city: row.city, kind: row.kind, students: row.students };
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

/** null — не удалось спросить. Так же отвечают и остальные списки ниже. */
export async function fetchSchoolTeachers(): Promise<SchoolTeacher[] | null> {
  const { data, error } = await createClient().rpc('school_teachers');
  if (error || !Array.isArray(data)) return null;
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

/* ------------------------------------------------------------------ */
/*  Рекомендации классу и сводка (миграция school_recommendations)     */
/* ------------------------------------------------------------------ */

export interface StudentRecommendation {
  id: string;
  eventId: string;
  note: string | null;
  teacherName: string | null;
  grade: number | null;
  classLetter: string | null;
  createdAt: string;
}

export interface SchoolRecommendation extends StudentRecommendation {
  title: string;
  registrationDeadline: string;
  targeted: number;
  saved: number;
  applied: number;
}

export interface ClassSummary {
  grade: number | null;
  classLetter: string | null;
  students: number;
  withSaves: number;
  applied: number;
  joinedWeek: number;
  consented: number;
}

export async function recommendEvent(
  eventId: string,
  grade: number | null,
  letter: string | null,
  note: string,
): Promise<Result> {
  const { error } = await createClient().rpc('recommend_event', {
    p_event: eventId,
    p_grade: grade,
    p_letter: letter,
    p_note: note.trim() || null,
  });
  return fail(error);
}

export async function removeRecommendation(id: string): Promise<Result> {
  const { error } = await createClient().rpc('remove_recommendation', { p_id: id });
  return fail(error);
}

export async function fetchMyRecommendations(): Promise<StudentRecommendation[] | null> {
  const { data, error } = await createClient().rpc('my_recommendations');
  if (error || !Array.isArray(data)) return null;
  return data.map((row) => ({
    id: row.id,
    eventId: row.event_id,
    note: row.note,
    teacherName: row.teacher_name,
    grade: row.grade,
    classLetter: row.class_letter,
    createdAt: row.created_at,
  }));
}

export async function fetchSchoolRecommendations(): Promise<SchoolRecommendation[] | null> {
  const { data, error } = await createClient().rpc('school_recommendations_list');
  if (error || !Array.isArray(data)) return null;
  return data.map((row) => ({
    id: row.id,
    eventId: row.event_id,
    title: row.title,
    registrationDeadline: row.registration_deadline,
    note: row.note,
    teacherName: row.teacher_name,
    grade: row.grade,
    classLetter: row.class_letter,
    createdAt: row.created_at,
    targeted: row.targeted,
    saved: row.saved,
    applied: row.applied,
  }));
}

/**
 * Классы и рекомендации школы для учителя: страница «Школа» и его главная
 * спрашивают одно и то же. undefined — ещё грузим, failed — нет связи.
 */
export function useSchoolBoard(enabled = true) {
  const [classes, setClasses] = useState<ClassSummary[] | null | undefined>(undefined);
  const [recs, setRecs] = useState<SchoolRecommendation[] | null | undefined>(undefined);

  const load = useCallback(() => Promise.all([fetchSchoolSummary(), fetchSchoolRecommendations()]), []);
  const apply = useCallback(([summary, list]: [ClassSummary[] | null, SchoolRecommendation[] | null]) => {
    // Обновить не вышло, а прежнее уже на экране: оно и остаётся.
    setClasses((prev) => summary ?? prev ?? null);
    setRecs((prev) => list ?? prev ?? null);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void load().then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, load, apply]);

  const reload = useCallback(() => load().then(apply), [load, apply]);
  const retry = useCallback(() => {
    setClasses(undefined);
    setRecs(undefined);
    return reload();
  }, [reload]);
  const forget = useCallback((id: string) => setRecs((list) => list?.filter((rec) => rec.id !== id)), []);

  return { classes, recs, failed: classes === null || recs === null, reload, retry, forget };
}

export async function fetchSchoolSummary(): Promise<ClassSummary[] | null> {
  const { data, error } = await createClient().rpc('school_summary');
  if (error || !Array.isArray(data)) return null;
  return data.map((row) => ({
    grade: row.grade,
    classLetter: row.class_letter,
    students: row.students,
    withSaves: row.with_saves,
    applied: row.applied,
    joinedWeek: row.joined_week,
    consented: row.consented ?? 0,
  }));
}

// --- Согласие родителя (миграция parent_consent) ---------------------------

export interface MyConsent {
  method: 'parent_link' | 'school';
  parentName: string | null;
  confirmedAt: string;
}

export interface ConsentPreview {
  childName: string;
  grade: number | null;
  schoolName: string | null;
  confirmed: boolean;
}

/** null — согласия ещё нет, 'failed' — не удалось спросить. */
export async function fetchMyConsent(): Promise<MyConsent | null | 'failed'> {
  const { data, error } = await createClient().rpc('my_consent');
  if (error) return 'failed';
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return null;
  return { method: row.method, parentName: row.parent_name ?? null, confirmedAt: row.confirmed_at };
}

export async function createConsentRequest(): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const { data, error } = await createClient().rpc('create_consent_request');
  if (error || typeof data !== 'string') return { ok: false, error: error?.message ?? 'unknown' };
  return { ok: true, code: data };
}

/** null — ссылка устарела или уже использована, 'failed' — не удалось спросить. */
export async function fetchConsentPreview(code: string): Promise<ConsentPreview | null | 'failed'> {
  const { data, error } = await createClient().rpc('consent_preview', { p_code: code });
  if (error) return 'failed';
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return null;
  return { childName: row.child_name, grade: row.grade ?? null, schoolName: row.school_name ?? null, confirmed: Boolean(row.confirmed) };
}

export async function confirmConsent(code: string, parentName: string): Promise<Result> {
  const { error } = await createClient().rpc('confirm_consent', { p_code: code, p_parent_name: parentName });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Владелец школы: бумажные согласия класса собраны. Возвращает, скольких отметили. */
export async function markClassConsent(grade: number, letter: string | null): Promise<{ ok: true; marked: number } | { ok: false; error: string }> {
  const { data, error } = await createClient().rpc('mark_class_consent', { p_grade: grade, p_letter: letter });
  if (error) return { ok: false, error: error.message };
  return { ok: true, marked: typeof data === 'number' ? data : 0 };
}
