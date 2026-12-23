/**
 * Салют в честь важного шага: заявка подана, участие отмечено.
 *
 * Библиотека грузится только в этот момент. При «уменьшить движение» ничего
 * не происходит: о результате и так говорит текст.
 */
export async function celebrate(from?: Element | null) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = from?.getBoundingClientRect();
  const origin = box
    ? { x: (box.left + box.width / 2) / window.innerWidth, y: (box.top + box.height / 2) / window.innerHeight }
    : { x: 0.5, y: 0.6 };
  try {
    const { default: confetti } = await import('canvas-confetti');
    const colors = ['#ffb21c', '#ffd45e', '#1ba7bd', '#04707f', '#f28ab8'];
    void confetti({ particleCount: 70, spread: 75, startVelocity: 34, scalar: 0.95, ticks: 160, origin, colors, disableForReducedMotion: true });
  } catch {
    // Не загрузилось: праздник не обязателен.
  }
}
