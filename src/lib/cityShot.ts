/**
 * Какой кадр города стоит на обложке события.
 *
 * Район выбирает та же функция, что строит город ученика (districtFor):
 * карточка сразу показывает, какое здание вырастет за это событие. Ракурс
 * берётся по id, чтобы соседние карточки реже повторялись. У академии их
 * шесть, а не три: туда попадает большинство олимпиад.
 */

import type { CityShot } from '@/components/city/CityArt';
import type { SchoolEvent } from './events';
import type { ListingType } from './listings';
import { districtFor, type District } from './city';

export function eventDistrict(event: Pick<SchoolEvent, 'title' | 'subjectId'>): District {
  return districtFor(event.subjectId ?? null, event.title);
}

export function eventShot(event: Pick<SchoolEvent, 'id' | 'title' | 'subjectId'>): CityShot {
  let sum = 0;
  for (const char of event.id) sum = (sum * 31 + char.charCodeAt(0)) % 9973;
  const district = eventDistrict(event);
  return `d${district}${sum % (district === 0 ? 6 : 3)}` as CityShot;
}

/** Кадр для объявления без своей фотографии. */
export const LISTING_SHOT: Record<ListingType, CityShot> = {
  'school-club': 'd61',
  'teacher-course': 'd02',
  'student-service': 'd52',
  'external-center': 'd21',
};
