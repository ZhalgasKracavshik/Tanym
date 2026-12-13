import { notFound } from 'next/navigation';

/** Любой неизвестный адрес внутри языка — обычная страница 404 этого языка. */
export default function CatchAll() {
  notFound();
}
