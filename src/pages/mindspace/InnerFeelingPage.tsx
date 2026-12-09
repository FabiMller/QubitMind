import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, Clock, Heart } from 'lucide-react';
import { useAppBar } from '../../components/layout/AppBarContext';
import { ParticleMorph } from '../../components/mindspace/ParticleMorph';
import { FEELINGS, accentAt, nearestFeeling } from '../../components/mindspace/feelings';
import { cn } from '../../utils/cn';
import { moodStore, nextMoodAllowedAt, useMoods } from '../../services/mindspace/moods';

/** Dauer der Gleitbewegung, wenn eine Bezeichnung angeklickt wird (ms) */
const GLIDE_MS = 900;
/** Fangbereich um jede Stufe (Anteil eines Stufenabstands): darin rastet der Regler ein */
const SNAP_RANGE = 0.09;

/**
 * MindSpace › InnerFeeling
 * Frage oben, Partikel-Morphing in der Mitte, stufenloser Gefühls-Slider unten.
 * Form, Farbe und Bewegung der Partikel folgen der Slider-Position (siehe feelings.ts).
 * „Gefühl speichern“ legt einen Eintrag an (mehrmals am Tag, frühestens 30 Min. nach dem letzten) – ausgewertet unter MindSpace › Verlauf.
 */
