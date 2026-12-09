import { useEffect, useState, useSyncExternalStore } from 'react';

/**
 * Pomodoro- und Countdown-Timer (TimeBox › Timer).
 *
 * Der Zustand lebt auf Modulebene und in LocalStorage: Der Timer läuft weiter, wenn man die Seite wechselt
 * oder neu lädt. Ein laufender Timer speichert seinen Endzeitpunkt (`endsAt`), ein pausierter die Restzeit.
 * Beim Ablauf: Ton + (bei verstecktem Tab) System-Benachrichtigung; Pomodoro wechselt in die nächste Phase.
 */

export type TimerMode = 'pomodoro' | 'timer';
export type PomodoroPhase = 'focus' | 'short' | 'long';

export interface PomodoroSettings {
  /** Minuten */
  focus: number;
  short: number;
  long: number;
  /** Fokus-Runden bis zur langen Pause */
  rounds: number;
}

export interface TimerState {
  mode: TimerMode;
  phase: PomodoroPhase;
  /** Abgeschlossene Fokus-Runden im aktuellen Zyklus */
  round: number;
  settings: PomodoroSettings;
  /** Eingestellte Dauer im Timer-Modus */
  timerMs: number;
  /** Dauer des aktuellen Durchlaufs */
  durationMs: number;
  /** Restzeit, solange pausiert */
  remainingMs: number;
  /** Endzeitpunkt (ms), solange er läuft */
  endsAt: number | null;
  /** Timer-Modus: gerade abgelaufen */
  finished: boolean;
}

const KEY = 'qubitmind:timer';
const MIN = 60_000;

export const DEFAULT_POMODORO: PomodoroSettings = { focus: 25, short: 5, long: 15, rounds: 4 };

export const PHASE_LABEL: Record<PomodoroPhase, string> = {
  focus: 'Fokus',
  short: 'Kurze Pause',
  long: 'Lange Pause',
};

const initial = (): TimerState => ({
  // Standard: freier Countdown; Pomodoro ist die zweite Variante
  mode: 'timer',
  phase: 'focus',
  round: 0,
  settings: DEFAULT_POMODORO,
  timerMs: 10 * MIN,
  durationMs: 10 * MIN,
  remainingMs: 10 * MIN,
  endsAt: null,
  finished: false,
});

function load(): TimerState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...initial(), ...(JSON.parse(raw) as Partial<TimerState>) };
  } catch {
    /* kaputter Eintrag → Standard */
  }
  return initial();
}

let state = load();
const listeners = new Set<() => void>();
let timeout: number | undefined;

function commit(next: TimerState) {
  state = next;
  localStorage.setItem(KEY, JSON.stringify(state));
  schedule();
  listeners.forEach((l) => l());
}

/** Ablauf-Zeitpunkt planen (läuft unabhängig davon, welche Seite offen ist) */
function schedule() {
  window.clearTimeout(timeout);
  if (state.endsAt === null) return;
  timeout = window.setTimeout(() => complete(true), Math.max(0, state.endsAt - Date.now()));
}

const phaseMs = (phase: PomodoroPhase, s: PomodoroSettings) => s[phase] * MIN;

function complete(alert: boolean) {
  if (state.mode === 'timer') {
    commit({ ...state, endsAt: null, remainingMs: state.durationMs, finished: true });
    if (alert) notify('Timer abgelaufen', 'Die eingestellte Zeit ist um.');
    return;
  }
  // Pomodoro: Fokus → (kurze | lange) Pause → Fokus …
  let { round } = state;
  let next: PomodoroPhase;
  if (state.phase === 'focus') {
    round += 1;
    next = round >= state.settings.rounds ? 'long' : 'short';
  } else {
    if (state.phase === 'long') round = 0;
    next = 'focus';
  }
  const ms = phaseMs(next, state.settings);
  commit({ ...state, phase: next, round, durationMs: ms, remainingMs: ms, endsAt: null });
  if (alert) {
    if (next === 'focus') notify('Pause vorbei', 'Weiter geht’s mit der nächsten Fokus-Runde.');
    else notify('Fokus-Runde geschafft', next === 'long' ? 'Zeit für eine lange Pause.' : 'Zeit für eine kurze Pause.');
  }
}

