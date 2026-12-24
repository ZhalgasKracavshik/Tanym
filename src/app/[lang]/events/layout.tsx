import type { ReactNode } from 'react';
import { sectionMetadata } from '@/lib/pageTitles';

export const generateMetadata = sectionMetadata('events', {
  path: '/events',
  description: {
    ru: 'Олимпиады, конкурсы, хакатоны и курсы для школьников Казахстана с датой окончания регистрации. Фильтр по классу, напоминания о дедлайнах.',
    kk: 'Қазақстан оқушыларына арналған олимпиадалар, байқаулар, хакатондар мен курстар тіркелу мерзімімен. Сынып бойынша сүзгі, мерзім туралы еске салулар.',
    en: 'Olympiads, contests, hackathons and courses for school students in Kazakhstan, each with its registration deadline. Filter by grade, get reminders.',
  },
});

export default function EventsLayout({ children }: { children: ReactNode }) {
  return children;
}
