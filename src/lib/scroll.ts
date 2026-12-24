/** Плавная прокрутка из кода. Кто просил систему убрать движение, попадает на место сразу. */
export const smooth = (): ScrollBehavior => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
