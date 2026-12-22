import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { CITY_CATEGORIES } from '@/lib/city';
import { almatyDateIso } from '@/lib/date';
import { isUrlLocale, languageFromLocale, withLocale } from '@/lib/locale';
import { createClient } from '@/lib/supabase/server';
import { copy } from '../copy';
import Submissions, { type Submission } from './Submissions';
import { labels } from './labels';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function SubmitPage({ params, searchParams }: PageProps<'/[lang]/city/submit'>) {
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
  const failed = (
    <section className="mx-auto max-w-md space-y-5 px-5 py-16">
      <h1 className="text-2xl font-bold">{labels[language].heading}</h1>
      <p role="alert">{copy[language].error}</p>
      <a className="font-bold underline" href={withLocale('/city/submit', lang)}>
        {copy[language].retry}
      </a>
    </section>
  );
  if (profile.error) return failed;

  const { data, error } = await db
    .from('portfolio_achievements')
    .select(
      'id,title,category,happened_on,status,points,review_note,created_at,level,place,description,organizer,proof_url',
    )
    .eq('student_id', user.id)
    .order('created_at', { ascending: false })
    .overrideTypes<Submission[], { merge: false }>();
  if (error) return failed;

  const { category } = await searchParams;
  const district = CITY_CATEGORIES.find((c) => c === category);
  return (
    <Submissions
      key={user.id}
      owner={user.id}
      language={language}
      rows={data}
      today={almatyDateIso()}
      district={district}
    />
  );
}
