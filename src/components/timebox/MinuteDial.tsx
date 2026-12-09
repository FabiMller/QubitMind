import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '../../utils/cn';

/** Abstand zwischen zwei Minuten-Strichen (px) */
const SPACING = 20;
const TICK_W = 3;
/** Ausrollen nach dem Loslassen: so weit (ms) wird die Wischgeschwindigkeit fortgeschrieben */
const FLING_MS = 260;
const SNAP_MS = 380;

/**
 * Minuten-Skala zum Einstellen einer Dauer (wie ein Drehrad, nur waagrecht).
 * Die Skala läuft unter einem festen Zeiger in der Mitte; Striche links davon (≤ Wert) leuchten.
 * Bedienung: ziehen/wischen (mit Schwung), Mausrad/Trackpad, Pfeiltasten (Shift = 5 min).
 * `value` darf Nachkommastellen haben (z. B. Restzeit eines laufenden Timers) – dann ist die Skala gesperrt.
 */
export function MinuteDial({
  value,
  onChange,
  onScrub,
  min = 1,
  max = 180,
  color,
  disabled,
  className,
}: {
  value: number;
  onChange: (minutes: number) => void;
  /** Laufende Position beim Drehen (für eine Live-Anzeige der Zeit) */
  onScrub?: (minutes: number) => void;
  min?: number;
  max?: number;
  color: string;
  disabled?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [pos, setPos] = useState(value);
  const posRef = useRef(value);
  const anim = useRef<number>(0);
  const wheelTimer = useRef<number>(0);
  const drag = useRef<{ x: number; t: number; vel: number } | null>(null);
  const busy = () => drag.current !== null || anim.current !== 0 || wheelTimer.current !== 0;

  const clamp = (m: number) => Math.max(min, Math.min(max, m));
  /** Position setzen; `fromUser` → auch als Live-Wert melden */
  const show = (m: number, fromUser = true) => {
    posRef.current = m;
    setPos(m);
    if (fromUser) onScrub?.(m);
  };

  // Wert von außen übernehmen, solange niemand an der Skala dreht
  useEffect(() => {
    if (!busy()) show(value, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  /** Sanft auf eine ganze Minute einrasten und den Wert melden */
  const snapTo = (target: number) => {
    cancelAnimationFrame(anim.current);
    const to = Math.round(clamp(target));
    const from = posRef.current;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / SNAP_MS);
      show(from + (to - from) * (1 - (1 - p) ** 3));
      if (p < 1) anim.current = requestAnimationFrame(step);
      else {
        anim.current = 0;
        onChange(to);
      }
    };
    anim.current = requestAnimationFrame(step);
  };

  // Mausrad / Trackpad (nicht-passiv, damit die Seite dabei nicht scrollt)
  useEffect(() => {
    const el = ref.current;
    if (!el || disabled) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(anim.current);
      anim.current = 0;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      show(clamp(posRef.current + d / SPACING));
      window.clearTimeout(wheelTimer.current);
      wheelTimer.current = window.setTimeout(() => {
        wheelTimer.current = 0;
        snapTo(posRef.current);
      }, 140);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, min, max]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    cancelAnimationFrame(anim.current);
    anim.current = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, t: performance.now(), vel: 0 };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    const dx = e.clientX - d.x;
    const dt = Math.max(1, now - d.t);
    // geglättete Geschwindigkeit (px/ms) für den Schwung beim Loslassen
    d.vel = d.vel * 0.6 + (dx / dt) * 0.4;
    d.x = e.clientX;
    d.t = now;
    show(clamp(posRef.current - dx / SPACING));
  };

  const onPointerUp = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    // länger als ~80 ms stillgehalten → kein Schwung
    const vel = performance.now() - d.t > 80 ? 0 : d.vel;
    snapTo(posRef.current - (vel * FLING_MS) / SPACING);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const step = e.shiftKey ? 5 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') snapTo(Math.round(posRef.current) - step);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') snapTo(Math.round(posRef.current) + step);
    else return;
    e.preventDefault();
  };

  // Nur die sichtbaren Striche zeichnen
  const half = width / 2 / SPACING + 2;
  const first = Math.max(0, Math.floor(pos - half));
  const last = Math.min(max, Math.ceil(pos + half));
  const ticks: number[] = [];
  for (let m = first; m <= last; m++) ticks.push(m);

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Dauer in Minuten"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(pos)}
      aria-valuetext={`${Math.round(pos)} Minuten`}
      aria-disabled={disabled}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className={cn(
        'relative h-[6.5rem] touch-none select-none overflow-hidden rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent/50',
        disabled ? 'cursor-default' : 'cursor-grab active:cursor-grabbing',
        className,
      )}
      style={{
        // Ränder weich ausblenden
        maskImage: 'linear-gradient(to right, transparent, #000 22%, #000 78%, transparent)',
        WebkitMaskImage: 'linear-gradient(to right, transparent, #000 22%, #000 78%, transparent)',
      }}
    >
      {ticks.map((m) => {
        const x = width / 2 + (m - pos) * SPACING;
        const lit = m <= pos + 0.001;
        const major = m % 5 === 0;
        return (
          <div key={m} className="absolute top-0 h-full" style={{ left: x, transform: 'translateX(-50%)' }}>
            {major && (
              <span
                className="absolute left-1/2 top-1.5 -translate-x-1/2 text-[0.8125rem] font-bold tabular-nums"
                style={{ color, opacity: lit ? 1 : 0.32 }}
              >
                {m}
              </span>
            )}
            <span
              className="absolute left-1/2 top-[2.125rem] h-[3.125rem] -translate-x-1/2 rounded-full"
              style={{ width: TICK_W, background: color, opacity: lit ? 1 : 0.28 }}
            />
          </div>
        );
      })}

      {/* Fester Zeiger in der Mitte */}
      <svg
        width="16"
        height="10"
        viewBox="0 0 22 14"
        className="pointer-events-none absolute bottom-0.5 left-1/2 -translate-x-1/2"
        aria-hidden
      >
        <path d="M11 1.5 L20.5 13 H1.5 Z" fill={color} stroke={color} strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
