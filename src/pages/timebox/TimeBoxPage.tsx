import { useEffect, useLayoutEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { isTypingTarget, useKeydown } from '../../hooks/useHotkey';
import { prefChanged } from '../../services/settings/cloudPrefs';
import { ChevronLeft, ChevronRight, ListTodo, Plus } from 'lucide-react';
import { useAppBar } from '../../components/layout/AppBarContext';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { TimeGrid, type Range } from '../../components/timebox/TimeGrid';
import { TimeBlockModal, type TimeBlockDraft } from '../../components/timebox/TimeBlockModal';
import { DayOverview } from '../../components/timebox/DayOverview';
import { TodoPanel } from '../../components/timebox/TodoPanel';
import { TodoModal } from '../../components/timebox/TodoModal';
import { parseDayKey } from '../../components/timebox/todoUtils';
import { useTodos } from '../../services/timebox/todos';
import { DAY_MIN, shiftDays } from '../../components/timebox/timeboxUtils';
import type { TimeBlock, Todo } from '../../types/models';
import { cn } from '../../utils/cn';
import { useTimeBlocks } from '../../services/timebox/timeBlocks';
import { dayKey, startOfDay } from '../../utils/date';

type View = 'day' | 'week';

const TODOS_KEY = 'qubitmind:v1:timebox:showTodos';
/** Wochenansicht: so viele Tage ab dem ersten sichtbaren (standardmäßig heute) */
const WEEK_DAYS = 7;
/** Trackpad/Mausrad horizontal: so viele Pixel verschieben die Ansicht um einen Tag */
const WHEEL_PX_PER_DAY = 70;

const dayLabelFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const weekdayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });
const dayMonthFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });
const monthFmt = new Intl.DateTimeFormat('de-DE', { month: 'long' });
const monthYearFmt = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
const yearFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });

const DAY_MS = 86_400_000;
/** Tage zwischen zwei Tagesanfängen (sommerzeitfest gerundet) */
const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);

/** „Heute“, „Morgen“, „Gestern“ oder der Wochentag */
function relativeDayName(d: Date): string {
  const diff = daysBetween(new Date(), d);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Morgen';
  if (diff === -1) return 'Gestern';
  return weekdayFmt.format(d);
}

/**
 * TimeBox › TimeBox: Zeitfenster über den Tag verteilen (Time-Boxing), Tages- oder Wochenansicht.
 * Die Wochenansicht zeigt 7 Tage ab dem ersten sichtbaren Tag – standardmäßig heute ganz links.
 * Mit Pfeilen, horizontalem Scrollen (Trackpad/Shift+Mausrad), Wischen oder ←/→ verschieben.
 * Neue Fenster über „+“ oder durch Ziehen mit gedrückter Maus im Raster.
 */
