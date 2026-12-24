/** The indices match the seven plots in the renderer. Plot 7 is the central tower. */
export type District = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const CITY_CATEGORIES = ['academy', 'science', 'tech', 'arts', 'sport', 'eco', 'volunteer'] as const;
/** Значки по номеру участка, последний — башня. */
export const SITE_ICONS = ['cap', 'star', 'code', 'palette', 'trophy', 'biology', 'heart', 'building'] as const;

export type CityEntry = {
  title: string;
  district: District;
  date: string;
  source: 'portfolio' | 'participation';
  points: number;
};

export type CityAward = {
  title: string;
  category: string;
  happened_on: string;
  points: number;
};

export type CityEvent = {
  title: string;
  starts_at: string;
  subject_id: string | null;
};

// Categories in the old portfolio are free text. Prefer an explicit subject
// over words in a competition's title. Unknown activities go to the academy.
const rules: [District, RegExp][] = [
  [6, /волонт|добровол|ерікті|қайырым|volunteer|charity/],
  [5, /эколог|екоакц|табиғат|қоршаған|ecolog|environment|recycl/],
  [4, /спорт|футбол|шахмат|жүзу|жүгіру|баскетбол|волейбол|тоғызқұмалақ|күрес|дзюдо|теннис|sport|chess|athletic/],
  [
    2,
    /информатик|робот|программи|бағдарламалау|технолог|хакатон|(?:^|[^a-z])(?:it|ai)(?![a-z])|цифров|инженер|informatics|hackathon|tech|comput|coding|robot/,
  ],
  [
    3,
    /искусств|творчеств|музык|рисован|танц|вокал|домбр|домбыр|өнер|шығармаш|сурет|театр|күйші|дизайн|music|dance|design|(?:^|\W)arts?\b/,
  ],
  [1, /наук|научн|исследова|физик|биолог|астроном|хими|ғылым|зерттеу|scien|physics|biolog|chem|research/],
  [0, /олимпиад|математ|olympiad|math/],
];

export function districtFor(subject: string | null, title: string): District {
  const index = CITY_CATEGORIES.findIndex((code) => code === subject);
  if (index >= 0) return index as District;
  for (const text of [subject, title]) {
    const normalized = text?.toLowerCase();
    if (!normalized) continue;
    const district = rules.find(([, pattern]) => pattern.test(normalized));
    if (district) return district[0];
  }
  return 0;
}

function identity(title: string, date: string) {
  return date + '/' + title.toLowerCase().trim().replace(/\s+/g, ' ');
}

/** Inputs are restricted to the current student on the server.
 * A self-reported participation cannot double an existing verified result.
 */
export function cityHistory(awards: CityAward[], events: CityEvent[], today: string): CityEntry[] {
  const verified = new Set<string>();
  const entries: CityEntry[] = [];
  for (const award of awards) {
    if (!award.happened_on || award.happened_on > today) continue;
    verified.add(identity(award.title, award.happened_on));
    entries.push({
      source: 'portfolio',
      title: award.title,
      date: award.happened_on,
      points: Math.max(0, award.points ?? 0),
      district: districtFor(award.category, award.title),
    });
  }
  for (const event of events) {
    if (!event.starts_at || event.starts_at > today || verified.has(identity(event.title, event.starts_at)))
      continue;
    entries.push({
      source: 'participation',
      title: event.title,
      date: event.starts_at,
      points: 0,
      district: districtFor(event.subject_id, event.title),
    });
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

export function cityProgress(history: CityEntry[]) {
  const counts = Array<number>(7).fill(0);
  let points = 0;
  let awards = 0;
  for (const entry of history) {
    if (entry.source === 'portfolio') {
      counts[entry.district]++;
      awards++;
      points += entry.points;
    }
  }
  const districts = counts.filter(Boolean).length;
  const tower = districts >= 6 || points >= 100 ? 3 : districts >= 3 || points >= 30 ? 2 : 1;
  return {
    counts,
    points,
    awards,
    districts,
    tiers: [...counts.map((n) => Math.min(n, 3)), tower],
  };
}
