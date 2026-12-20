export interface CityScene {
  update(tiers: number[], animate?: number): void;
  select(index: number): void;
  scale(factor: number): void;
  spin(enabled: boolean): void;
  night(enabled: boolean): void;
  snapshot(): void;
  dispose(): void;
}

export function createScene(
  canvas: HTMLCanvasElement,
  onSelect: (index: number) => void,
  pins: (HTMLButtonElement | null)[],
  onFailure: () => void,
  onStop: () => void,
): CityScene;