export function InnerFeelingPage() {
  // Startseite des MindSpace: mobil den Space-Umschalter statt eines Titels zeigen
  useAppBar(undefined);
  const max = FEELINGS.length - 1;
  const [value, setValue] = useState(max / 2);
  const glide = useRef<number>();
  /** Nur beim Ziehen mit Maus/Finger einrasten – Pfeiltasten bleiben fein steuerbar */
  const dragging = useRef(false);
  const snapped = useRef<number | null>(null);

  const feeling = nearestFeeling(value);
  const nearest = Math.round(value);
  const accent = accentAt(value);

  const stopGlide = () => cancelAnimationFrame(glide.current ?? 0);
  useEffect(() => stopGlide, []);

  // Speichern: kurze Bestätigung im Button; danach 30 Min. Sperre bis zum nächsten Eintrag
  const moods = useMoods();
  const nextAt = useMemo(() => nextMoodAllowedAt(moods), [moods]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const left = nextAt - Date.now();
    if (left <= 0) return;
    // Zum nächsten Minutenwechsel der Restzeit (bzw. zum Ende der Sperre) neu rendern
    const id = window.setTimeout(() => setNow(Date.now()), (left % 60_000 || 60_000) + 50);
    return () => window.clearTimeout(id);
  }, [nextAt, now]);
  const locked = nextAt > now;
  const minutesLeft = Math.ceil((nextAt - now) / 60_000);
  const unlockTime = new Date(nextAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  const [saved, setSaved] = useState(false);
  const savedTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(savedTimer.current), []);
  const save = async () => {
    const entry = await moodStore.add(Math.round(value * 100) / 100);
    if (!entry) return;
    setNow(Date.now());
    setSaved(true);
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSaved(false), 2200);
  };

  /** Sanft zu einer Stufe gleiten (Klick auf Bezeichnung) */
  const glideTo = (target: number) => {
    stopGlide();
    const from = value;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / GLIDE_MS);
      const eased = 1 - (1 - p) ** 3;
      setValue(from + (target - from) * eased);
      if (p < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  };

  return (
    // Immer genau fensterhoch, damit „Gefühl speichern“ ohne Scrollen sichtbar ist; die Partikel-Fläche füllt den Rest.
    // Smartphone: Platz zwischen App-Bar (3.5rem) und Tab-Leiste (5rem) abzüglich Seitenabstand (2 × 1.25rem) und Safe Areas.
    // Desktop: Fensterhöhe abzüglich Seitenabstand oben/unten (2 × 3rem).
    <div className="flex h-[calc(100dvh-11rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-h-[24rem] flex-col items-center md:h-[calc(100dvh-6rem)] md:min-h-[30rem]">
      <h1 className="text-center text-[1.5rem] font-semibold tracking-[-0.025em] md:text-[2rem]">Wie fühlst du dich gerade?</h1>

      {/* Partikel-Fläche mit weichem Farbschein dahinter */}
      <div className="relative my-1 min-h-0 w-full max-w-4xl flex-1 md:my-2">
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: `radial-gradient(closest-side, ${accent}22, transparent 75%)` }}
        />
        <ParticleMorph value={value} className="absolute inset-0" />
      </div>

      {/* Gefühl + Slider */}
      <div className="w-full max-w-md [--thumb-size:1.75rem] md:pb-2">
        <div className="mb-3 text-center md:mb-4" aria-live="polite">
          <div className="text-[1.25rem] font-semibold" style={{ color: accent }}>
            {feeling.label}
          </div>
          <div className="mt-0.5 text-[0.875rem] text-muted">{feeling.caption}</div>
        </div>

        <div
          className="feeling-slider-wrap"
          style={
            {
              '--thumb': accent,
              '--track': `linear-gradient(90deg, ${FEELINGS.map((f) => f.accent).join(', ')})`,
            } as CSSProperties
          }
        >
          {/* Leuchten hinter dem Regler – folgt seiner Position (Mitte des Reglers) */}
          <div
            className="feeling-slider-glow"
            style={{ left: `calc(${value / max} * (100% - var(--thumb-size)) + var(--thumb-size) / 2)` }}
          />
          <input
            type="range"
            min={0}
            max={max}
            step="any"
            value={value}
            onPointerDown={() => {
              stopGlide();
              dragging.current = true;
            }}
            onPointerUp={() => (dragging.current = false)}
            onPointerCancel={() => (dragging.current = false)}
            onChange={(e) => {
              stopGlide();
              let v = Number(e.target.value);
              const stage = Math.round(v);
              const inRange = dragging.current && Math.abs(v - stage) < SNAP_RANGE;
              if (inRange) {
                v = stage;
                // Kurzes haptisches Feedback beim Einrasten (nur Mobilgeräte, die es unterstützen)
                if (snapped.current !== stage) navigator.vibrate?.(8);
              }
              snapped.current = inRange ? stage : null;
              setValue(v);
            }}
            aria-label="Wie fühlst du dich gerade?"
            aria-valuetext={feeling.label}
            className="feeling-slider"
          />
        </div>

        {/* Bezeichnungen genau unter den Einrast-Punkten (Mitte des Reglers bei Stufe i) */}
        <div className="relative mt-2 h-6 text-[0.7188rem]">
          {FEELINGS.map((f, i) => (
            <button
              key={f.label}
              type="button"
              onClick={() => glideTo(i)}
              style={{ left: `calc(${i / max} * (100% - var(--thumb-size)) + var(--thumb-size) / 2)` }}
              className={cn(
                'absolute top-0 -translate-x-1/2 whitespace-nowrap rounded px-0.5 py-1 leading-tight transition-colors',
                i === nearest ? 'font-medium text-ink' : 'text-muted hover:text-ink',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Gefühl speichern */}
        <div className="mt-3 flex justify-center md:mt-4">
          <button
            type="button"
            onClick={() => void save()}
            disabled={locked && !saved}
            title={locked ? `Ein neues Gefühl kannst du ab ${unlockTime} Uhr speichern (30 Minuten nach dem letzten).` : undefined}
            className={cn(
              'inline-flex h-10 items-center gap-2 rounded-full border px-5 text-[0.875rem] font-medium transition-[background-color,border-color,transform,color] duration-300',
              locked && !saved ? 'cursor-not-allowed border-line bg-ink/[0.03] text-muted' : 'text-ink active:scale-[0.97]',
            )}
            style={locked && !saved ? undefined : { borderColor: `${accent}88`, background: `${accent}${saved ? '40' : '1f'}` }}
          >
            {saved ? <Check size={16} /> : locked ? <Clock size={16} /> : <Heart size={16} />}
            {saved
              ? 'Gespeichert'
              : locked
                ? `Wieder möglich in ${minutesLeft} Min. (ab ${unlockTime})`
                : 'Gefühl speichern'}
          </button>
        </div>
      </div>
    </div>
  );
}
