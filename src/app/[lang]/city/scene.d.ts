export interface CityView {
  /** Поворот вокруг вертикали, радианы. */
  angle?: number;
  /** Наклон камеры, радианы. */
  incline?: number;
  zoom?: number;
  /** Вместо `zoom` — сколько пикселей в единице города: масштаб не зависит от холста. */
  unit?: number;
  /** Точка, на которую смотрит камера. */
  aim?: [number, number, number];
  /** Вместо точки — участок: камера встаёт на середину его здания. */
  site?: number;
  /** Вместе с `site`: окно в пикселях, в которое здание с газоном помещается целиком. */
  fit?: [number, number];
  /** Где на холсте стоит эта точка: доли ширины и высоты, по умолчанию середина. */
  place?: [number, number];
  /** Насколько город сам покачивается туда и обратно, радианы. */
  swing?: number;
  /** Подписи не поднимаются выше этой линии холста, пиксели: над ней заголовок. */
  pinTop?: number;
}

export interface CityScene {
  /** `animate` — участок или участки, которые вырастут на глазах, по очереди. */
  update(tiers: number[], animate?: number | number[]): void;
  /**
   * Построить здание заново. `sink` — сколько секунд оно сначала уходит в землю,
   * `hop` — только подпрыгнуть, `after` — задержка в секундах.
   */
  raise(index: number, how?: { hop?: boolean; sink?: number; after?: number }): void;
  /** Участок или -1 для всего города; `beside` — рядом открыт список районов. */
  select(index: number, beside?: boolean): void;
  scale(factor: number): void;
  spin(enabled: boolean): void;
  night(enabled: boolean, instant?: boolean): void;
  look(view: CityView, instant?: boolean): void;
  run(enabled: boolean): void;
  /** Снимок того, что сейчас на экране; null — браузер не смог. */
  snapshot(): Promise<Blob | null>;
  dispose(): void;
}

/** Грузит модели и запускает город; отказ промиса — нет сети или WebGL 2. */
export function createScene(
  canvas: HTMLCanvasElement,
  onSelect: (index: number) => void,
  pins: (HTMLButtonElement | null)[],
  /** 'slow' — видеокарта не тянет даже самый грубый кадр; пусто — город отобрали или рисование упало. */
  onFailure: (why?: 'slow') => void,
  onStop: () => void,
  options?: {
    /** Город внутри страницы: держит ракурс `view`, колесо и второй палец не трогает. */
    ambient?: boolean;
    /** Вместе с `ambient`: город можно вращать вбок и нажимать на здания. */
    turn?: boolean;
    /** Кадров в секунду, пока камера стоит. */
    fps?: number;
    view?: CityView;
    onHover?: (index: number) => void;
    /** Камеру увели от общего вида или вернули обратно. */
    onMoved?: (moved: boolean) => void;
    tiers?: number[];
  },
): Promise<CityScene>;
