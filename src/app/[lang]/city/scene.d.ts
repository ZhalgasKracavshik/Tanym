export interface CityView {
  /** Поворот вокруг вертикали, радианы. */
  angle?: number;
  /** Наклон камеры, радианы. */
  incline?: number;
  zoom?: number;
  /** Точка, на которую смотрит камера. */
  aim?: [number, number, number];
}

export interface CityScene {
  update(tiers: number[], animate?: number): void;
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
  onFailure: () => void,
  onStop: () => void,
  options?: {
    ambient?: boolean;
    fps?: number;
    view?: CityView;
    onHover?: (index: number) => void;
    /** Камеру увели от общего вида или вернули обратно. */
    onMoved?: (moved: boolean) => void;
    tiers?: number[];
  },
): Promise<CityScene>;
