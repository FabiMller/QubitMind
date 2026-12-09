import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Brain, Coffee, Pause, Play, RotateCcw, SkipForward, Sunset, type LucideIcon } from 'lucide-react';
import { useAppBar } from '../../components/layout/AppBarContext';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { inputClass } from '../../components/ui/Field';
import { MinuteDial } from '../../components/timebox/MinuteDial';
import {
  PHASE_LABEL,
  fmtClock,
  timer,
  useTimer,
  type PomodoroPhase,
  type PomodoroSettings,
  type TimerMode,
} from '../../services/timebox/timer';
import { useKeydown } from '../../hooks/useHotkey';
import { cn } from '../../utils/cn';

/** Farben im Blau der App (--color-brand): Fokus hell, Pausen in tieferen Blautönen */
const BRAND = 'var(--color-brand)';
const PHASE_COLOR: Record<PomodoroPhase, string> = { focus: BRAND, short: '#86c3f7', long: '#6aa3ee' };
const PHASE_ICON: Record<PomodoroPhase, LucideIcon> = { focus: Brain, short: Coffee, long: Sunset };
const TIMER_COLOR = BRAND;
const MIN = 60_000;

/**
 * TimeBox › Timer: freier Countdown (Standard) oder Pomodoro (Fokus/Pausen im Wechsel).
 * Läuft weiter, wenn man die Seite verlässt (siehe services/timebox/timer.ts). Leertaste = Start/Pause.
 */
export function TimerPage() {
  useAppBar('Timer');
  const t = useTimer();
  const color = t.mode === 'pomodoro' ? PHASE_COLOR[t.phase] : TIMER_COLOR;
  const label = t.mode === 'pomodoro' ? PHASE_LABEL[t.phase] : 'Timer';

  // Restzeit im Browser-Tab anzeigen, solange er läuft
  useEffect(() => {
    if (!t.running) return;
    const prev = document.title;
    document.title = `${fmtClock(t.remainingMs)} · ${label}`;
    return () => {
      document.title = prev;
    };
  }, [t.running, t.remainingMs, label]);

  useKeydown((e) => {
    const el = e.target as HTMLElement;
    if (e.key !== ' ' || el.closest('input, textarea, button, [contenteditable], [role=slider]')) return;
    e.preventDefault();
    if (t.running) timer.pause();
    else timer.start();
  });

  return (
    <div className="mx-auto max-w-2xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[1.5rem] font-semibold tracking-[-0.025em] md:text-[1.75rem]">Timer</h1>
        <SegmentedControl<TimerMode>
          value={t.mode}
          onChange={(m) => timer.setMode(m)}
          options={[
            { value: 'timer', label: 'Timer' },
            { value: 'pomodoro', label: 'Pomodoro' },
          ]}
        />
      </header>

      {t.mode === 'timer' ? <CountdownCard /> : <PomodoroCard color={color} />}
    </div>
  );
}

/* ---------- Pomodoro ---------- */

