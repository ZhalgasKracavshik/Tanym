import { notFound, redirect } from 'next/navigation';
import { LoadFailed } from '@/components/LoadFailed';
import { BackLink } from '@/components/ui';
import { PageHeader } from '@/components/ui/PageHeader';
import { CITY_CATEGORIES, districtFor } from '@/lib/city';
import { almatyDateIso } from '@/lib/date';
import { isUrlLocale, languageFromLocale, withLocale } from '@/lib/locale';
import { sectionMetadata } from '@/lib/pageTitles';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/uuid';
import { copy } from '../copy';
import Submissions, { type FromEvent, type Submission } from './Submissions';
import { labels } from './labels';

export const generateMetadata = sectionMetadata('achievements');

export default async function SubmitPage({ params, searchParams }: PageProps<'/[lang]/city/submit'>) {
  const { lang } = await params;
  if (!isUrlLocale(lang)) notFound();
  const language = languageFromLocale(lang);
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect(withLocale('/login', lang));

  const { category, view, event: eventId, fix } = await searchParams;
  const today = almatyDateIso();
  const [profile, rows, event] = await Promise.all([
    db.from('profiles').select('role').eq('id', user.id).maybeSingle(),
    db
      .from('portfolio_achievements')
      .select('id,title,category,happened_on,status,points,review_note,created_at,level,place,description,organizer,proof_url')
      .eq('student_id', user.id)
      .order('created_at', { ascending: false })
      .overrideTypes<Submission[], { merge: false }>(),
    // Пришли со страницы события: название, день и организатор уже известны.
    typeof eventId === 'string' && isUuid(eventId)
      ? db.from('published_events').select('id,title,subject_id,starts_at,organizer').eq('id', eventId).eq('status', 'approved').maybeSingle()
      : null,
  ]);
  if (!profile.error && profile.data?.role !== 'student') redirect(withLocale('/dashboard', lang));

  if (profile.error || rows.error) {
    console.error('city/submit', profile.error?.message ?? rows.error?.message);
    const t = labels[language];
    return (
      <div className="mx-auto max-w-3xl px-4 pb-5 pt-2 sm:px-6 lg:pt-5">
        <BackLink href="/city">{copy[language].title}</BackLink>
        <PageHeader title={t.heading} className="mb-6 mt-3" />
        <LoadFailed title={t.loadError} />
      </div>
    );
  }

  // Событие не нашлось или не прочиталось: форма просто откроется пустой.
  const from: FromEvent | undefined = event?.data
    ? {
        id: event.data.id,
        title: event.data.title.slice(0, 140),
        category: CITY_CATEGORIES[districtFor(event.data.subject_id, event.data.title)],
        date: event.data.starts_at <= today ? event.data.starts_at : '',
        organizer: (event.data.organizer ?? '').slice(0, 120),
      }
    : undefined;

  return (
    <Submissions
      key={user.id}
      owner={user.id}
      language={language}
      rows={rows.data}
      today={today}
      from={from}
      fix={rows.data.find((row) => row.id === fix && row.status === 'rejected')}
      district={CITY_CATEGORIES.find((item) => item === category)}
      start={view === 'history' ? 'history' : 'form'}
    />
  );
}
