import { notFound, redirect } from 'next/navigation';
import { isUrlLocale, languageFromLocale, withLocale } from '@/lib/locale';
import { almatyDateIso } from '@/lib/date';
import { sectionMetadata } from '@/lib/pageTitles';
import { createClient } from '@/lib/supabase/server';
import { cityHistory, type CityEvent } from '@/lib/city';
import { LoadFailed } from '@/components/LoadFailed';
import { BackLink } from '@/components/ui';
import { PageHeader } from '@/components/ui/PageHeader';
import City from '../City';
import { copy } from '../copy';

export const generateMetadata = sectionMetadata('city');

export default async function CityPage({ params, searchParams }: PageProps<'/[lang]/city'>) {
  const { lang } = await params;
  if (!isUrlLocale(lang)) notFound();
  const language = languageFromLocale(lang);
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect(withLocale('/login', lang));

  const profile = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile.error && profile.data?.role !== 'student') redirect(withLocale('/dashboard', lang));

  const t = copy[language];
  const failure = (
    <div className="mx-auto max-w-3xl px-4 pb-5 pt-2 sm:px-6 lg:pt-5">
      <BackLink href="/dashboard">{t.back}</BackLink>
      <PageHeader title={t.title} className="mb-6 mt-3" />
      <LoadFailed title={t.error} />
    </div>
  );
  if (profile.error) return failure;

  // Approved portfolio rows may be visible across accounts under the existing
  // RLS. Both queries must use the verified identity, never a route parameter.
  const today = almatyDateIso();
  const [awards, saves, queue] = await Promise.all([
    db
      .from('portfolio_achievements')
      .select('title,category,happened_on,points')
      .eq('student_id', user.id)
      .eq('status', 'approved')
      .lte('happened_on', today),
    db
      .from('event_saves')
      .select('event:published_events!inner(title,subject_id,starts_at)')
      .eq('user_id', user.id)
      .eq('status', 'participated')
      .eq('event.status', 'approved')
      .lte('event.starts_at', today)
      .overrideTypes<{ event: CityEvent }[], { merge: false }>(),
    db
      .from('portfolio_achievements')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', user.id)
      .eq('status', 'pending'),
  ]);
  if (awards.error || saves.error) return failure;

  const history = cityHistory(
    awards.data,
    saves.data.flatMap((row) => row.event ?? []),
    today,
  );
  // Пришли посмотреть на одно здание: из карточки «Результат подтверждён».
  const { site } = await searchParams;
  const start = typeof site === 'string' && /^[0-7]$/.test(site) ? Number(site) : -1;
  return <City key={user.id} owner={user.id} language={language} history={history} pending={queue.count ?? 0} start={start} />;
}
