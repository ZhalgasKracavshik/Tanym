'use client';

/**
 * Черновик: место, где можно расписать решение от руки.
 *
 * Математику и физику не решают в голове: человек чертит, переносит
 * слагаемые, рисует треугольник. Без черновика ученик либо идёт за
 * тетрадью (и не возвращается), либо считает в уме и ошибается.
 *
 * Свёрнут по умолчанию: нужен он не всем и не на каждом задании.
 *
 * Штрихи хранятся списком точек, а не картинкой: список занимает копейки,
 * переживает изменение размера окна и смену темы (перерисовываем из него
 * же) и делает отмену одной строкой. Клетка — фон листа, поэтому ластик
 * её не стирает.
 *
 * Новое задание — новый лист: вызывающий меняет key, а не чистит его
 * отсюда.
 */

import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Dict } from '@/lib/i18n';
import { useStore } from './StoreProvider';
import { Button, IconButton } from './ui';
import { Icon } from './Icon';
import { Segmented } from './ui/Segmented';

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  points: Point[];
  erase: boolean;
}

const TEXT: Dict<{ open: string; hide: string; tool: string; pen: string; eraser: string; undo: string; clear: string; hint: string; sheet: string }> = {
  ru: { open: 'Черновик', hide: 'Свернуть', tool: 'Чем писать', pen: 'Ручка', eraser: 'Ластик', undo: 'Отменить', clear: 'Очистить', hint: 'Черновик виден только тебе и никуда не отправляется.', sheet: 'Лист для черновика' },
  kk: { open: 'Жобалама', hide: 'Жию', tool: 'Немен жазасың', pen: 'Қалам', eraser: 'Өшіргіш', undo: 'Болдырмау', clear: 'Тазарту', hint: 'Жобаламаны тек өзің көресің, ол еш жерге жіберілмейді.', sheet: 'Жобалама парағы' },
  en: { open: 'Scratchpad', hide: 'Hide', tool: 'Tool', pen: 'Pen', eraser: 'Eraser', undo: 'Undo', clear: 'Clear', hint: 'Only you can see the scratchpad, it is not sent anywhere.', sheet: 'Scratchpad sheet' },
};

const PEN_WIDTH = 2.6;
const ERASER_WIDTH = 22;

/** Одна плавная линия через середины отрезков: без углов на поворотах. */
function trace(context: CanvasRenderingContext2D, { points, erase }: Stroke, ink: string) {
  if (points.length === 0) return;
  context.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
  context.strokeStyle = ink;
  context.lineWidth = erase ? ERASER_WIDTH : PEN_WIDTH;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  // Точка тоже штрих: иначе одиночное касание не оставляло бы следа.
  if (points.length === 1) context.lineTo(points[0].x + 0.1, points[0].y);
  for (let i = 1; i < points.length - 1; i += 1) {
    const next = points[i + 1];
    context.quadraticCurveTo(points[i].x, points[i].y, (points[i].x + next.x) / 2, (points[i].y + next.y) / 2);
  }
  const last = points[points.length - 1];
  if (points.length > 1) context.lineTo(last.x, last.y);
  context.stroke();
  context.globalCompositeOperation = 'source-over';
}

export function Scratchpad({
  open: controlled,
  onOpenChange,
}: {
  /** Без него черновик открывается своей кнопкой, с ним — чужой. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const { state } = useStore();
  const t = TEXT[state.language];

  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const setOpen = (next: boolean) => {
    setOwn(next);
    onOpenChange?.(next);
  };
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [strokes, setStrokes] = useState<Stroke[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef<Stroke | null>(null);
  /** Лист до начала штриха: на каждое движение пальца рисуется только новый штрих, а не все. */
  const before = useRef<HTMLCanvasElement | null>(null);

  const repaint = useCallback((all: Stroke[]) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    // Точки устройства, а не CSS: иначе линия на экране телефона размыта.
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    // Цвет чернил берётся у темы: на тёмном листе пишут светлым.
    const ink = getComputedStyle(canvas).color;
    for (const stroke of all) trace(context, stroke, ink);
  }, []);

  // Размер окна и тема меняются: полотно теряет картинку, рисуем её заново.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!open || !canvas) return;
    const paint = () => repaint(drawing.current ? [...strokes, drawing.current] : strokes);
    paint();
    const size = new ResizeObserver(paint);
    size.observe(canvas);
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      size.disconnect();
      theme.disconnect();
    };
  }, [open, strokes, repaint]);

  function pointsOf(event: PointerEvent<HTMLCanvasElement>): Point[] {
    const rect = event.currentTarget.getBoundingClientRect();
    // Между кадрами палец проходит несколько точек: с ними линия не ломается.
    const moves = event.nativeEvent.getCoalescedEvents?.() ?? [];
    return (moves.length ? moves : [event.nativeEvent]).map((move) => ({ x: move.clientX - rect.left, y: move.clientY - rect.top }));
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return;
    // Захват указателя: иначе штрих обрывается, стоит увести палец за край.
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = { points: pointsOf(event), erase: tool === 'eraser' };
    before.current = Object.assign(document.createElement('canvas'), { width: event.currentTarget.width, height: event.currentTarget.height });
    before.current.getContext('2d')?.drawImage(event.currentTarget, 0, 0);
    paintStroke(event.currentTarget, drawing.current);
  }

  function paintStroke(canvas: HTMLCanvasElement, stroke: Stroke) {
    const context = canvas.getContext('2d');
    if (!context || !before.current) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(before.current, 0, 0);
    const ratio = window.devicePixelRatio || 1;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    trace(context, stroke, getComputedStyle(canvas).color);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const stroke = drawing.current;
    if (!stroke) return;
    stroke.points.push(...pointsOf(event));
    paintStroke(event.currentTarget, stroke);
  }

  function end() {
    const stroke = drawing.current;
    drawing.current = null;
    if (stroke) setStrokes((current) => [...current, stroke]);
  }

  if (!open) {
    if (controlled !== undefined) return null;
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Icon name="pencil" size={17} />
        {t.open}
      </Button>
    );
  }

  const empty = strokes.length === 0;
  return (
    <section aria-label={t.open} className="aj-rise rounded-[28px] bg-surface p-3 sm:p-4">
      <div className="flex items-center gap-1">
        <Segmented
          size="sm"
          tone="soft"
          label={t.tool}
          value={tool}
          onChange={setTool}
          options={[
            { value: 'pen', label: t.pen, icon: 'pencil' },
            { value: 'eraser', label: t.eraser },
          ]}
        />
        <span className="ml-auto flex">
          <IconButton icon="undo" label={t.undo} disabled={empty} onClick={() => setStrokes((current) => current.slice(0, -1))} />
          <IconButton icon="trash" label={t.clear} disabled={empty} onClick={() => setStrokes([])} />
          <IconButton icon="close" label={t.hide} data-tip-align="end" onClick={() => setOpen(false)} />
        </span>
      </div>
      {/* touch-none обязателен: без него касание листа прокручивает страницу вместо того, чтобы рисовать. */}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={t.sheet}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className={`aj-paper mt-3 h-72 w-full touch-none rounded-[18px] text-ink sm:h-80 ${tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'}`}
      />
      <p className="px-1 pt-2.5 text-[14px] leading-snug text-ink-3">{t.hint}</p>
    </section>
  );
}
