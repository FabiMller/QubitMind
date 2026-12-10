import { useLayoutEffect, useMemo, useRef, useState, type TouchEvent as ReactTouchEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CardBlock } from '../../types/models';
import { cn } from '../../utils/cn';
import { BlockRenderer } from './CardSideRenderer';
import { codeBlocks } from '../../utils/codeRanges';

/** Textblock in Absätze teilen (Leerzeilen außerhalb von $$…$$ und Code-Blöcken) */
function splitParagraphs(b: CardBlock): CardBlock[] {
  if (b.type !== 'text' || !/\n[ \t]*\n/.test(b.content)) return [b];
  const parts: string[] = [];
  let cur: string[] = [];
  let fenced = false;
  for (const line of b.content.split('\n')) {
    // $$ bzw. ``` öffnen/schließen einen Bereich, der nicht geteilt wird
    const toggles = (line.match(/\$\$/g)?.length ?? 0) + (line.trim().startsWith('```') ? 1 : 0);
    if (!fenced && !line.trim() && cur.length) {
      parts.push(cur.join('\n'));
      cur = [];
      continue;
    }
    cur.push(line);
    if (toggles % 2 === 1) fenced = !fenced;
  }
  if (cur.join('').trim()) parts.push(cur.join('\n'));
  return parts.length > 1 ? parts.map((content, i) => ({ ...b, id: `${b.id}~${i}`, content })) : [b];
}

/**
 * Codeblöcke mit mehr als `maxLines` Zeilen in mehrere Blöcke teilen, damit sie auf Slides umbrechen
 * (Text davor/danach wird zu eigenen Teilen).
 */
function splitLongCode(b: CardBlock, maxLines: number): CardBlock[] {
  if (b.type !== 'text' || maxLines < 1) return [b];
  const parts: string[] = [];
  let last = 0;
  for (const cb of codeBlocks(b.content)) {
    const lines = cb.code.split('\n');
    if (lines.length <= maxLines) continue;
    let fence = 0;
    while (b.content[cb.start + fence] === '`') fence++;
    const f = '`'.repeat(fence);
    parts.push(b.content.slice(last, cb.start));
    // Möglichst gleich lange Stücke statt eines kurzen Rests
    const n = Math.ceil(lines.length / maxLines);
    const size = Math.ceil(lines.length / n);
    for (let i = 0; i < lines.length; i += size) parts.push(`${f}${cb.lang}\n${lines.slice(i, i + size).join('\n')}\n${f}`);
    last = cb.end;
  }
  if (!parts.length) return [b];
  parts.push(b.content.slice(last));
  return parts.filter((t) => t.trim()).map((content, i) => ({ ...b, id: `${b.id}#${i}`, content }));
}

/** Abstand zwischen Blöcken (entspricht space-y-4) */
const GAP = 16;
/** Ab dieser waagrechten Wischstrecke (px) wird geblättert */
const SWIPE = 40;

/**
 * Inhalt einer Kartenseite in fester Höhe, bei Bedarf auf mehrere Slides verteilt:
 * - manuell: Seitenumbruch-Blöcke (Editor „Umbruch“, Import `---`)
 * - automatisch: passen die Blöcke nicht in die Höhe, beginnt an der Blockgrenze eine neue Slide
 * Ein einzelner Block, der allein nicht passt, scrollt innerhalb der Slide.
 * Blättern über Punkte/Pfeile unten oder durch Wischen.
 */
