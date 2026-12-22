'use client';

import { Suspense } from 'react';
import { useStore } from '@/components/StoreProvider';
import { SchoolAuthGate } from '@/components/SchoolAuthGate';
import { AdminShell } from '../parts';
import { AchievementQueue } from './AchievementQueue';
import { ReviewQueue } from './ReviewQueue';

export default function AdminModerationPage() {
  const { state } = useStore();

  return (
    <AdminShell title="Модерация">
      <Suspense fallback={null}>
        <SchoolAuthGate requireRole={['admin', 'moderator']} language={state.language}>
          {(profile) => (
            <>
              {profile.role === 'admin' && (
                <>
                  <AchievementQueue key={profile.id} />
                  <h2 className="mb-3 mt-8 text-lg font-bold text-ink-900">События, объявления и материалы</h2>
                </>
              )}
              <ReviewQueue reviewerId={profile.id} />
            </>
          )}
        </SchoolAuthGate>
      </Suspense>
    </AdminShell>
  );
}
