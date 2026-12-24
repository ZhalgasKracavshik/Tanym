import type { Dict } from '@/lib/i18n';

/** Коды ответа /api/city/submissions. */
export type SubmitError = 'invalid' | 'too_large' | 'invalid_file' | 'duplicate' | 'limit' | 'unauthorized' | 'failed';

interface SubmitText {
  heading: string;
  intro: string;
  /** Пришли со страницы события: часть формы уже заполнена. */
  fromEvent: string;
  historyIntro: string;
  add: string;
  form: string;
  history: string;

  about: string;
  title: string;
  example: string;
  titleError: string;
  category: string;
  categoryError: string;
  date: string;
  dateError: string;
  level: string;
  levelError: string;
  place: string;
  placeError: string;
  organizer: string;
  organizerExample: string;
  description: string;
  descriptionExample: string;

  proof: string;
  proofHint: string;
  file: string;
  formats: string;
  url: string;
  urlHint: string;
  urlError: string;
  missing: string;
  privacy: string;
  submit: string;
  resend: string;

  reward: string;
  rewardEmpty: string;
  rewardWait: string;
  after: string;

  success: string;
  sent: string;
  more: string;
  toCity: string;

  emptyTitle: string;
  emptyText: string;
  pending: string;
  approved: string;
  rejected: string;
  note: string;
  fix: string;
  resubmit: string;
  resubmitText: string;
  cancel: string;

  loadError: string;
  errors: Record<SubmitError, string>;
}

