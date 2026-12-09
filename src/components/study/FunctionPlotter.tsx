import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import type { PlotConfig } from '../../types/models';
import { themedPlotColor } from '../../utils/plotColors';
import { compileFunction, formatCoord, formatTick, niceStep, ticks } from '../../utils/plotMath';
import { cn } from '../../utils/cn';

interface Props {
  config: PlotConfig;
  height?: number;
  interactive?: boolean;
  className?: string;
}

interface View {
  x: [number, number];
  y: [number, number];
}

const PAD = { top: 10, right: 12, bottom: 22, left: 36 };

function validDomain(d: [number, number], fallback: [number, number]): [number, number] {
  const [a, b] = d;
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return fallback;
  return a < b ? [a, b] : [b, a];
}

/**
 * Interaktiver SVG-Funktionsplotter (mathjs): Gitter, Achsen, mehrere Graphen,
 * optionale Ableitungen, Zoom (Mausrad), Pan (Ziehen), Fadenkreuz mit Koordinaten.
 */
export function FunctionPlotter({ config, height = 300, interactive = true, className }: Props) {
  const dark = true; // App läuft ausschließlich im Dark Theme
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(560);

  const initialView = useMemo<View>(
    () => ({ x: validDomain(config.xDomain, [-10, 10]), y: validDomain(config.yDomain, [-10, 10]) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config.xDomain[0], config.xDomain[1], config.yDomain[0], config.yDomain[1]],
  );
  const [view, setView] = useState<View>(initialView);
  useEffect(() => setView(initialView), [initialView]);

  const [hover, setHover] = useState<{ px: number; py: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; view: View; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  // Responsiv: Breite vom Container
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const compiled = useMemo(
    () =>
      config.functions.map((f) => ({
        ...f,
        compiled: compileFunction(f.expression),
      })),
    [config.functions],
  );

  const innerW = Math.max(10, width - PAD.left - PAD.right);
  const innerH = Math.max(10, height - PAD.top - PAD.bottom);
  const [x0, x1] = view.x;
  const [y0, y1] = view.y;
  const sx = useCallback((x: number) => PAD.left + ((x - x0) / (x1 - x0)) * innerW, [x0, x1, innerW]);
  const sy = useCallback((y: number) => PAD.top + (1 - (y - y0) / (y1 - y0)) * innerH, [y0, y1, innerH]);
  const ix = useCallback((px: number) => x0 + ((px - PAD.left) / innerW) * (x1 - x0), [x0, x1, innerW]);
  const iy = useCallback((py: number) => y0 + (1 - (py - PAD.top) / innerH) * (y1 - y0), [y0, y1, innerH]);

  const xStep = niceStep(x1 - x0, innerW / 70);
  const yStep = niceStep(y1 - y0, innerH / 45);
  const xTicks = ticks(x0, x1, xStep);
  const yTicks = ticks(y0, y1, yStep);

  /** Abtastung pro halbem Pixel mit Unterbrechung an Polstellen */
  const buildPath = useCallback(
    (fn: (x: number) => number): string => {
      const samples = Math.ceil(innerW * 2);
      const top = PAD.top;
      const bottom = PAD.top + innerH;
      const limit = innerH * 4;
      let d = '';
      let penDown = false;
      let prevPy = 0;
      for (let i = 0; i <= samples; i++) {
        const px = PAD.left + (i / samples) * innerW;
        const y = fn(ix(px));
        if (!Number.isFinite(y)) {
          penDown = false;
          continue;
        }
        let py = sy(y);
        const clamped = Math.max(top - limit, Math.min(bottom + limit, py));
        if (penDown) {
          const jump = Math.abs(clamped - prevPy) > innerH;
          const crossed = (prevPy < top && clamped > bottom) || (prevPy > bottom && clamped < top);
          if (jump && crossed) penDown = false;
        }
        py = clamped;
        d += `${penDown ? 'L' : 'M'}${px.toFixed(2)},${py.toFixed(2)}`;
        penDown = true;
        prevPy = py;
      }
      return d;
    },
    [innerW, innerH, ix, sy],
  );

  const series = useMemo(() => {
    const out: Array<{ key: string; d: string; color: string; dashed: boolean; label: string }> = [];
    compiled.forEach((f, i) => {
      if (!f.compiled.evaluate) return;
      const color = themedPlotColor(f.color, dark);
      const label = f.label || f.compiled.name || `f${i + 1}`;
      out.push({ key: `f${i}`, d: buildPath(f.compiled.evaluate), color, dashed: false, label });
      if (config.showDerivatives && f.compiled.derivative) {
        out.push({ key: `d${i}`, d: buildPath(f.compiled.derivative), color, dashed: true, label: `${label}′` });
      }
    });
    return out;
  }, [compiled, buildPath, dark, config.showDerivatives]);

  /* ---------- Interaktion ---------- */

  const zoomAt = useCallback((factor: number, px?: number, py?: number) => {
    setView((v) => {
      const cx = px !== undefined ? v.x[0] + ((px - PAD.left) / innerW) * (v.x[1] - v.x[0]) : (v.x[0] + v.x[1]) / 2;
      const cy = py !== undefined ? v.y[0] + (1 - (py - PAD.top) / innerH) * (v.y[1] - v.y[0]) : (v.y[0] + v.y[1]) / 2;
      const nx: [number, number] = [cx - (cx - v.x[0]) * factor, cx + (v.x[1] - cx) * factor];
      const ny: [number, number] = [cy - (cy - v.y[0]) * factor, cy + (v.y[1] - cy) * factor];
      if (nx[1] - nx[0] < 1e-6 || nx[1] - nx[0] > 1e6) return v;
      return { x: nx, y: ny };
    });
  }, [innerW, innerH]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !interactive) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const factor = Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0025);
      zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [interactive, zoomAt]);

  const localPoint = (e: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { px: e.clientX - rect.left, py: e.clientY - rect.top };
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!interactive || e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, view, moved: false };
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const p = localPoint(e);
    const drag = dragRef.current;
    if (drag) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
      const ux = ((drag.view.x[1] - drag.view.x[0]) / innerW) * dx;
      const uy = ((drag.view.y[1] - drag.view.y[0]) / innerH) * dy;
      setView({
        x: [drag.view.x[0] - ux, drag.view.x[1] - ux],
        y: [drag.view.y[0] + uy, drag.view.y[1] + uy],
      });
    }
    const inside = p.px >= PAD.left && p.px <= PAD.left + innerW && p.py >= PAD.top && p.py <= PAD.top + innerH;
    setHover(inside ? p : null);
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragging(false);
  };

  /* ---------- Hover-Werte ---------- */

  const hoverInfo = useMemo(() => {
    if (!hover) return null;
    const x = ix(hover.px);
    const points = compiled
      .map((f, i) => {
        if (!f.compiled.evaluate) return null;
        const y = f.compiled.evaluate(x);
        return {
          key: `h${i}`,
          label: f.label || f.compiled.name || `f${i + 1}`,
          color: themedPlotColor(f.color, dark),
          y,
          py: sy(y),
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);
    return { x, y: iy(hover.py), points };
  }, [hover, compiled, ix, iy, sy, dark]);

  const axisX = y0 <= 0 && y1 >= 0 ? sy(0) : null;
  const axisY = x0 <= 0 && x1 >= 0 ? sx(0) : null;
  const errors = compiled.filter((f) => f.compiled.error);
  const clipId = useMemo(() => `clip-${Math.random().toString(36).slice(2, 9)}`, []);

  return (
    <div data-no-flip className={cn('select-none', className)}>
      <div ref={wrapRef} className="relative w-full overflow-hidden rounded-xl border border-line bg-card">
        <svg
          ref={svgRef}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className={cn('block touch-none', interactive && (dragging ? 'cursor-grabbing' : 'cursor-crosshair'))}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => setHover(null)}
          onDoubleClick={() => interactive && setView(initialView)}
          role="img"
          aria-label={`Funktionsgraph: ${config.functions.map((f) => f.expression).join(', ')}`}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={PAD.left} y={PAD.top} width={innerW} height={innerH} />
            </clipPath>
          </defs>

          {/* Gitter */}
          {config.showGrid && (
            <g className="stroke-line" strokeWidth={1} shapeRendering="crispEdges">
              {xTicks.map((t) => (
                <line key={`gx${t}`} x1={sx(t)} x2={sx(t)} y1={PAD.top} y2={PAD.top + innerH} />
              ))}
              {yTicks.map((t) => (
                <line key={`gy${t}`} x1={PAD.left} x2={PAD.left + innerW} y1={sy(t)} y2={sy(t)} />
              ))}
            </g>
          )}

          {/* Achsen */}
          <g className="stroke-muted/70" strokeWidth={1} shapeRendering="crispEdges">
            {axisX !== null && <line x1={PAD.left} x2={PAD.left + innerW} y1={axisX} y2={axisX} />}
            {axisY !== null && <line x1={axisY} x2={axisY} y1={PAD.top} y2={PAD.top + innerH} />}
            <rect x={PAD.left} y={PAD.top} width={innerW} height={innerH} fill="none" className="stroke-line" />
          </g>

          {/* Tick-Beschriftungen */}
          <g className="fill-muted font-mono" fontSize={10}>
            {xTicks.map((t) => (
              <text key={`tx${t}`} x={sx(t)} y={PAD.top + innerH + 14} textAnchor="middle">
                {formatTick(t, xStep)}
              </text>
            ))}
            {yTicks.map((t) => (
              <text key={`ty${t}`} x={PAD.left - 6} y={sy(t) + 3.5} textAnchor="end">
                {formatTick(t, yStep)}
              </text>
            ))}
          </g>

          {/* Graphen */}
          <g clipPath={`url(#${clipId})`} fill="none" strokeLinejoin="round" strokeLinecap="round">
            {series.map((s) => (
              <path
                key={s.key}
                d={s.d}
                stroke={s.color}
                strokeWidth={s.dashed ? 1.5 : 2.25}
                strokeDasharray={s.dashed ? '5 4' : undefined}
                opacity={s.dashed ? 0.75 : 1}
              />
            ))}

            {/* Fadenkreuz */}
            {interactive && hover && hoverInfo && (
              <g pointerEvents="none">
                <line x1={hover.px} x2={hover.px} y1={PAD.top} y2={PAD.top + innerH} className="stroke-ink/30" strokeDasharray="3 3" />
                <line x1={PAD.left} x2={PAD.left + innerW} y1={hover.py} y2={hover.py} className="stroke-ink/20" strokeDasharray="3 3" />
                {hoverInfo.points.map(
                  (p) =>
                    Number.isFinite(p.y) && (
                      <circle key={p.key} cx={hover.px} cy={p.py} r={3.5} fill={p.color} className="stroke-card" strokeWidth={1.5} />
                    ),
                )}
              </g>
            )}
          </g>
        </svg>

        {/* Koordinaten-Anzeige */}
        {interactive && hoverInfo && (
          <div className="pointer-events-none absolute left-[2.625rem] top-3 rounded border border-line bg-card px-2 py-1.5 font-mono text-[0.6562rem] leading-[1.5] text-ink">
            <div className="text-muted">
              ({formatCoord(hoverInfo.x)} | {formatCoord(hoverInfo.y)})
            </div>
            {hoverInfo.points.map((p) => (
              <div key={p.key} className="flex items-center gap-1.5">
                <span className="inline-block h-[0.125rem] w-2.5" style={{ background: p.color }} />
                {p.label}({formatCoord(hoverInfo.x)}) = {formatCoord(p.y)}
              </div>
            ))}
          </div>
        )}

        {interactive && (
          <div className="absolute right-2 top-2 flex overflow-hidden rounded border border-line bg-card text-muted">
            <button type="button" className="p-1 hover:bg-ink/[0.05] hover:text-ink" onClick={() => zoomAt(0.8)} aria-label="Hineinzoomen">
              <Plus size={13} />
            </button>
            <button type="button" className="border-x border-line p-1 hover:bg-ink/[0.05] hover:text-ink" onClick={() => zoomAt(1.25)} aria-label="Herauszoomen">
              <Minus size={13} />
            </button>
            <button type="button" className="p-1 hover:bg-ink/[0.05] hover:text-ink" onClick={() => setView(initialView)} aria-label="Ansicht zurücksetzen">
              <Maximize2 size={12} />
            </button>
          </div>
        )}
      </div>

      {/* Legende */}
      {(series.length > 0 || errors.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[0.7188rem] text-muted">
          {compiled.map(
            (f, i) =>
              f.compiled.evaluate && (
                <span key={i} className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-[0.1562rem] w-3.5 rounded" style={{ background: themedPlotColor(f.color, dark) }} />
                  <span className="text-ink">{f.label || f.compiled.name || `f${i + 1}`}</span>
                  <span>= {f.compiled.expression}</span>
                </span>
              ),
          )}
          {config.showDerivatives && series.some((s) => s.dashed) && (
            <span className="inline-flex items-center gap-1.5">
              <svg width="14" height="4" aria-hidden>
                <line x1="0" x2="14" y1="2" y2="2" className="stroke-muted" strokeWidth="1.5" strokeDasharray="4 3" />
              </svg>
              Ableitung
            </span>
          )}
          {errors.map((f, i) => (
            <span key={`e${i}`} className="text-danger">
              Fehler in „{f.expression}“: {f.compiled.error}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
