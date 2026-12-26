'use client';

import { ButtonLink } from '@/components/ui';
import { useSchoolAuth } from '@/lib/supabase/useSchoolAuth';

/** Переход к своим настройкам. Гостю он ни к чему: увёл бы на вход. */
export function PrivacySettingsLink({ label }: { label: string }) {
  const { profile } = useSchoolAuth();
  if (!profile) return null;
  return (
    <ButtonLink href="/settings/privacy" variant="secondary" className="!bg-surface hover:!bg-line">
      {label}
    </ButtonLink>
  );
}
