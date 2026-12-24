'use client';

/**
 * «Результат нужно поправить» — администратор вернул заявку с комментарием.
 *
 * Раньше ответ лежал в «Моих заявках», и узнать о нём можно было, только
 * заглянув туда. Теперь причина видна на главном экране, а «Исправить»
 * открывает форму с прежними ответами.
 */

import { districtFor, type CityDecision } from '@/lib/city';
import { buildingShot } from '@/lib/cityShot';
import { useLang, type Dict } from '@/lib/i18n';
import { glue } from '@/lib/typo';
import { CityArt } from './city/CityArt';
import { AskCard } from './HomeParts';
import { Icon } from './Icon';
import { Button, ButtonLink } from './ui';

const TEXT: Dict<{ title: string; note: string; noNote: string; fix: string; later: string }> = {
  ru: {
    title: 'Результат нужно поправить',
    note: 'Комментарий администратора',
    noNote: 'Администратор не смог его подтвердить. Проверь данные и приложи другое подтверждение.',
    fix: 'Исправить',
    later: 'Позже',
  },
  kk: {
    title: 'Нәтижені түзету керек',
    note: 'Әкімшінің пікірі',
    noNote: 'Әкімші оны растай алмады. Деректерді тексеріп, басқа растама тірке.',
    fix: 'Түзету',
    later: 'Кейін',
  },
  en: {
    title: 'Your result needs a fix',
    note: 'Administrator’s comment',
    noNote: 'The administrator could not confirm it. Check the details and attach another proof.',
    fix: 'Fix it',
    later: 'Later',
  },
};

export function ResultReturned({ result, onSeen, className }: { result: CityDecision | null; onSeen: (ids: string[]) => void; className?: string }) {
  const t = TEXT[useLang()];
  return (
    <AskCard
      id={result?.id ?? null}
      className={className}
      picture={result && <CityArt shot={buildingShot(districtFor(result.category, result.title))} sizes="112px" className="h-[76px] w-full rounded-[18px] sm:h-[84px]" />}
      title={t.title}
      about={result && <span className="line-clamp-2">{glue(result.title)}</span>}
      text={
        result?.review_note ? (
          <>
            <span className="block text-ink-3">{t.note}</span>
            <span className="line-clamp-4 whitespace-pre-line [overflow-wrap:anywhere]">{result.review_note}</span>
          </>
        ) : (
          t.noNote
        )
      }
    >
      {result && (
        <>
          <ButtonLink variant="soft" href={`/city/submit?fix=${result.id}`} onClick={() => onSeen([result.id])}>
            <Icon name="pencil" size={18} />
            {t.fix}
          </ButtonLink>
          <Button variant="secondary" onClick={() => onSeen([result.id])}>
            {t.later}
          </Button>
        </>
      )}
    </AskCard>
  );
}