export function PagedCardSide({
  blocks,
  className,
  centered,
  maxPlotHeight = 320,
}: {
  blocks: CardBlock[];
  /** Klassen für den Inhalt (z. B. Schriftgröße über [&_.card-content]) */
  className?: string;
  /** Kurzer Text: mittig ausrichten */
  centered?: boolean;
  maxPlotHeight?: number;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const [heights, setHeights] = useState<number[]>([]);
  const [page, setPage] = useState(0);
  // Zeilenhöhe und Rahmen (Sprache, Innenabstand, Scrollleiste) von Codeblöcken – für die Aufteilung
  const [codeMetrics, setCodeMetrics] = useState<{ line: number; frame: number } | null>(null);
  const maxCodeLines = codeMetrics && height > 0 ? Math.max(3, Math.floor((height - codeMetrics.frame - 4) / codeMetrics.line)) : 0;

  // Abschnitte zwischen manuellen Umbrüchen (Indizes in `content`).
  // Lange Texte werden an Absätzen (Leerzeilen) geteilt, damit auch sie auf Slides umbrechen können.
  const { content, sections } = useMemo(() => {
    const content: CardBlock[] = [];
    const sections: number[][] = [[]];
    for (const b of blocks) {
      if (b.type === 'break') {
        if (sections[sections.length - 1].length) sections.push([]);
        continue;
      }
      for (const para of splitParagraphs(b)) {
        for (const part of splitLongCode(para, maxCodeLines)) {
          sections[sections.length - 1].push(content.length);
          content.push(part);
        }
      }
    }
    if (!sections[sections.length - 1].length && sections.length > 1) sections.pop();
    return { content, sections };
  }, [blocks, maxCodeLines]);

  const plotHeight = height > 0 ? Math.max(180, Math.min(maxPlotHeight, height - 8)) : maxPlotHeight;

  // Verfügbare Höhe und Höhen der einzelnen Blöcke messen (Bilder laden nach → ResizeObserver)
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    const ms = measureRef.current;
    if (!vp || !ms) return;
    const measure = () => {
      setHeight(vp.clientHeight);
      const hs = Array.from(ms.children).map((c) => (c as HTMLElement).offsetHeight);
      setHeights((prev) => (prev.length === hs.length && prev.every((h, i) => h === hs[i]) ? prev : hs));
      let metrics: { line: number; frame: number } | null = null;
      for (const el of Array.from(ms.querySelectorAll<HTMLElement>('.code-block'))) {
        const code = el.querySelector<HTMLElement>('pre code');
        const line = code ? parseFloat(getComputedStyle(code).lineHeight) : NaN;
        if (!code || !(line > 0)) continue;
        const frame = el.offsetHeight - (code.textContent ?? '').split('\n').length * line;
        if (!metrics || frame > metrics.frame) metrics = { line, frame };
      }
      if (metrics) setCodeMetrics((prev) => (prev && prev.line === metrics!.line && prev.frame === metrics!.frame ? prev : metrics));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    Array.from(ms.children).forEach((c) => ro.observe(c));
    return () => ro.disconnect();
  }, [content, plotHeight]);

  // Slides: je Abschnitt so viele Blöcke, wie in die Höhe passen
  const pages = useMemo(() => {
    const out: number[][] = [];
    for (const section of sections) {
      let cur: number[] = [];
      let used = 0;
      for (const i of section) {
        const h = heights[i] ?? 0;
        if (cur.length && height > 0 && used + GAP + h > height) {
          out.push(cur);
          cur = [];
          used = 0;
        }
        used += (cur.length ? GAP : 0) + h;
        cur.push(i);
      }
      if (cur.length) out.push(cur);
    }
    return out.length ? out : [[]];
  }, [sections, heights, height]);

  const count = pages.length;
  const current = Math.min(page, count - 1);
  const go = (dir: -1 | 1) => setPage(Math.max(0, Math.min(count - 1, current + dir)));

  // Wischen (nicht auf Plots – dort wird verschoben)
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const onTouchStart = (e: ReactTouchEvent) => {
    const t = e.touches[0];
    touch.current = (e.target as HTMLElement).closest('svg, pre') || count < 2 ? null : { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: ReactTouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) {
      swiped.current = true;
      window.setTimeout(() => (swiped.current = false), 400);
      go(dx < 0 ? 1 : -1);
    }
  };

  if (content.length === 0) {
    return (
      <div ref={viewportRef} className="flex min-h-0 flex-1 items-center justify-center">
        <div ref={measureRef} hidden />
        <p className="text-[0.8125rem] italic text-muted">Leer</p>
      </div>
    );
  }

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      // Nach einem Wisch kein Umdrehen der Karte
      onClickCapture={(e) => {
        if (swiped.current) e.stopPropagation();
      }}
    >
      {/* Messebene: alle Blöcke in voller Breite, unsichtbar */}
      <div
        ref={measureRef}
        aria-hidden
        className={cn('pointer-events-none invisible absolute inset-x-0 top-0 -z-10', className)}
        style={{ ['--page-h' as string]: `${height || 9999}px` }}
      >
        {content.map((b) => (
          <div key={b.id} className="[&_img]:max-h-[min(26.25rem,calc(var(--page-h)-8px))]">
            <BlockRenderer block={b} plotHeight={plotHeight} />
          </div>
        ))}
      </div>

      <div
        ref={viewportRef}
        className={cn(
          'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain scrollbar-thin',
          pages[current].length && (heights[pages[current][0]] ?? 0) <= height && 'justify-center',
          centered && 'items-center text-center',
          className,
        )}
        style={{ ['--page-h' as string]: `${height || 9999}px` }}
      >
        <div key={current} className="w-full space-y-4 animate-fade-in">
          {pages[current].map((i) => (
            <div key={content[i].id} className="[&_img]:max-h-[min(26.25rem,calc(var(--page-h)-8px))]">
              <BlockRenderer block={content[i]} plotHeight={plotHeight} />
            </div>
          ))}
        </div>
      </div>

      {count > 1 && (
        <div data-no-flip className="mt-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => go(-1)}
            disabled={current === 0}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink disabled:opacity-30"
            aria-label="Vorherige Slide"
          >
            <ChevronLeft size={17} />
          </button>
          <div className="flex items-center gap-1.5" aria-label={`Slide ${current + 1} von ${count}`}>
            {pages.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPage(i)}
                className={cn('h-1.5 rounded-full transition-all', i === current ? 'w-4 bg-ink/70' : 'w-1.5 bg-ink/20 hover:bg-ink/40')}
                aria-label={`Slide ${i + 1}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => go(1)}
            disabled={current === count - 1}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink disabled:opacity-30"
            aria-label="Nächste Slide"
          >
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
