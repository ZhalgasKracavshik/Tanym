import { kkUntil } from '@/lib/events';
import type { Dict } from '@/lib/i18n';
import { pluralEn, pluralRu } from '@/lib/plural';

interface CityText {
  title: string;
  back: string;
  loading: string;
  error: string;
  retry: string;
  unavailable: string;
  /** Подпись самой картинки для программ чтения с экрана. */
  canvas: string;
  /** Подсказка при первом заходе: пальцем и мышью. */
  gestureTouch: string;
  gestureMouse: string;
  gotIt: string;

  districts: string;
  allDistricts: string;
  history: string;
  historyShort: string;
  future: string;
  futureShort: string;
  futureTip: string;
  futureBack: string;
  submit: string;
  submitShort: string;

  opened: (n: number) => string;
  openedShort: string;
  awards: (n: number) => string;
  visits: (n: number) => string;
  points: (n: number) => string;
  pending: string;

  day: string;
  night: string;
  names: string;
  photo: string;
  photoSaved: string;
  photoFailed: string;
  zoomIn: string;
  zoomOut: string;
  whole: string;
  rotate: string;
  close: string;
  previous: string;
  next: string;
  expand: string;

  first: string;
  firstHint: string;
  level: (n: number) => string;
  grow: [string, string, string, string];
  tower: (districts: number, points: number) => string;
  towerTop: string;
  find: string;
  findEmpty: string;
  findAll: string;
  until: (date: string) => string;
  mine: string;
  mineEmpty: string;
  verified: (points: string) => string;
  personal: string;

  start: string;
  startHint: string;
  play: string;
  pause: string;
  again: string;
  position: string;

  sites: string[];
  topics: string[];
}