export function TimeBoxPage() {
  useAppBar(undefined);
  const blocks = useTimeBlocks();
  const todos = useTodos();
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const editingTodo = todos.find((t) => t.id === editingTodoId) ?? null;
  // Smartphone: immer Tagesansicht (eine Spalte) mit scrollbarer Tagesleiste darüber
  const mobile = useMediaQuery('(max-width: 767px)');
  const [viewPref, setView] = useState<View>('week');
  const view: View = mobile ? 'day' : viewPref;
  /** Tagesansicht: gewählter Tag · Wochenansicht: erster (linker) Tag */
  const [anchor, setAnchor] = useState(() => startOfDay());
  /** Zählt „Heute“-Klicks, damit die Tagesleiste auch dann zurückspringt, wenn heute schon gewählt ist */
  const [todayNonce, setTodayNonce] = useState(0);
  const [draft, setDraft] = useState<TimeBlockDraft | null>(null);
  // Todo-Leiste ein-/ausblenden (gemerkt); auf großen Bildschirmen standardmäßig sichtbar
  const [showTodos, setShowTodos] = useState(() => {
    const saved = localStorage.getItem(TODOS_KEY);
    return saved === null ? window.innerWidth >= 1024 : saved === '1';
  });
  const toggleTodos = () =>
    setShowTodos((v) => {
      localStorage.setItem(TODOS_KEY, v ? '0' : '1');
      prefChanged();
      return !v;
    });

  const days = useMemo(
    () => (view === 'day' ? [anchor] : Array.from({ length: WEEK_DAYS }, (_, i) => shiftDays(anchor, i))),
    [view, anchor],
  );

  const shift = (n: number) => {
    if (n) setAnchor((a) => shiftDays(a, n));
  };
  /** Pfeile: Tag ±1, Woche ±7 Tage */
  const step = (dir: -1 | 1) => shift(dir * (view === 'day' ? 1 : WEEK_DAYS));
  const goToday = () => {
    setAnchor(startOfDay());
    setTodayNonce((n) => n + 1);
  };
  const isTodayFirst = dayKey(anchor) === dayKey(new Date());

  // Tastatur: ←/→ verschiebt um einen Tag, T springt zu heute (nicht beim Tippen oder in Dialogen)
  useKeydown((e) => {
    if (draft || editingTodo || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
    if (e.key === 'ArrowLeft') shift(-1);
    else if (e.key === 'ArrowRight') shift(1);
    else if (e.key.toLowerCase() === 't' && !e.shiftKey) goToday();
  });

  // Trackpad / Shift+Mausrad horizontal: Tage seitlich durchscrollen (wie ein endloser Kalender)
  const gridWrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = gridWrap.current;
    if (!el || mobile) return;
    let acc = 0;
    let reset = 0;
    const onWheel = (e: WheelEvent) => {
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (Math.abs(dx) <= (e.shiftKey ? 0 : Math.abs(e.deltaY))) return;
      e.preventDefault(); // kein „Zurück“-Wischen des Browsers
      acc += dx;
      window.clearTimeout(reset);
      reset = window.setTimeout(() => (acc = 0), 200);
      const n = Math.trunc(acc / WHEEL_PX_PER_DAY);
      if (n) {
        acc -= n * WHEEL_PX_PER_DAY;
        setAnchor((a) => shiftDays(a, n));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.clearTimeout(reset);
    };
  }, [mobile]);

  // Wischen im Raster: Tagesansicht ±1 Tag, Woche um so viele Tage, wie gewischt wurde
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    swipe.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
    const colW = (gridWrap.current?.clientWidth ?? 700) / days.length;
    const n = view === 'day' ? 1 : Math.max(1, Math.round(Math.abs(dx) / colW));
    shift(dx < 0 ? n : -n);
  };

  const label =
    view === 'day' ? dayLabelFmt.format(anchor) : `${shortFmt.format(days[0])} – ${yearFmt.format(days[days.length - 1])}`;

  /** „+“: am gewählten Tag (bzw. heute, falls sichtbar) ab der nächsten vollen Stunde, 1 Stunde lang */
  const createNew = (title?: string, description?: string) => {
    const today = startOfDay();
    const day = days.some((d) => dayKey(d) === dayKey(today)) ? today : days[0];
    const isToday = dayKey(day) === dayKey(today);
    const start = isToday ? Math.min(DAY_MIN - 60, (new Date().getHours() + 1) * 60) : 9 * 60;
    setDraft({ day, startMin: start, endMin: start + 60, title, description });
  };

  /**
   * Todo als Zeitfenster einplanen: Titel/Beschreibung übernehmen.
   * Deadline mit Uhrzeit → die Stunde direkt davor, sonst ab der nächsten vollen Stunde.
   */
  const planTodo = (todo: Todo) => {
    setEditingTodoId(null);
    if (todo.due_date && todo.due_time) {
      const [h, m] = todo.due_time.split(':').map(Number);
      const end = Math.max(60, h * 60 + m);
      setDraft({ day: parseDayKey(todo.due_date), startMin: end - 60, endMin: end, title: todo.title, description: todo.description });
    } else createNew(todo.title, todo.description);
  };

  const preview: Range | null = draft && 'day' in draft ? draft : null;

  return (
    // Volle Höhe (AppLayout „bleed“): Raster füllt den Platz bis zum unteren Abstand
    <div className="flex min-h-0 flex-1 flex-col">
      {mobile ? (
        <header className="mb-3 flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-accent-fg">{relativeDayName(anchor)}</p>
            <h1 className="truncate text-[1.625rem] font-semibold leading-tight tracking-[-0.03em]">{dayMonthFmt.format(anchor)}</h1>
          </div>
          {!isTodayFirst && (
            <button
              type="button"
              onClick={goToday}
              className="h-10 shrink-0 rounded-full bg-ink/[0.06] px-4 text-[0.8125rem] font-semibold text-ink animate-fade-in active:bg-ink/[0.12]"
            >
              Heute
            </button>
          )}
          <button
            type="button"
            onClick={toggleTodos}
            aria-pressed={showTodos}
            aria-label={showTodos ? 'Todos ausblenden' : 'Todos einblenden'}
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors',
              showTodos ? 'bg-accent/15 text-accent-fg' : 'bg-ink/[0.06] text-ink active:bg-ink/[0.12]',
            )}
          >
            <ListTodo size={19} />
          </button>
          <button
            type="button"
            onClick={() => createNew()}
            aria-label="Neues Zeitfenster"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_4px_14px_-4px_color-mix(in_srgb,var(--color-brand)_60%,transparent)] transition-transform active:scale-95"
          >
            <Plus size={21} strokeWidth={2.4} />
          </button>
        </header>
      ) : (
        <header className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-[1.75rem] font-semibold tracking-[-0.025em]">TimeBox</h1>
            <p className="truncate text-[0.875rem] text-muted">{label}</p>
          </div>

          {/* Navigation als zusammenhängende Pille: ‹ Heute › */}
          <div className="inline-flex items-center rounded-xl border border-line bg-card p-0.5 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label={view === 'day' ? 'Vorheriger Tag' : 'Eine Woche zurück'}
              title={view === 'day' ? 'Vorheriger Tag (←)' : 'Eine Woche zurück (← für einen Tag)'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={goToday}
              title="Heute (T)"
              className={cn(
                'h-8 rounded-lg px-3 text-[0.8125rem] font-semibold transition-colors',
                isTodayFirst ? 'text-muted' : 'text-ink hover:bg-ink/[0.06]',
              )}
            >
              Heute
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label={view === 'day' ? 'Nächster Tag' : 'Eine Woche vor'}
              title={view === 'day' ? 'Nächster Tag (→)' : 'Eine Woche vor (→ für einen Tag)'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <SegmentedControl
            value={view}
            onChange={setView}
            options={[
              { value: 'day', label: 'Tag' },
              { value: 'week', label: '7 Tage' },
            ]}
          />

          <Button
            variant={showTodos ? 'secondary' : 'ghost'}
            onClick={toggleTodos}
            aria-pressed={showTodos}
            aria-label={showTodos ? 'Todos ausblenden' : 'Todos einblenden'}
            title={showTodos ? 'Todos ausblenden' : 'Todos einblenden'}
            className="rounded-xl"
          >
            <ListTodo size={16} /> <span className="hidden sm:inline">Todos</span>
          </Button>

          <Button variant="primary" onClick={() => createNew()} aria-label="Neues Zeitfenster" className="rounded-xl">
            <Plus size={16} /> <span className="hidden sm:inline">Zeitfenster</span>
          </Button>
        </header>
      )}

      {mobile && <DayStrip selected={anchor} onSelect={setAnchor} blocks={blocks} todayNonce={todayNonce} />}

      {/* Raster + Todo-Leiste: ab lg nebeneinander, darunter Leiste über dem Raster */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        {showTodos && (
          <TodoPanel
            onPlan={planTodo}
            onOpen={(t) => setEditingTodoId(t.id)}
            className="max-h-44 shrink-0 md:max-h-52 lg:order-2 lg:max-h-none lg:w-64"
          />
        )}
        <div
          ref={gridWrap}
          className="flex min-h-0 min-w-0 flex-1 gap-3 overscroll-x-contain"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <TimeGrid
            days={days}
            blocks={blocks}
            preview={preview}
            onSelectRange={(r) => setDraft(r)}
            onOpenBlock={(block) => setDraft({ block })}
            onDropTodo={(r, dropped) => {
              const todo = todos.find((t) => t.id === dropped.id);
              setDraft({ ...r, title: dropped.title, description: todo?.description });
            }}
            todos={todos}
            onOpenTodo={(t) => setEditingTodoId(t.id)}
            hideDayHeading={mobile}
            className="min-h-0 min-w-0 flex-1 rounded-2xl border border-line shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
          />
          {/* Tagesansicht ab Tablet: Übersicht neben dem Raster */}
          {view === 'day' && !mobile && (
            <DayOverview
              day={anchor}
              blocks={blocks}
              todos={todos}
              onOpenBlock={(block) => setDraft({ block })}
              onSelectRange={(r) => setDraft(r)}
              onOpenTodo={(t) => setEditingTodoId(t.id)}
              className="w-64 shrink-0 xl:w-72"
            />
          )}
        </div>
      </div>

      <TimeBlockModal draft={draft} onClose={() => setDraft(null)} />
      <TodoModal todo={editingTodo} onClose={() => setEditingTodoId(null)} onPlan={planTodo} />
    </div>
  );
}