function PomodoroCard({ color }: { color: string }) {
  const t = useTimer();
  const remaining = t.durationMs > 0 ? t.remainingMs / t.durationMs : 0;
  const Icon = PHASE_ICON[t.phase];
  const next: PomodoroPhase =
    t.phase === 'focus' ? (t.round + 1 >= t.settings.rounds ? 'long' : 'short') : 'focus';

  return (
    <>
      <section
        className="relative overflow-hidden rounded-2xl border border-line bg-card px-4 pb-7 pt-5 md:px-8 md:pb-9"
        style={{ backgroundImage: `radial-gradient(circle at 50% 42%, color-mix(in srgb, ${color} 5%, transparent), transparent 60%)` }}
      >
        {/* Phasen-Leiste: wo im Zyklus bin ich? */}
        <div className="mb-4 flex justify-center gap-1.5">
          {(['focus', 'short', 'long'] as const).map((p) => {
            const active = p === t.phase;
            const PIcon = PHASE_ICON[p];
            return (
              <span
                key={p}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.75rem] font-medium transition-colors',
                  active ? 'text-ink' : 'text-muted',
                )}
                style={active ? { background: `color-mix(in srgb, ${PHASE_COLOR[p]} 20%, transparent)`, color: PHASE_COLOR[p] } : undefined}
              >
                <PIcon size={13} />
                <span className="hidden sm:inline">{PHASE_LABEL[p]}</span>
                <span className="tabular-nums opacity-80">{t.settings[p]}′</span>
              </span>
            );
          })}
        </div>

        <div className="flex justify-center">
          <Dial fraction={remaining} color={color} running={t.running}>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold uppercase tracking-[0.1em]"
              style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}
            >
              <Icon size={13} /> {PHASE_LABEL[t.phase]}
            </span>
            <span
              className={cn(
                'mt-2 font-light leading-none tracking-[-0.04em] tabular-nums',
                fmtClock(t.remainingMs).length > 5 ? 'text-[2.375rem] md:text-[2.75rem]' : 'text-[3rem] md:text-[3.5rem]',
              )}
            >
              {fmtClock(t.remainingMs)}
            </span>
            <span className="mt-3 flex items-center gap-1" aria-label={`${t.round} von ${t.settings.rounds} Fokus-Runden`}>
              {Array.from({ length: t.settings.rounds }, (_, i) => (
                <span
                  key={i}
                  className="h-1.5 w-5 rounded-full transition-colors"
                  style={{
                    background:
                      i < t.round
                        ? PHASE_COLOR.focus
                        : i === t.round && t.phase === 'focus'
                          ? `color-mix(in srgb, ${PHASE_COLOR.focus} 45%, transparent)`
                          : 'color-mix(in srgb, var(--color-text) 14%, transparent)',
                  }}
                />
              ))}
            </span>
            <span className="mt-1.5 text-[0.75rem] text-muted tabular-nums">
              Runde {Math.min(t.round + (t.phase === 'focus' ? 1 : 0), t.settings.rounds)} von {t.settings.rounds}
            </span>
          </Dial>
        </div>

        <Controls color={color} showSkip />

        <p className="mt-4 text-center text-[0.75rem] text-muted">
          Danach: <span style={{ color: PHASE_COLOR[next] }}>{PHASE_LABEL[next]}</span> · {t.settings[next]} min
        </p>

        {/* Einstellungen direkt in der Uhr-Karte */}
        <PomodoroSetup settings={t.settings} round={t.round} />
      </section>
    </>
  );
}

/**
 * Ziffernblatt: 60 Striche wie bei einer Uhr (verbleibende Zeit leuchtet),
 * darin ein leuchtender Fortschrittsbogen mit Knopf am Ende.
 */
