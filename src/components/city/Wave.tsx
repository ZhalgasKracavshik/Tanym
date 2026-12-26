/** Волна на нижнем краю картинки моря. Цвет задаёт родитель (currentColor). */

// Рисунок повторяется каждые 720 единиц, поэтому сдвиг на половину незаметен.
const PATH =
  'M0 30C120 4 240 4 360 30S600 56 720 30S960 4 1080 30S1320 56 1440 30S1680 4 1800 30S2040 56 2160 30S2400 4 2520 30S2760 56 2880 30V60H0Z';

export function Wave({ className = 'text-bg' }: { className?: string }) {
  return (
    <div aria-hidden className={`aj-wave ${className}`}>
      {[0, 1].map((layer) => (
        <svg key={layer} viewBox="0 0 2880 60" preserveAspectRatio="none">
          <path d={PATH} fill="currentColor" />
        </svg>
      ))}
    </div>
  );
}
