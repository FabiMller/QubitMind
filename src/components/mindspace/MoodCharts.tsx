import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { FEELINGS, accentAt } from './feelings';
import { feelingLabel, fmtScore, type Bucket, type DayPoint } from './moodStats';
import { cn } from '../../utils/cn';

/*
 * Diagramme für MindSpace › Verlauf.
 * Eine Serie je Diagramm → keine Legende; Linie/Spalten in der Hauptfarbe, Raster dezent,
 * Texte in Text-Farben (nie in der Datenfarbe). Hover zeigt Details.
 */

const MAX = FEELINGS.length - 1;
const LINE = 'var(--color-brand)';
const GRID = 'var(--color-border)';
const SURFACE = 'var(--color-surface)';

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
const longDateFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function Tooltip({ x, y, children, containerWidth }: { x: number; y: number; children: React.ReactNode; containerWidth: number }) {
  // Am Rand nicht abschneiden: links/rechts bündig statt mittig
  const align = x < 90 ? 'translate-x-0' : x > containerWidth - 90 ? '-translate-x-full' : '-translate-x-1/2';
  return (
    <div
      className={cn(
        'pointer-events-none absolute z-10 -translate-y-full whitespace-nowrap rounded-lg border border-line bg-card px-2.5 py-1.5 text-[0.75rem] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.5)]',
        align,
      )}
      style={{ left: x, top: y - 10 }}
    >
      {children}
    </div>
  );
}

/**
 * Glatte Kurve durch die Punkte (monotone kubische Interpolation, Fritsch–Carlson):
 * weich, aber ohne Überschwinger über die tatsächlichen Werte hinaus.
 */
function smoothPath(pts: Array<[number, number]>): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`;
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]);
  const slope = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / dx[i]);
  const t = pts.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    return slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  });
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      t[i] = t[i + 1] = 0;
      continue;
    }
    const a = t[i] / slope[i];
    const b = t[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      t[i] = k * a * slope[i];
      t[i + 1] = k * b * slope[i];
    }
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const h = dx[i] / 3;
    d += `C${(x0 + h).toFixed(1)},${(y0 + t[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - t[i + 1] * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

/* ---------- Verlauf: Tagesdurchschnitt + einzelne Einträge ---------- */

export function MoodTrendChart({ days, height = 240 }: { days: DayPoint[]; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const m = { l: 68, r: 12, t: 12, b: 26 };
  const pw = Math.max(0, width - m.l - m.r);
  const ph = height - m.t - m.b;
  const n = days.length;
  const step = n ? pw / n : 0;
  const x = (i: number) => m.l + (i + 0.5) * step;
  const y = (v: number) => m.t + (1 - v / MAX) * ph;

  // Glatte Linie, an Tagen ohne Eintrag unterbrochen
  const segments: Array<Array<[number, number]>> = [];
  let seg: Array<[number, number]> = [];
  days.forEach((d, i) => {
    if (d.avg === null) {
      if (seg.length) segments.push(seg);
      seg = [];
    } else seg.push([x(i), y(d.avg)]);
  });
  if (seg.length) segments.push(seg);
  const path = segments.map(smoothPath).join('');
  // Einzelne Tage ohne Nachbarn bekommen einen Punkt, damit sie sichtbar sind
  const isolated = days.map((d, i) => d.avg !== null && days[i - 1]?.avg == null && days[i + 1]?.avg == null);

  const tickEvery = Math.max(1, Math.ceil(n / (width < 500 ? 4 : 7)));
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left) / step);
    setHover(i >= 0 && i < n ? i : null);
  };
  const hd = hover !== null ? days[hover] : null;

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Stimmung pro Tag im gewählten Zeitraum">
          {/* Raster: eine Linie je Gefühlsstufe */}
          {FEELINGS.map((f, i) => (
            <g key={f.label}>
              <line x1={m.l} x2={width - m.r} y1={y(i)} y2={y(i)} stroke={GRID} strokeWidth={1} />
              <text x={m.l - 10} y={y(i)} dy="0.32em" textAnchor="end" className="fill-muted text-[0.6875rem]">
                {f.label}
              </text>
            </g>
          ))}
          {days.map((d, i) =>
            i % tickEvery === (n - 1) % tickEvery ? (
              <text key={i} x={x(i)} y={height - 6} textAnchor="middle" className="fill-muted text-[0.6875rem] tabular-nums">
                {dateFmt.format(d.day)}
              </text>
            ) : null,
          )}

          {hd && <line x1={x(hover!)} x2={x(hover!)} y1={m.t} y2={m.t + ph} stroke="var(--color-text-muted)" strokeOpacity={0.5} strokeWidth={1} />}

          <path d={path} fill="none" stroke={LINE} strokeOpacity={0.75} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

          {/* Einzelne Einträge: Punkte in der Farbe des jeweiligen Gefühls (Ring in Flächenfarbe hält sie über der Linie lesbar) */}
          {days.map((d, i) =>
            d.entries.map((e) => (
              <circle
                key={e.id}
                cx={x(i)}
                cy={y(e.value)}
                r={hover === i ? 5 : 4}
                fill={accentAt(e.value)}
                fillOpacity={hover === null || hover === i ? 1 : 0.55}
                stroke={SURFACE}
                strokeWidth={1.5}
                className="transition-[r,fill-opacity] duration-150"
              />
            )),
          )}
          {days.map((d, i) =>
            isolated[i] && d.avg !== null ? <circle key={`iso-${i}`} cx={x(i)} cy={y(d.avg)} r={4} fill={LINE} stroke={SURFACE} strokeWidth={2} /> : null,
          )}
          {hd?.avg != null && <circle cx={x(hover!)} cy={y(hd.avg)} r={5} fill={LINE} stroke={SURFACE} strokeWidth={2} />}

          <rect
            x={m.l}
            y={0}
            width={pw}
            height={height}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
      )}
      {hd && (
        <Tooltip x={x(hover!)} y={hd.avg != null ? y(hd.avg) : m.t + ph / 2} containerWidth={width}>
          <div className="font-medium text-ink">{longDateFmt.format(hd.day)}</div>
          {hd.avg != null ? (
            <>
              <div className="text-ink">
                Ø {feelingLabel(hd.avg)} <span className="text-muted">· {fmtScore(hd.avg)} von 5</span>
              </div>
              <div className="text-muted">
                {hd.entries.length} {hd.entries.length === 1 ? 'Eintrag' : 'Einträge'}:{' '}
                {hd.entries.map((e) => timeFmt.format(new Date(e.created_at))).join(', ')}
              </div>
            </>
          ) : (
            <div className="text-muted">Kein Eintrag</div>
          )}
        </Tooltip>
      )}
    </div>
  );
}