function Dial({
  fraction,
  color,
  running,
  children,
}: {
  fraction: number;
  color: string;
  running: boolean;
  children: ReactNode;
}) {
  const f = Math.min(1, Math.max(0, fraction));
  const R = 116;
  const C = 2 * Math.PI * R;
  const knob = f * 2 * Math.PI - Math.PI / 2;
  const litTicks = Math.ceil(f * 60 - 1e-6);

  return (
    <div className="relative aspect-square w-full max-w-[16.5rem]">
      <svg viewBox="0 0 320 320" className="h-full w-full">
        {/* Uhr-Striche */}
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * 2 * Math.PI - Math.PI / 2;
          const major = i % 5 === 0;
          const r1 = major ? 140 : 145;
          const r2 = 153;
          const lit = i < litTicks;
          return (
            <line
              key={i}
              x1={160 + r1 * Math.cos(a)}
              y1={160 + r1 * Math.sin(a)}
              x2={160 + r2 * Math.cos(a)}
              y2={160 + r2 * Math.sin(a)}
              stroke={lit ? color : 'var(--color-border)'}
              strokeOpacity={lit ? (major ? 1 : 0.7) : 1}
              strokeWidth={major ? 3 : 1.6}
              strokeLinecap="round"
              style={{ transition: 'stroke 0.3s' }}
            />
          );
        })}

        {/* Innenfläche */}
        <circle cx="160" cy="160" r="128" fill="color-mix(in srgb, var(--color-text) 3%, transparent)" />
        {/* Spur */}
        <circle cx="160" cy="160" r={R} fill="none" stroke="var(--color-border)" strokeWidth="10" />
        {/* Restzeit-Bogen (startet oben, läuft im Uhrzeigersinn) */}
        <circle
          cx="160"
          cy="160"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - f)}
          transform="rotate(-90 160 160)"
          style={{
            transition: 'stroke-dashoffset 0.25s linear, stroke 0.3s',
            filter: `drop-shadow(0 0 ${running ? 4 : 2}px color-mix(in srgb, ${color} 45%, transparent))`,
          }}
        />
        {/* Knopf am Bogenende */}
        {f > 0.002 && (
          <circle
            cx={160 + R * Math.cos(knob)}
            cy={160 + R * Math.sin(knob)}
            r="8.5"
            fill="var(--color-surface)"
            stroke={color}
            strokeWidth="4"
            style={{ transition: 'cx 0.25s linear, cy 0.25s linear' }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/* ---------- Freier Timer ---------- */

function CountdownCard() {
  const t = useTimer();
  const [scrub, setScrub] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const started = !t.idle && !t.finished;
  // Laufend/pausiert: Skala zeigt die Restzeit; sonst die eingestellte Dauer
  const dialValue = started ? t.remainingMs / MIN : t.timerMs / MIN;
  const readout = scrub !== null && !t.running ? fmtClock(Math.round(scrub) * MIN) : fmtClock(t.remainingMs);
  // Ab einer Stunde (h:mm:ss) kleinere Schrift, damit alles in die Karte passt
  const long = readout.length > 5;
  const readoutCls = cn(
    'font-light leading-none tracking-[-0.03em] tabular-nums',
    long ? 'text-[2.125rem] md:text-[2.25rem]' : 'text-[2.5rem] md:text-[2.75rem]',
  );

  const commitEdit = (raw: string) => {
    setEditing(false);
    const ms = parseDuration(raw);
    if (ms !== null) timer.setTimerMs(ms);
  };

  return (
    <section
      className="rounded-2xl border border-line bg-card px-4 pb-6 pt-5 md:px-6"
      style={{ backgroundImage: `radial-gradient(ellipse at 50% 0%, color-mix(in srgb, ${TIMER_COLOR} 4%, transparent), transparent 65%)` }}
    >
      <div className="mb-1 flex items-center justify-between text-[0.6875rem] font-semibold uppercase tracking-[0.1em]">
        <span style={{ color: TIMER_COLOR }}>{t.finished ? 'Fertig!' : t.running ? 'Läuft' : started ? 'Pausiert' : 'Dauer wählen'}</span>
        {!t.running && (
          <span className="hidden font-normal normal-case tracking-normal text-muted sm:inline">Skala ziehen oder Zeit anklicken</span>
        )}
      </div>

      <div className="flex flex-col-reverse items-stretch gap-1 sm:flex-row sm:items-center sm:gap-4">
        <MinuteDial
          value={dialValue}
          onScrub={setScrub}
          onChange={(m) => {
            setScrub(null);
            timer.setTimerMs(m * MIN);
          }}
          color={TIMER_COLOR}
          disabled={t.running}
          className="w-full min-w-0 sm:w-auto sm:flex-1"
        />
        <div className="flex shrink-0 justify-center sm:w-[9.5rem] sm:justify-end">
          {editing ? (
            <input
              autoFocus
              defaultValue={fmtClock(t.timerMs)}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(e) => commitEdit(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') setEditing(false);
              }}
              aria-label="Dauer eingeben (mm:ss oder h:mm:ss)"
              placeholder="mm:ss"
              className={cn(
                readoutCls,
                'w-[9.5rem] rounded-lg bg-ink/[0.06] px-2 py-1 text-center caret-current outline-none selection:bg-accent/25 sm:text-right',
              )}
              style={{ color: TIMER_COLOR }}
            />
          ) : (
            <button
              type="button"
              disabled={t.running}
              onClick={() => setEditing(true)}
              title={t.running ? undefined : 'Zeit direkt eingeben'}
              className={cn(
                readoutCls,
                'whitespace-nowrap rounded-lg px-2 py-1 transition-colors',
                !t.running && 'cursor-text hover:bg-ink/[0.05]',
              )}
              style={{ color: TIMER_COLOR }}
            >
              {readout}
            </button>
          )}
        </div>
      </div>

      <Controls color={TIMER_COLOR} />
    </section>
  );
}

/**
 * Eingabe → Millisekunden. „15“ = 15 min, „5:30“ = 5 min 30 s, „1:30:00“ = 1 h 30 min.
 * Trennzeichen: Doppelpunkt, Punkt, Komma oder Leerzeichen.
 */
function parseDuration(raw: string): number | null {
  const parts = raw.trim().split(/[:.,\s]+/).filter(Boolean).map(Number);
  if (parts.length === 0 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  const [a, b = 0, c = 0] = parts;
  const sec = parts.length === 1 ? a * 60 : parts.length === 2 ? a * 60 + b : a * 3600 + b * 60 + c;
  return sec > 0 ? Math.round(sec) * 1000 : null;
}

/* ---------- Gemeinsam ---------- */

function Controls({ color, showSkip }: { color: string; showSkip?: boolean }) {
  const t = useTimer();
  const ghost = 'h-10 w-10 rounded-full';
  return (
    <div className="mt-5 flex items-center justify-center gap-3">
      <Button
        size="icon"
        variant="ghost"
        className={ghost}
        onClick={() => timer.reset()}
        aria-label="Zurücksetzen"
        title="Zurücksetzen"
        disabled={t.idle && !t.finished}
      >
        <RotateCcw size={18} />
      </Button>
      <button
        type="button"
        onClick={() => (t.running ? timer.pause() : timer.start())}
        className="inline-flex h-12 min-w-[8.75rem] items-center justify-center gap-2 rounded-full px-5 text-[0.9375rem] font-semibold text-accent-ink transition-[filter,transform] hover:brightness-110 active:scale-[0.98]"
        style={{ background: color, boxShadow: `0 4px 14px -8px color-mix(in srgb, ${color} 45%, transparent)` } as CSSProperties}
      >
        {t.running ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
        {t.running ? 'Pause' : t.idle || t.finished ? 'Start' : 'Fortsetzen'}
      </button>
      {showSkip ? (
        <Button size="icon" variant="ghost" className={ghost} onClick={() => timer.skip()} aria-label="Nächste Phase" title="Nächste Phase">
          <SkipForward size={18} />
        </Button>
      ) : (
        <span className="w-10" />
      )}
    </div>
  );
}

function PomodoroSetup({ settings, round }: { settings: PomodoroSettings; round: number }) {
  return (
    <div className="mt-6 border-t border-line pt-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[0.8125rem] font-semibold text-ink/90">Einstellungen</h2>
        <Button size="sm" variant="ghost" onClick={() => timer.restartCycle()} disabled={round === 0}>
          Zyklus neu starten
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <NumberField label="Fokus (min)" value={settings.focus} min={1} max={180} onChange={(focus) => timer.setSettings({ focus })} />
        <NumberField label="Kurze Pause" value={settings.short} min={1} max={60} onChange={(short) => timer.setSettings({ short })} />
        <NumberField label="Lange Pause" value={settings.long} min={1} max={120} onChange={(long) => timer.setSettings({ long })} />
        <NumberField label="Runden" value={settings.rounds} min={1} max={12} onChange={(rounds) => timer.setSettings({ rounds })} />
      </div>
      <p className="mt-3 text-[0.75rem] text-muted">
        Nach {settings.rounds} Fokus-Runden folgt eine lange Pause. Am Ende jeder Phase ertönt ein Signal.
      </p>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max: number;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[0.75rem] font-medium text-muted">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(Math.max(min, Math.min(max, Math.floor(v))));
        }}
        className={cn(inputClass, 'h-9 tabular-nums')}
      />
    </label>
  );
}
