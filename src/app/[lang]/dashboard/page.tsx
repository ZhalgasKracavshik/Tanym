'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { MyPath } from '@/components/MyPath';
import { homeHref } from '@/components/nav';
import { useRouter } from '@/lib/navigation';
import { LEARNING_ENABLED } from '@/lib/pilot';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

const LearningDashboard = dynamic(() => import('./LearningDashboard').then((module) => module.LearningDashboard));
const TeacherHome = dynamic(() => import('@/components/TeacherHome').then((module) => module.TeacherHome));

/**
 * На пилоте домашний экран ученика — «Мой путь» (сохранённые события и
 * сроки), у учителя своя главная: что рекомендовать классам.
 * Учебный кабинет возвращается вместе с учебным модулем (LEARNING_ENABLED в
 * lib/pilot.ts). Он лежит отдельным файлом: с ним приходят все задания
 * курса, а это 700 КБ, которые телефон ученика скачивал зря.
 */
export default function DashboardPage() {
  const { profile } = useSchoolAuth();
  const router = useRouter();
  // У родителя главная — страница детей, у модератора и админа — панель.
  const home = homeHref(profile?.role);
  const elsewhere = home !== '/dashboard';
  useEffect(() => {
    if (elsewhere) router.replace(home);
  }, [elsewhere, home, router]);
  if (elsewhere) return null;
  if (LEARNING_ENABLED) return <LearningDashboard />;
  return profile?.role === 'teacher' ? <TeacherHome /> : <MyPath />;
}