export const copy: Dict<CityText> = {
  ru: {
    title: 'Мой город',
    back: 'Назад в «Мой путь»',
    loading: 'Строим город…',
    error: 'Не получилось загрузить город. Проверь интернет и попробуй ещё раз.',
    retry: 'Попробовать снова',
    unavailable: 'На этом устройстве 3D не открылось. Районы и твои достижения ниже.',
    canvas: 'Трёхмерный город. Все районы есть в списке «Районы»',
    gestureTouch: 'Крути город пальцем, приближай двумя. Нажми на здание, чтобы заглянуть в район',
    gestureMouse: 'Крути город мышью, приближай колёсиком. Нажми на здание, чтобы заглянуть в район',
    gotIt: 'Понятно',

    districts: 'Районы',
    allDistricts: 'Все районы',
    history: 'История города',
    historyShort: 'История',
    future: 'Город будущего',
    futureShort: 'Будущее',
    futureTip: 'Таким город станет, когда все здания вырастут до третьего уровня',
    futureBack: 'Вернуться в мой город',
    submit: 'Добавить достижение',
    submitShort: 'Добавить',

    opened: (n) => `${n} из 7 районов`,
    openedShort: 'районов',
    awards: (n) => pluralRu(n, 'достижение', 'достижения', 'достижений'),
    visits: (n) => pluralRu(n, 'участие', 'участия', 'участий'),
    points: (n) => `${n} ${pluralRu(n, 'балл', 'балла', 'баллов')}`,
    pending: 'на проверке',

    day: 'Включить день',
    night: 'Включить ночь',
    names: 'Названия зданий',
    photo: 'Снимок города',
    photoSaved: 'Снимок сохранён',
    photoFailed: 'Снимок не получился. Попробуй ещё раз',
    zoomIn: 'Приблизить',
    zoomOut: 'Отдалить',
    whole: 'Показать весь город',
    rotate: 'Вращать город',
    close: 'Закрыть',
    previous: 'Предыдущий район',
    next: 'Следующий район',
    expand: 'Развернуть',

    first: 'Как построить первое здание',
    firstHint: 'Добавь грамоту, фото или ссылку на результат. После проверки здесь вырастет здание.',
    level: (n) => `Уровень ${n} из 3`,
    grow: [
      'Одно подтверждённое достижение, и здесь вырастет здание.',
      'Ещё одно подтверждённое достижение поднимет здание до второго уровня.',
      'Ещё одно подтверждённое достижение поднимет здание до третьего уровня.',
      'Здание выросло до высшего уровня.',
    ],
    tower: (d, p) =>
      `Байтерек вырастет, когда откроешь ещё ${d} ${pluralRu(d, 'район', 'района', 'районов')} или наберёшь ещё ${p} ${pluralRu(p, 'балл', 'балла', 'баллов')}.`,
    towerTop: 'Байтерек вырос до высшего уровня.',
    find: 'Чем построить этот район',
    findEmpty: 'Сейчас в афише нет событий для этого района.',
    findAll: 'Открыть афишу',
    until: (date) => `заявки до ${date}`,
    mine: 'Мои достижения',
    mineEmpty: 'Здесь появятся твои достижения из этого района.',
    verified: (points) => `подтверждено, +${points}`,
    personal: 'твоя отметка',

    start: 'Начало пути',
    startHint: 'Город ещё пустой',
    play: 'Смотреть',
    pause: 'Пауза',
    again: 'Смотреть сначала',
    position: 'Шаг истории',

    sites: ['Академия', 'Обсерватория', 'Технопарк', 'Дворец искусств', 'Стадион', 'Оранжерея', 'Парк дружбы', 'Байтерек'],
    topics: ['Олимпиады и учёба', 'Наука', 'Технологии', 'Творчество', 'Спорт', 'Экология', 'Волонтёрство', 'Весь город'],
  },
  kk: {
    title: 'Менің қалам',
    back: '«Менің жолым» бетіне оралу',
    loading: 'Қала салынып жатыр…',
    error: 'Қала жүктелмеді. Интернетті тексеріп, қайталап көр.',
    retry: 'Қайталап көру',
    unavailable: 'Бұл құрылғыда 3D ашылмады. Аудандар мен жетістіктерің төменде.',
    canvas: 'Үшөлшемді қала. Барлық аудан «Аудандар» тізімінде бар',
    gestureTouch: 'Қаланы саусақпен бұр, екі саусақпен жақындат. Ауданды көру үшін ғимаратты бас',
    gestureMouse: 'Қаланы тінтуірмен бұр, дөңгелекпен жақындат. Ауданды көру үшін ғимаратты бас',
    gotIt: 'Түсінікті',

    districts: 'Аудандар',
    allDistricts: 'Барлық аудан',
    history: 'Қала тарихы',
    historyShort: 'Тарихы',
    future: 'Болашақ қаласы',
    futureShort: 'Болашақ',
    futureTip: 'Барлық ғимарат үшінші деңгейге жеткенде қала осындай болады',
    futureBack: 'Қалама оралу',
    submit: 'Жетістік қосу',
    submitShort: 'Қосу',

    opened: (n) => `7 ауданның ${n}-і`,
    openedShort: 'аудан',
    awards: () => 'жетістік',
    visits: () => 'қатысу',
    points: (n) => `${n} балл`,
    pending: 'тексерілуде',

    day: 'Күндізге ауыстыру',
    night: 'Түнге ауыстыру',
    names: 'Ғимарат атаулары',
    photo: 'Қаланы суретке түсіру',
    photoSaved: 'Сурет сақталды',
    photoFailed: 'Сурет түсірілмеді. Қайталап көр',
    zoomIn: 'Жақындату',
    zoomOut: 'Алыстату',
    whole: 'Бүкіл қаланы көрсету',
    rotate: 'Қаланы айналдыру',
    close: 'Жабу',
    previous: 'Алдыңғы аудан',
    next: 'Келесі аудан',
    expand: 'Толық ашу',

    first: 'Алғашқы ғимаратты қалай салуға болады',
    firstHint: 'Мақтау қағазын, фотоны немесе нәтижеге сілтемені қос. Тексерілген соң осында ғимарат бой көтереді.',
    level: (n) => `3 деңгейдің ${n}-і`,
    grow: [
      'Бір расталған жетістік болса, осында ғимарат бой көтереді.',
      'Тағы бір расталған жетістік ғимаратты екінші деңгейге көтереді.',
      'Тағы бір расталған жетістік ғимаратты үшінші деңгейге көтереді.',
      'Ғимарат ең жоғары деңгейге жетті.',
    ],
    tower: (d, p) => `Тағы ${d} аудан ашсаң немесе тағы ${p} балл жинасаң, Бәйтерек биіктейді.`,
    towerTop: 'Бәйтерек ең жоғары деңгейге жетті.',
    find: 'Бұл ауданды немен салуға болады',
    findEmpty: 'Афишада бұл ауданға арналған іс-шара әзірге жоқ.',
    findAll: 'Афишаны ашу',
    until: (date) => `өтінім ${kkUntil(date)}`,
    mine: 'Менің жетістіктерім',
    mineEmpty: 'Осы ауданға қатысты жетістіктерің осында шығады.',
    verified: (points) => `расталды, +${points}`,
    personal: 'өз белгің',

    start: 'Жолдың басы',
    startHint: 'Қала әзірге бос',
    play: 'Көру',
    pause: 'Кідірту',
    again: 'Басынан көру',
    position: 'Тарих қадамы',

    sites: ['Академия', 'Обсерватория', 'Технопарк', 'Өнер сарайы', 'Стадион', 'Жылыжай', 'Достық саябағы', 'Бәйтерек'],
    topics: ['Олимпиадалар мен оқу', 'Ғылым', 'Технология', 'Шығармашылық', 'Спорт', 'Экология', 'Еріктілік', 'Бүкіл қала'],
  },
  en: {
    title: 'My city',
    back: 'Back to My path',
    loading: 'Building your city…',
    error: 'Your city did not load. Check your internet and try again.',
    retry: 'Try again',
    unavailable: '3D did not start on this device. Your districts and achievements are below.',
    canvas: 'Three-dimensional city. Every district is also in the Districts list',
    gestureTouch: 'Turn the city with one finger, zoom with two. Tap a building to look inside its district',
    gestureMouse: 'Drag to turn the city, scroll to zoom. Click a building to look inside its district',
    gotIt: 'Got it',

    districts: 'Districts',
    allDistricts: 'All districts',
    history: 'City history',
    historyShort: 'History',
    future: 'City of the future',
    futureShort: 'Future',
    futureTip: 'This is your city once every building reaches level three',
    futureBack: 'Back to my city',
    submit: 'Add an achievement',
    submitShort: 'Add',

    opened: (n) => `${n} of 7 districts`,
    openedShort: 'districts',
    awards: (n) => pluralEn(n, 'achievement', 'achievements'),
    visits: (n) => pluralEn(n, 'event attended', 'events attended'),
    points: (n) => `${n} ${pluralEn(n, 'point', 'points')}`,
    pending: 'under review',

    day: 'Switch to day',
    night: 'Switch to night',
    names: 'Building names',
    photo: 'Take a picture',
    photoSaved: 'Picture saved',
    photoFailed: 'The picture did not work. Try again',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    whole: 'Show the whole city',
    rotate: 'Rotate the city',
    close: 'Close',
    previous: 'Previous district',
    next: 'Next district',
    expand: 'Expand',

    first: 'How to raise your first building',
    firstHint: 'Add a certificate, a photo or a link to your result. Once it is approved, a building appears here.',
    level: (n) => `Level ${n} of 3`,
    grow: [
      'One approved achievement raises a building here.',
      'One more approved achievement takes the building to level two.',
      'One more approved achievement takes the building to level three.',
      'The building has reached its highest level.',
    ],
    tower: (d, p) => `Baiterek grows when you open ${d} more ${pluralEn(d, 'district', 'districts')} or earn ${p} more ${pluralEn(p, 'point', 'points')}.`,
    towerTop: 'Baiterek has reached its highest level.',
    find: 'What builds this district',
    findEmpty: 'There are no events for this district right now.',
    findAll: 'Open all events',
    until: (date) => `apply by ${date}`,
    mine: 'My achievements',
    mineEmpty: 'Your achievements from this district will appear here.',
    verified: (points) => `approved, +${points}`,
    personal: 'marked by you',

    start: 'The beginning',
    startHint: 'The city is still empty',
    play: 'Play',
    pause: 'Pause',
    again: 'Play from the start',
    position: 'Step in the history',

    sites: ['Academy', 'Observatory', 'Tech park', 'Palace of Arts', 'Stadium', 'Greenhouse', 'Friendship Park', 'Baiterek'],
    topics: ['Olympiads and study', 'Science', 'Technology', 'Arts', 'Sport', 'Environment', 'Volunteering', 'Whole city'],
  },
};