const weekdayShort = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
/** Tagesleiste: so weit lässt sich zurück bzw. vor scrollen (Tage ab heute) */
const STRIP_PAST = 180;
const STRIP_FUTURE = 365;
/** Sichtbare Tage in der Leiste */
const STRIP_VISIBLE = 7;

/**
 * Smartphone: horizontal scrollbare Tagesleiste über dem Tagesraster.
 * Standardmäßig steht heute ganz links (die nächsten 7 Tage sind sichtbar); nach links geht es in die Vergangenheit.
 * Tag antippen wählt ihn; Punkte zeigen Tage mit Zeitfenstern. Darüber der Monat der sichtbaren Tage.
 */
function DayStrip({
  selected,
  onSelect,
  blocks,
  todayNonce,
}: {
  selected: Date;
  onSelect: (d: Date) => void;
  blocks: TimeBlock[];
  todayNonce: number;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  // Erster Tag der Leiste; Index STRIP_PAST = heute
  const [origin] = useState(() => shiftDays(startOfDay(), -STRIP_PAST));
  const days = useMemo(() => Array.from({ length: STRIP_PAST + STRIP_FUTURE + 1 }, (_, i) => shiftDays(origin, i)), [origin]);
  const todayKey = dayKey(startOfDay());
  const selectedKey = dayKey(selected);
  const busy = useMemo(() => new Set(blocks.map((b) => dayKey(new Date(b.start)))), [blocks]);
  const [firstVisible, setFirstVisible] = useState(STRIP_PAST);

  const cellW = () => (scroller.current?.clientWidth ?? 0) / STRIP_VISIBLE;
  const scrollToIndex = (i: number, smooth: boolean) => {
    scroller.current?.scrollTo({ left: Math.max(0, i) * cellW(), behavior: smooth ? 'smooth' : 'auto' });
  };

  // Beim Öffnen: heute ganz links
  useLayoutEffect(() => {
    scrollToIndex(STRIP_PAST, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // „Heute“ gedrückt → zurück an den Anfang (heute links)
  const initialNonce = useRef(todayNonce);
  useEffect(() => {
    if (todayNonce !== initialNonce.current) scrollToIndex(STRIP_PAST, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayNonce]);

  // Gewählter Tag außerhalb des sichtbaren Bereichs (z. B. nach Wischen im Raster) → mitscrollen
  useEffect(() => {
    const el = scroller.current;
    const w = cellW();
    if (!el || !w) return;
    const i = daysBetween(origin, selected);
    const first = Math.round(el.scrollLeft / w);
    if (i < first) scrollToIndex(i - (STRIP_VISIBLE - 1), true);
    else if (i > first + STRIP_VISIBLE - 1) scrollToIndex(i, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  const clampIdx = (i: number) => Math.min(days.length - 1, Math.max(0, i));
  const firstDay = days[clampIdx(firstVisible)];
  const lastDay = days[clampIdx(firstVisible + STRIP_VISIBLE - 1)];
  const thisYear = new Date().getFullYear();
  const monthOf = (d: Date) => (d.getFullYear() === thisYear ? monthFmt : monthYearFmt).format(d);
  const monthLabel =
    firstDay.getMonth() === lastDay.getMonth() ? monthOf(firstDay) : `${monthFmt.format(firstDay)} – ${monthOf(lastDay)}`;

  return (
    <div className="mb-3 rounded-2xl border border-line bg-card px-1 pb-1.5 pt-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
      <p className="px-2.5 pb-1.5 text-[0.75rem] font-semibold text-muted">{monthLabel}</p>
      <div
        ref={scroller}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
        onScroll={(e) => {
          const w = cellW();
          if (w) setFirstVisible(Math.round(e.currentTarget.scrollLeft / w));
        }}
      >
        {days.map((d) => {
          const key = dayKey(d);
          const isSelected = key === selectedKey;
          const isToday = key === todayKey;
          const isPast = key < todayKey;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(d)}
              aria-pressed={isSelected}
              aria-label={dayLabelFmt.format(d)}
              className="flex shrink-0 snap-start justify-center px-0.5"
              style={{ width: `${100 / STRIP_VISIBLE}%` }}
            >
              <span
                className={cn(
                  'flex w-full max-w-[3rem] flex-col items-center gap-1 rounded-2xl py-2 transition-colors duration-150',
                  isSelected
                    ? 'bg-accent text-accent-ink shadow-[0_4px_14px_-6px_color-mix(in_srgb,var(--color-brand)_70%,transparent)]'
                    : isToday
                      ? 'bg-accent/10 text-accent-fg'
                      : 'active:bg-ink/[0.06]',
                )}
              >
                <span
                  className={cn(
                    'text-[0.625rem] font-semibold uppercase tracking-[0.06em]',
                    isSelected ? 'text-accent-ink/75' : isToday ? 'text-accent-fg' : 'text-muted',
                  )}
                >
                  {weekdayShort.format(d).replace('.', '')}
                </span>
                <span
                  className={cn(
                    'text-[1.0625rem] font-semibold leading-none tabular-nums',
                    !isSelected && !isToday && (isPast ? 'text-ink/45' : 'text-ink'),
                  )}
                >
                  {d.getDate()}
                </span>
                <span
                  className={cn(
                    'h-1 w-1 rounded-full',
                    busy.has(key) ? (isSelected ? 'bg-accent-ink/70' : 'bg-accent-fg/80') : 'bg-transparent',
                  )}
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