export const labels: Dict<SubmitText> = {
  ru: {
    heading: 'Достижения',
    intro: 'Расскажи о результате и приложи подтверждение. Когда администратор его проверит, в городе вырастет здание.',
    fromEvent: 'Название, день и организатора взяли из афиши. Осталось выбрать уровень и результат и приложить подтверждение.',
    historyIntro: 'Сюда приходят ответы администратора. Подтверждённые достижения уже стоят в городе.',
    add: 'Добавить достижение',
    form: 'Новая заявка',
    history: 'Мои заявки',

    about: 'О достижении',
    title: 'Название',
    example: 'Олимпиада по математике',
    titleError: 'Нужно название, хотя бы 3 буквы',
    category: 'Направление',
    categoryError: 'Выбери направление: от него зависит, какое здание вырастет',
    date: 'Когда это было',
    dateError: 'Укажи дату',
    level: 'Уровень',
    levelError: 'Выбери уровень',
    place: 'Результат',
    placeError: 'Выбери результат',
    organizer: 'Кто проводил',
    organizerExample: 'Школа, центр, университет',
    description: 'Подробности',
    descriptionExample: 'Что было сложнее всего и какой была твоя роль',

    proof: 'Подтверждение',
    proofHint: 'Нужен файл или ссылка. Подойдёт грамота, диплом, сертификат, фото с награждения или страница с итогами.',
    file: 'Файл',
    formats: 'PDF до 4 МБ или фото. Большое фото уменьшим сами',
    url: 'Ссылка',
    urlHint: 'На итоги, проект или видео',
    urlError: 'Нужна полная ссылка, которая начинается с https://',
    missing: 'Приложи файл или добавь ссылку ниже',
    privacy: 'Подтверждение увидят только ты и администратор. Закрой на фото ИИН и адрес. Удостоверение личности прикладывать не нужно.',
    submit: 'Отправить на проверку',
    resend: 'Отправить снова',

    reward: 'Что вырастет в городе',
    rewardEmpty: 'Выбери направление, и здесь появится твоё здание',
    rewardWait: 'Баллы зависят от уровня и результата',
    after: 'Вырастет, когда администратор подтвердит результат',

    success: 'Заявка отправлена',
    sent: 'Администратор проверит её, и ответ появится в «Моих заявках». Когда достижение подтвердят, здание вырастет.',
    more: 'Добавить ещё',
    toCity: 'Открыть город',

    emptyTitle: 'Заявок пока нет',
    emptyText: 'Отправь первое достижение, и здесь появится ответ администратора.',
    pending: 'На проверке',
    approved: 'Подтверждено',
    rejected: 'Отклонено',
    note: 'Комментарий администратора',
    fix: 'Исправить',
    resubmit: 'Исправить заявку',
    resubmitText: 'Поправь то, что указал администратор, и отправь снова. Файл нужно приложить заново.',
    cancel: 'Отмена',

    loadError: 'Заявки не загрузились',
    errors: {
      invalid: 'Проверь название, дату и подтверждение',
      too_large: 'Файл больше 4 МБ. Выбери поменьше или добавь ссылку',
      invalid_file: 'Файл не открылся. Подойдёт PDF, JPG, PNG или WebP',
      duplicate: 'Такое достижение уже отправлено',
      limit: 'Слишком много заявок на проверке. Дождись ответа и попробуй снова',
      unauthorized: 'Сеанс завершился. Войди в аккаунт ученика ещё раз',
      failed: 'Заявка не отправилась. Проверь интернет и попробуй ещё раз',
    },
  },
  kk: {
    heading: 'Жетістіктер',
    intro: 'Нәтижең туралы жазып, растайтын материал қос. Әкімші тексергеннен кейін қалада ғимарат өседі.',
    fromEvent: 'Атауын, күнін және ұйымдастырушыны афишадан алдық. Деңгей мен нәтижені таңдап, растайтын материалды қосу қалды.',
    historyIntro: 'Әкімшінің жауаптары осында келеді. Расталған жетістіктер қалада тұр.',
    add: 'Жетістік қосу',
    form: 'Жаңа өтінім',
    history: 'Өтінімдерім',

    about: 'Жетістік туралы',
    title: 'Атауы',
    example: 'Математика олимпиадасы',
    titleError: 'Атауын жаз, кемінде 3 әріп',
    category: 'Бағыт',
    categoryError: 'Бағытты таңда: қай ғимарат өсетіні соған байланысты',
    date: 'Қашан болды',
    dateError: 'Күнін көрсет',
    level: 'Деңгейі',
    levelError: 'Деңгейін таңда',
    place: 'Нәтиже',
    placeError: 'Нәтижені таңда',
    organizer: 'Кім өткізді',
    organizerExample: 'Мектеп, орталық, университет',
    description: 'Толығырақ',
    descriptionExample: 'Не қиын болды және сенің рөлің қандай болды',

    proof: 'Растайтын материал',
    proofHint: 'Файл немесе сілтеме керек. Мақтау қағазы, диплом, сертификат, марапаттау фотосы немесе қорытынды жарияланған бет жарайды.',
    file: 'Файл',
    formats: '4 МБ-қа дейінгі PDF немесе фото. Үлкен фотоны өзіміз кішірейтеміз',
    url: 'Сілтеме',
    urlHint: 'Қорытындыға, жобаға немесе бейнеге',
    urlError: 'https:// деп басталатын толық сілтеме керек',
    missing: 'Файл тірке немесе төменге сілтеме қос',
    privacy: 'Материалды тек сен және әкімші көреді. Фотодағы ЖСН мен мекенжайды жауып қой. Жеке куәлік тіркеудің қажеті жоқ.',
    submit: 'Тексеруге жіберу',
    resend: 'Қайта жіберу',

    reward: 'Қалада не өседі',
    rewardEmpty: 'Бағытты таңда, сонда ғимаратың осында көрінеді',
    rewardWait: 'Балл деңгей мен нәтижеге байланысты',
    after: 'Әкімші нәтижені растағанда өседі',

    success: 'Өтінім жіберілді',
    sent: 'Әкімші оны тексереді, жауабы «Өтінімдерім» бөлімінде шығады. Жетістік расталғанда ғимарат өседі.',
    more: 'Тағы қосу',
    toCity: 'Қаланы ашу',

    emptyTitle: 'Әзірге өтінім жоқ',
    emptyText: 'Алғашқы жетістігіңді жібер, әкімшінің жауабы осында шығады.',
    pending: 'Тексерілуде',
    approved: 'Расталды',
    rejected: 'Қабылданбады',
    note: 'Әкімшінің пікірі',
    fix: 'Түзету',
    resubmit: 'Өтінімді түзету',
    resubmitText: 'Әкімші көрсеткенін түзетіп, қайта жібер. Файлды қайта тіркеу керек.',
    cancel: 'Бас тарту',

    loadError: 'Өтінімдер жүктелмеді',
    errors: {
      invalid: 'Атауын, күнін және растайтын материалды тексер',
      too_large: 'Файл 4 МБ-тан үлкен. Кішірегін таңда немесе сілтеме қос',
      invalid_file: 'Файл ашылмады. PDF, JPG, PNG немесе WebP жарайды',
      duplicate: 'Бұл жетістік бұрын жіберілген',
      limit: 'Тексерудегі өтінім тым көп. Жауабын күтіп, қайталап көр',
      unauthorized: 'Сеанс аяқталды. Оқушы аккаунтына қайта кір',
      failed: 'Өтінім жіберілмеді. Интернетті тексеріп, қайталап көр',
    },
  },
  en: {
    heading: 'Achievements',
    intro: 'Tell us about the result and attach proof. Once an administrator checks it, a building grows in your city.',
    fromEvent: 'The title, the day and the organiser come from the event. Just pick the level and the result and attach a proof.',
    historyIntro: 'The administrator’s answers arrive here. Confirmed achievements already stand in your city.',
    add: 'Add an achievement',
    form: 'New submission',
    history: 'My submissions',

    about: 'About the achievement',
    title: 'Title',
    example: 'Mathematics olympiad',
    titleError: 'A title is needed, at least 3 letters',
    category: 'Area',
    categoryError: 'Choose an area: it decides which building grows',
    date: 'When it happened',
    dateError: 'Add the date',
    level: 'Level',
    levelError: 'Choose a level',
    place: 'Result',
    placeError: 'Choose a result',
    organizer: 'Who ran it',
    organizerExample: 'A school, a centre, a university',
    description: 'Details',
    descriptionExample: 'What was the hardest part and what was your role',

    proof: 'Proof',
    proofHint: 'A file or a link is needed. A certificate, a diploma, a photo from the award ceremony or a page with the results will do.',
    file: 'File',
    formats: 'PDF up to 4 MB or a photo. We shrink large photos for you',
    url: 'Link',
    urlHint: 'To the results, a project or a video',
    urlError: 'A full link starting with https:// is needed',
    missing: 'Attach a file or add a link below',
    privacy: 'Only you and the administrator see the proof. Cover your national ID number and address in the photo. No identity document is needed.',
    submit: 'Send for review',
    resend: 'Send again',

    reward: 'What grows in the city',
    rewardEmpty: 'Choose an area and your building appears here',
    rewardWait: 'Points depend on the level and the result',
    after: 'Grows once the administrator confirms the result',

    success: 'Submission sent',
    sent: 'An administrator will check it, and the answer appears in My submissions. The building grows once the achievement is confirmed.',
    more: 'Add another',
    toCity: 'Open the city',

    emptyTitle: 'No submissions yet',
    emptyText: 'Send your first achievement and the administrator’s answer appears here.',
    pending: 'In review',
    approved: 'Confirmed',
    rejected: 'Declined',
    note: 'Administrator’s comment',
    fix: 'Fix it',
    resubmit: 'Fix the submission',
    resubmitText: 'Correct what the administrator pointed out and send it again. The file has to be attached again.',
    cancel: 'Cancel',

    loadError: 'Submissions did not load',
    errors: {
      invalid: 'Check the title, the date and the proof',
      too_large: 'The file is over 4 MB. Choose a smaller one or add a link',
      invalid_file: 'The file did not open. PDF, JPG, PNG or WebP will do',
      duplicate: 'You have already sent this achievement',
      limit: 'Too many submissions in review. Wait for an answer and try again',
      unauthorized: 'Your session has ended. Log in to the student account again',
      failed: 'The submission was not sent. Check your connection and try again',
    },
  },
};
