'use client';

/**
 * Модерация: то, что ждёт решения модератора или администратора.
 *
 * Отделено от опубликованного контента намеренно. Проверка заявок —
 * работа с очередью, у неё есть конец: разобрал и ушёл. Управление
 * опубликованным — работа со справочником, туда заходят по поводу.
 * Смешанные в одном свитке, они мешали друг другу: очередь терялась
 * среди сотни записей, которые трогать не надо.
 */

import { Suspense, useState } from 'react';
import Link from '@/lib/navigation';
import { useStore } from '@/components/StoreProvider';
import { SchoolAuthGate } from '@/components/SchoolAuthGate';
import { createClient } from '@/lib/supabase/client';
import { Icon } from '@/components/Icon';
import { Button, Skeleton } from '@/components/ui';
import type { Language } from '@/lib/types';
import {
  LEVEL_TITLES,
  PLACE_TITLES,
  achievementPoints,
  type AchievementLevel,
  type AchievementPlace,
} from '@/lib/portfolio';
import { ADMIN_TEXT, AdminShell, Row, Section, useRows } from '../parts';
import { ReviewQueue } from './ReviewQueue';
import { useProofUrl } from '@/lib/supabase/proofUrl';
import { isDisabledPath } from '@/lib/pilot';

const TEXT = {
  pendingAchievements: 'Достижения на проверке',
  noPendingAchievements: 'Новых заявок на достижения нет.',
  achievementHint:
    'Проверьте диплом, прежде чем подтверждать: за подтверждённое достижение начисляются баллы в рейтинг школы.',
  proof: 'Диплом',
  noProof: 'без подтверждения',
  willGive: (points: number) => `+${points} баллов`,
  pendingEvents: 'Предложенные события',
  noPendingEvents: 'Новых событий на проверке нет.',
  eventHint:
    'Проверьте даты и ссылку на регистрацию: после одобрения событие увидят все, и оно может стать «ближайшим дедлайном» у учеников.',
  pendingListings: 'Объявления на модерации',
  pendingMaterials: 'Материалы архива от учителей',
  noPendingMaterials: 'Новых материалов на проверке нет.',
  materialHint: 'Откройте материал и проверьте задания и ответы: после одобрения его увидят все ученики.',
  noPending: 'Заявок на модерации нет.',
  /*
    Открывает саму заявку — карточку достижения или страницу объявления
    целиком, — а не только скан или строку с названием. Решение о баллах
    или галочке «проверено школой» принимается там, глядя на заявку так,
    как её увидят все, а не по одной строке в этой очереди.
  */
  open: 'Открыть',
  reasonLabel: 'Причина отказа — её увидит автор',
  reasonPlaceholder: 'Например: нет ссылки на организатора, такое событие уже есть, сроки не совпадают с источником',
  confirmReject: 'Отклонить',
  cancel: 'Отмена',
  reviewFailed: 'Не сохранилось. Проверьте связь и попробуйте ещё раз.',
  reviewChanged: 'Автор изменил событие после того, как оно попало в очередь. Откройте его и проверьте заново.',
  reload: 'Обновить очередь',
} as const;

function ModerationPanel({ language, reviewerId }: { language: Language; reviewerId: string }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const bump = () => setRefreshKey((key) => key + 1);

  const pendingAchievements = useRows(
    'portfolio_achievements',
    'id, title, level, place, proof_path, student_id',
    refreshKey,
    ['status', 'pending'],
  );




  /**
   * Подтверждение достижения начисляет баллы.
   *
   * Считаются на месте и записываются в строку: шкала может измениться, но
   * уже подтверждённые достижения не должны переоцениваться задним числом
   * и перетасовывать рейтинг школы.
   */
  async function reviewAchievement(
    id: string,
    decision: 'approved' | 'rejected',
    level: AchievementLevel,
    place: AchievementPlace,
  ) {
    await createClient()
      .from('portfolio_achievements')
      .update({
        status: decision,
        points: decision === 'approved' ? achievementPoints(level, place) : 0,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id);
    bump();
  }

  return (
    <div>
      {/* Достижения на пилоте выключены — и очередь к ним тоже. */}
      {!isDisabledPath('/achievements') && (
      <Section title={TEXT.pendingAchievements}>
        <p className="mb-4 text-xs text-ink-400">{TEXT.achievementHint}</p>

        {pendingAchievements === null ? (
          <Skeleton className="h-10 w-full" />
        ) : pendingAchievements.length === 0 ? (
          <p className="text-sm text-ink-500">{TEXT.noPendingAchievements}</p>
        ) : (
          pendingAchievements.map((row) => {
            const level = row.level as AchievementLevel;
            const place = row.place as AchievementPlace;

            return (
              <Row
                key={row.id}
                title={String(row.title)}
                meta={`${LEVEL_TITLES[level][language]} · ${PLACE_TITLES[place][language]} · ${TEXT.willGive(
                  achievementPoints(level, place),
                )}`}
              >
                <Link
                  href={`/achievements/${row.id}`}
                  className="flex items-center gap-1 text-xs font-semibold text-ink-600 hover:underline"
                >
                  {TEXT.open}
                  <Icon name="arrow-right" size={12} />
                </Link>

                <ProofLink path={row.proof_path ? String(row.proof_path) : null} />

                <Button size="sm" onClick={() => reviewAchievement(row.id, 'approved', level, place)}>
                  <Icon name="check" size={14} />
                  {ADMIN_TEXT.approve}
                </Button>

                <button
                  onClick={() => reviewAchievement(row.id, 'rejected', level, place)}
                  className="text-xs font-semibold text-danger-600 hover:underline"
                >
                  {ADMIN_TEXT.reject}
                </button>
              </Row>
            );
          })
        )}
      </Section>
      )}

      <ReviewQueue reviewerId={reviewerId} />
    </div>
  );
}

export default function AdminModerationPage() {
  const { state } = useStore();

  return (
    <AdminShell title="Модерация">
      <Suspense fallback={null}>
        <SchoolAuthGate requireRole={['admin', 'moderator']} language={state.language}>
          {(profile) => <ModerationPanel language={state.language} reviewerId={profile.id} />}
        </SchoolAuthGate>
      </Suspense>
    </AdminShell>
  );
}

/**
 * Ссылка на скан для проверяющего. Отдельный компонент, потому что
 * подписанная ссылка получается хуком, а хуки нельзя звать внутри map.
 */
function ProofLink({ path }: { path: string | null }) {
  const url = useProofUrl(path);
  if (!path) return <span className="text-xs text-danger-600">{TEXT.noProof}</span>;
  if (!url) return <span className="text-xs text-ink-400">{TEXT.proof}…</span>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand-600 hover:underline">
      {TEXT.proof}
    </a>
  );
}
