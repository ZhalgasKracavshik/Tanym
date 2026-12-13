import { PageLoader } from '@/components/Loaders';

/**
 * Показывается сразу при переходе, пока сервер собирает новую страницу.
 * Меню остаётся на месте (loading.tsx вложен в корневой layout), меняется
 * только область страницы. Без этого файла экран «замирал» до готовности.
 */
export default function Loading() {
  return <PageLoader fill />;
}
