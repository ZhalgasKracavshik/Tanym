import { notFound } from 'next/navigation';
import { SECTION_IDS, type SettingsSection } from '../sections';
import { SettingsView } from '../SettingsView';

export default async function SettingsSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!SECTION_IDS.includes(section as SettingsSection)) notFound();
  return <SettingsView section={section as SettingsSection} />;
}