/* ---------- Verteilung: Anteil je Gefühl (Balken in der Farbe des Gefühls + Name als Zeilenbeschriftung) ---------- */

export function MoodDistribution({ distribution }: { distribution: number[] }) {
  const total = distribution.reduce((a, b) => a + b, 0);
  const maxCount = Math.max(1, ...distribution);
  const [hover, setHover] = useState<number | null>(null);
  const rows = FEELINGS.map((f, i) => ({ f, i, count: distribution[i] })).reverse(); // „Sehr gut“ oben

  return (
    <ul className="space-y-2.5">
      {rows.map(({ f, i, count }) => {
        const pct = total ? Math.round((count / total) * 100) : 0;
        return (
          <li
            key={f.label}
            className="grid grid-cols-[5.5rem_1fr] items-center gap-3"
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
          >
            <span className="truncate text-[0.8125rem] text-ink/85">{f.label}</span>
            <div className="flex min-w-0 items-center gap-2">
              <div
                className="h-4 rounded-r-[4px] transition-[width] duration-500"
                style={{ width: `calc((100% - 4.5rem) * ${count / maxCount})`, minWidth: count ? 4 : 0, background: f.accent }}
              />
              <span className="shrink-0 text-[0.75rem] tabular-nums text-muted">
                {hover === i ? `${count} ${count === 1 ? 'Eintrag' : 'Einträge'}` : `${pct} %`}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Spalten: Ø Stimmung je Tageszeit / Wochentag ---------- */

export function MoodColumns({ buckets, height = 150 }: { buckets: Bucket[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const plot = height - 22;
  return (
    <div className="relative" style={{ height }}>
      <div className="absolute inset-x-0 border-b border-line" style={{ top: plot }} />
      <div className="flex h-full">
        {buckets.map((b, i) => {
          const h = b.avg === null ? 0 : Math.max(3, (b.avg / MAX) * (plot - 20));
          return (
            <div
              key={b.label}
              className="relative flex flex-1 flex-col items-center"
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            >
              <div className="flex w-full flex-col items-center justify-end" style={{ height: plot }}>
                <span className="mb-1 text-[0.75rem] tabular-nums text-ink/85">{b.avg === null ? '–' : fmtScore(b.avg)}</span>
                <div
                  className={cn('w-full max-w-6 rounded-t-[4px] transition-[height,opacity] duration-500', hover !== null && hover !== i && 'opacity-60')}
                  style={{ height: h, background: LINE }}
                />
              </div>
              <span className="mt-1 truncate text-[0.6875rem] text-muted">{b.label}</span>
              {hover === i && (
                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line bg-card px-2.5 py-1.5 text-[0.75rem] shadow-[0_8px_24px_-8px_rgba(0,0,0,0.5)]">
                  <div className="font-medium text-ink">{b.label}</div>
                  <div className="text-muted">
                    {b.avg === null ? 'Keine Einträge' : `Ø ${feelingLabel(b.avg)} · ${fmtScore(b.avg)} · ${b.count} ${b.count === 1 ? 'Eintrag' : 'Einträge'}`}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
