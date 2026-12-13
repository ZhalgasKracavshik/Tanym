import { notFound, redirect } from 'next/navigation';
import { SECTION_IDS, type SettingsSection } from '../sections';
import { SettingsView } from '../SettingsView';

export default async function SettingsSectionPage({ params }: { params: Promise<{ lang: string; section: string }> }) {
  const { lang, section } = await params;
  // Школа выросла в отдельную страницу; старые ссылки из писем ведут туда.
  if (section === 'school') redirect(`/${lang}/school`);
  if (!SECTION_IDS.includes(section as SettingsSection)) notFound();
  return <SettingsView section={section as SettingsSection} />;
}
