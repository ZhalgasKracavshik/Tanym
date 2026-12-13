/**
 * Живой градиентный фон для «визиток» (школа, профиль). Кладётся в
 * контейнер с `relative isolate overflow-hidden`: слой стоит на z-index -1
 * внутри его контекста наложения, содержимое остаётся поверх.
 * Стили — .aj-aurora в globals.css.
 */
export function Aurora({ variant = 'ember' }: { variant?: 'ember' | 'dusk' }) {
  return (
    <div aria-hidden className="aj-aurora" data-variant={variant}>
      <i />
      <i />
      <i />
      <span className="t-grain absolute inset-0" />
    </div>
  );
}