// Beim Laden: abgelaufene Timer still weiterschalten, laufende neu planen
if (state.endsAt !== null && state.endsAt <= Date.now()) complete(false);
else schedule();

/* ---------- Ton & Benachrichtigung ---------- */

let audio: AudioContext | null = null;

/** AudioContext muss aus einer Nutzeraktion heraus entstehen (Autoplay-Regeln) */
function unlockAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

function chime() {
  if (!audio) return;
  const t0 = audio.currentTime + 0.05;
  [0, 0.28, 0.56].forEach((dt, i) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.type = 'sine';
    osc.frequency.value = i === 2 ? 1046.5 : 880;
    gain.gain.setValueAtTime(0, t0 + dt);
    gain.gain.linearRampToValueAtTime(0.25, t0 + dt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.45);
    osc.connect(gain).connect(audio!.destination);
    osc.start(t0 + dt);
    osc.stop(t0 + dt + 0.5);
  });
}

function notify(title: string, body: string) {
  chime();
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
    try {
      new Notification(title, { body, icon: '/assets/icon-192.png' });
    } catch {
      /* z. B. iOS ohne Service-Worker-Benachrichtigungen */
    }
  }
}

/* ---------- Aktionen ---------- */

export const timer = {
  start() {
    unlockAudio();
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
    if (state.endsAt !== null) return;
    commit({ ...state, endsAt: Date.now() + state.remainingMs, finished: false });
  },

  pause() {
    if (state.endsAt === null) return;
    commit({ ...state, remainingMs: Math.max(0, state.endsAt - Date.now()), endsAt: null });
  },

  /** Aktuellen Durchlauf auf volle Länge zurücksetzen */
  reset() {
    commit({ ...state, endsAt: null, remainingMs: state.durationMs, finished: false });
  },

  /** Pomodoro: direkt zur nächsten Phase */
  skip() {
    complete(false);
  },

  /** Pomodoro-Zyklus komplett neu beginnen */
  restartCycle() {
    const ms = phaseMs('focus', state.settings);
    commit({ ...state, phase: 'focus', round: 0, durationMs: ms, remainingMs: ms, endsAt: null });
  },

  setMode(mode: TimerMode) {
    if (mode === state.mode) return;
    const ms = mode === 'timer' ? state.timerMs : phaseMs(state.phase, state.settings);
    commit({ ...state, mode, durationMs: ms, remainingMs: ms, endsAt: null, finished: false });
  },

  /** Timer-Modus: neue Dauer einstellen (setzt zurück) */
  setTimerMs(ms: number) {
    const v = Math.max(1000, Math.min(24 * 60 * MIN - 1000, Math.round(ms / 1000) * 1000));
    commit({ ...state, timerMs: v, durationMs: v, remainingMs: v, endsAt: null, finished: false });
  },

  setSettings(patch: Partial<PomodoroSettings>) {
    const settings = { ...state.settings, ...patch };
    // Wartet die aktuelle Phase noch auf den Start, übernimmt sie die neue Länge sofort
    const idle = state.mode === 'pomodoro' && state.endsAt === null && state.remainingMs === state.durationMs;
    const ms = phaseMs(state.phase, settings);
    commit(idle ? { ...state, settings, durationMs: ms, remainingMs: ms } : { ...state, settings });
  },
};

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

/** Timer-Zustand plus sekundengenaue Restzeit (aktualisiert sich, solange er läuft) */
export function useTimer() {
  const s = useSyncExternalStore(subscribe, () => state);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (s.endsAt === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [s.endsAt]);
  const remainingMs = s.endsAt !== null ? Math.max(0, s.endsAt - now) : s.remainingMs;
  return {
    ...s,
    remainingMs,
    running: s.endsAt !== null,
    /** Noch nicht gestartet (volle Länge, nicht pausiert) */
    idle: s.endsAt === null && s.remainingMs === s.durationMs,
  };
}

/** mm:ss bzw. h:mm:ss – Sekunden aufgerundet, damit „0:00“ erst beim Ablauf erscheint */
export function fmtClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`;
}
