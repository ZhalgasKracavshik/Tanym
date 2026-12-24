import type { Metadata } from 'next';
import { dateFormat } from '@/lib/dateFormat';
import { kkUntil } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import { localeAlternates } from '@/lib/locale';
import { OG_IMAGE, OG_LOCALE, languageOfParams, pageTitle, sectionMetadata } from '@/lib/pageTitles';
import { SITE_NAME, SITE_URL, publicSupabase } from '@/lib/site';
import type { Language } from '@/lib/types';

/**
 * Серверная обёртка страницы события: сама страница клиентская, а
 * заголовок, описание и превью для WhatsApp/Telegram и Google должны быть
 * в HTML сразу. Отсюда же — разметка schema.org Event для поисковиков.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PublicEvent {
  id: string;
  title: string;
  organizer: string;
  description: string;
  starts_at: string;
  registration_deadline: string;
  location: string;
  online: boolean;
  free: boolean;
  registration_url: string | null;
  source_url: string | null;
  cover_path: string | null;
  cover_paths: string[] | null;
}

async function loadEvent(id: string): Promise<PublicEvent | null> {
  if (!UUID.test(id)) return null;
  const supabase = publicSupabase();
  if (!supabase) return null;
  const { data } = await supabase
    .from('published_events')
    .select('id, title, organizer, description, starts_at, registration_deadline, location, online, free, registration_url, source_url, cover_path, cover_paths')
    .eq('id', id)
    .eq('status', 'approved')
    .maybeSingle();
  return (data as PublicEvent | null) ?? null;
}

/** Афиша организатора, если она есть. WebP в превью показывают не все мессенджеры. */
function photo(event: PublicEvent): string | undefined {
  const path = event.cover_paths?.[0] ?? event.cover_path;
  if (!path || !/\.(jpe?g|png)$/i.test(path)) return undefined;
  return publicSupabase()?.storage.from('card-covers').getPublicUrl(path).data.publicUrl;
}

/** Срок в заголовке и превью: ссылку пересылают в чат, и там важнее всего дата. */
const UNTIL: Dict<(date: string) => string> = {
  ru: (date) => `Регистрация до ${date}`,
  kk: (date) => `Тіркелу ${kkUntil(date)}`,
  en: (date) => `Register by ${date}`,
};

function deadline(event: PublicEvent, language: Language): string {
  const date = dateFormat(language, { day: 'numeric', month: 'long', timeZone: 'Asia/Almaty' }).format(
    new Date(`${event.registration_deadline.slice(0, 10)}T12:00:00+05:00`),
  );
  return UNTIL[language](date);
}

function summary(event: PublicEvent, language: Language): string {
  const parts = [deadline(event, language)];
  if (event.organizer) parts.push(event.organizer);
  const text = event.description.replace(/\s+/g, ' ').trim();
  if (text) parts.push(text.length > 140 ? `${text.slice(0, 137)}…` : text);
  return parts.join(' · ');
}

export async function generateMetadata({ params }: LayoutProps<'/[lang]/events/[id]'>): Promise<Metadata> {
  const { id, lang } = await params;
  const event = await loadEvent(id);
  if (!event) return sectionMetadata('event')({ params });

  const language = languageOfParams(lang);
  const description = summary(event, language);
  const url = `${SITE_URL}/${lang}/events/${event.id}`;
  const images = [photo(event) ?? OG_IMAGE[language]];
  return {
    title: pageTitle(`${event.title}. ${deadline(event, language)}`),
    description,
    alternates: { ...localeAlternates(`/events/${event.id}`, lang), canonical: url },
    openGraph: { type: 'article', url, title: event.title, description, siteName: SITE_NAME, locale: OG_LOCALE[language], images },
    twitter: { card: 'summary_large_image', title: event.title, description, images },
  };
}

export default async function EventLayout({ children, params }: LayoutProps<'/[lang]/events/[id]'>) {
  const { id, lang } = await params;
  const event = await loadEvent(id);

  // schema.org/Event: по нему Google может показать дату прямо в выдаче.
  const jsonLd = event
    ? {
        '@context': 'https://schema.org',
        '@type': 'Event',
        name: event.title,
        description: event.description || summary(event, languageOfParams(lang)),
        startDate: event.starts_at,
        eventAttendanceMode: event.online
          ? 'https://schema.org/OnlineEventAttendanceMode'
          : 'https://schema.org/OfflineEventAttendanceMode',
        eventStatus: 'https://schema.org/EventScheduled',
        location: event.online
          ? { '@type': 'VirtualLocation', url: event.registration_url ?? event.source_url ?? `${SITE_URL}/${lang}/events/${event.id}` }
          : { '@type': 'Place', name: event.location || 'Казахстан', address: { '@type': 'PostalAddress', addressCountry: 'KZ' } },
        organizer: event.organizer ? { '@type': 'Organization', name: event.organizer, url: event.source_url ?? undefined } : undefined,
        offers: {
          '@type': 'Offer',
          url: event.registration_url ?? `${SITE_URL}/${lang}/events/${event.id}`,
          price: event.free ? 0 : undefined,
          priceCurrency: 'KZT',
          availability: 'https://schema.org/InStock',
          validThrough: event.registration_deadline,
        },
        url: `${SITE_URL}/${lang}/events/${event.id}`,
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          // JSON.stringify не экранирует «<»: закрывающий </script> в описании иначе разорвал бы тег.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      )}
      {children}
    </>
  );
}
