import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Check, Flag, X } from "lucide-react";
import type { TimeBlock, Todo } from "../../types/models";
import { todoStore } from "../../services/timebox/todos";
import { EntityIcon } from "../icons/EntityIcon";
import { dayKey } from "../../utils/date";
import { cn } from "../../utils/cn";
import {
  DAY_MIN,
  MIN_DURATION,
  SNAP_MIN,
  TODO_DRAG_TYPE,
  atMinutes,
  fmtTime,
  fmtDuration,
  layoutDay,
  minutesOf,
  plannedMinutes,
  type PlacedBlock,
} from "./timeboxUtils";
import { isOverdue } from "./todoUtils";

/** Höhe einer Stunde in der Wochenansicht (px) */
export const HOUR_H = 52;
/** Höhe einer Stunde in der Tagesansicht (px) – höher, damit auch kurze Fenster lesbar sind */
const DAY_HOUR_H = 64;
/** Ab dieser Bewegung (px) gilt ein Mausdruck als Ziehen statt Klick */
const DRAG_THRESHOLD = 4;
/** Touch: so lange (ms) gedrückt halten, bis Ziehen ein Zeitfenster aufspannt statt zu scrollen */
const LONG_PRESS_MS = 380;
/** Touch: bewegt sich der Finger vorher weiter als das (px), wird gescrollt */
const TOUCH_SLOP = 10;
/** Beim Ziehen nahe am oberen/unteren Rand (px) scrollt das Raster automatisch mit */
const AUTOSCROLL_EDGE = 56;
/** Todo-Deadlines erscheinen als Ereignis dieser Länge (ab der Deadline-Uhrzeit) */
const DEADLINE_MIN = 30;
/** Kennung, mit der Todo-Deadlines im gemeinsamen Layout von den Zeitfenstern unterschieden werden */
const TODO_PREFIX = "todo:";

/** Freiraum über der ersten Stundenlinie, damit „00:00“/„12:00“ wie alle Uhrzeiten mittig auf der Linie stehen */
const TOP_PAD = 10;

export interface Range {
  day: Date;
  startMin: number;
  endMin: number;
}

/** Eine Spalte im Raster: ein Tag oder ein Ausschnitt davon (from–to in Minuten) */
interface Segment {
  day: Date;
  from: number;
  to: number;
}

const weekdayFmt = new Intl.DateTimeFormat("de-DE", { weekday: "short" });

/**
 * Kalender-Raster für Time-Boxing.
 * - Mehrere Tage: eine Spalte pro Tag à 24 Stunden (scrollbar)
 * - Ein Tag: eine lange Spalte mit höheren Stunden, breite Zeitfenster zeigen Uhrzeit, Titel und Beschreibung nebeneinander
 * - Vergangene Zeit (vor der Jetzt-Linie, vergangene Tage) ist abgedunkelt
 * - Mit gedrückter Maus über eine Zeitspanne ziehen → neues Zeitfenster (wie im Apple-Kalender)
 * - Doppelklick (Maus) bzw. Tippen (Touch) in eine freie Stelle → 1-Stunden-Fenster
 * - Klick auf einen Block → bearbeiten
 * - Todo-Deadlines: mit Uhrzeit als Markierung im Raster, ohne Uhrzeit in der Zeile unter dem Tageskopf
 */
export function TimeGrid({
  days,
  blocks,
  preview,
  onSelectRange,
  onOpenBlock,
  onDropTodo,
  todos = [],
  onOpenTodo,
  hideDayHeading = false,
  className,
}: {
  days: Date[];
  blocks: TimeBlock[];
  /** Gerade bearbeiteter Entwurf (z. B. während der Dialog offen ist) */
  preview: Range | null;
  onSelectRange: (r: Range) => void;
  onOpenBlock: (b: TimeBlock) => void;
  /** Todo aus der Seitenleiste wurde ins Raster gezogen (1-Stunden-Fenster ab der Drop-Stelle) */
  onDropTodo?: (r: Range, todo: { id: string; title: string }) => void;
  /** Todos mit Deadline werden im Raster angezeigt (erledigte nicht) */
  todos?: Todo[];
  onOpenTodo?: (t: Todo) => void;
  /** Kopf mit Wochentag/Datum ausblenden (z. B. wenn darüber eine Tagesleiste steht) */
  hideDayHeading?: boolean;
  className?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const now = useNow();
  const todayKey = dayKey(now);
  const singleDay = days.length === 1;
  const hourH = singleDay ? DAY_HOUR_H : HOUR_H;

  // Offene Todos mit Deadline je Tag: ganztägige (ohne Uhrzeit) und mit Uhrzeit
  const { allDay, timed } = useMemo(() => {
    const allDay = new Map<string, Todo[]>();
    const timed = new Map<string, Todo[]>();
    for (const t of todos) {
      if (t.done || !t.due_date) continue;
      const map = t.due_time ? timed : allDay;
      map.set(t.due_date, [...(map.get(t.due_date) ?? []), t]);
    }
    return { allDay, timed };
  }, [todos]);
  const showAllDay = days.some((d) => allDay.has(dayKey(d)));

  // Beim Öffnen zur aktuellen Uhrzeit (bzw. 7 Uhr, falls heute nicht sichtbar) scrollen
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const hasToday = days.some((d) => dayKey(d) === todayKey);
    const targetMin = hasToday ? Math.max(0, minutesOf(new Date()) - 90) : 7 * 60;
    el.scrollTop = (targetMin * hourH) / 60;
    // Nur beim Öffnen und beim Wechsel Tag/Woche – beim seitlichen Durchblättern bleibt die Scrollposition
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days.length]);

  const labelCol = singleDay ? "3.25rem" : "3.5rem";
  const cols = `${labelCol} repeat(${days.length}, minmax(0, 1fr))`;

  return (
    <div className={cn("flex min-h-0 flex-col overflow-hidden bg-card", className)}>
      {!hideDayHeading &&
        (singleDay ? (
          // Ein Tag: große Überschrift links mit Zusammenfassung
          <DayTitle day={days[0]} blocks={blocks} isToday={dayKey(days[0]) === todayKey} />
        ) : (
          <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
            <div />
            {days.map((d) => (
              <DayHeading
                key={d.toISOString()}
                day={d}
                isToday={dayKey(d) === todayKey}
                isPast={dayKey(d) < todayKey}
                className={cn("border-l border-line", dayKey(d) === todayKey && "bg-accent/[0.05]")}
              />
            ))}
          </div>
        ))}

      {/* Deadlines ohne Uhrzeit */}
      {showAllDay && (
        <div className="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
          <div className="flex items-start justify-end py-1.5 pr-2 text-muted" title="Deadlines (ganztägig)">
            <Flag size={12} />
          </div>
          {days.map((d) => (
            <div
              key={d.toISOString()}
              className={cn(
                "flex max-h-24 min-w-0 gap-1 overflow-y-auto scrollbar-thin border-l border-line p-1",
                singleDay ? "flex-wrap" : "flex-col",
              )}
            >
              {(allDay.get(dayKey(d)) ?? []).map((t) => (
                <TodoChip key={t.id} todo={t} onOpen={onOpenTodo} className={singleDay ? "max-w-[16rem]" : "w-full"} />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Stunden-Raster */}
      <div ref={scrollRef} data-grid-scroll className="relative min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        <div className="grid" style={{ gridTemplateColumns: cols, height: TOP_PAD + 24 * hourH }}>
          <TimeLabels from={0} to={DAY_MIN} hourH={hourH} divider={false} />
          {days.map((day) => {
            const key = dayKey(day);
            return (
              <DayColumn
                key={day.toISOString()}
                segment={{ day, from: 0, to: DAY_MIN }}
                hourH={hourH}
                blocks={blocks}
                nowMin={key === todayKey ? minutesOf(now) : null}
                pastUntil={key < todayKey ? DAY_MIN : key === todayKey ? minutesOf(now) : 0}
                highlight={!singleDay && key === todayKey}
                preview={preview && dayKey(preview.day) === key ? preview : null}
                onSelectRange={onSelectRange}
                onOpenBlock={onOpenBlock}
                onDropTodo={onDropTodo}
                todos={timed.get(key) ?? []}
                onOpenTodo={onOpenTodo}
                compact={!singleDay}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

const dayTitleFmt = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long" });

/** Tagesansicht: Wochentag + Datum groß links, darunter Anzahl Zeitfenster und verplante Zeit */
function DayTitle({ day, blocks, isToday }: { day: Date; blocks: TimeBlock[]; isToday: boolean }) {
  const count = useMemo(() => layoutDay(blocks, day).length, [blocks, day]);
  const planned = useMemo(() => plannedMinutes(blocks, day), [blocks, day]);
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-3">
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[1.125rem] font-semibold tracking-[-0.02em] text-ink">{dayTitleFmt.format(day)}</h2>
        <p className="text-[0.8125rem] text-muted">
          {count === 0
            ? "Noch nichts geplant"
            : `${count} Zeitfenster · ${fmtDuration(planned)} verplant`}
        </p>
      </div>
      {isToday && (
        <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-1 text-[0.75rem] font-semibold text-accent-fg">Heute</span>
      )}
    </div>
  );
}

/** Wochentag + Tageszahl (heute hervorgehoben) */
function DayHeading({
  day,
  isToday,
  isPast = false,
  className,
}: {
  day: Date;
  isToday: boolean;
  isPast?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-1 py-2.5", className)}>
      <span
        className={cn(
          "text-[0.6563rem] font-semibold uppercase tracking-[0.08em]",
          isToday ? "text-accent-fg" : "text-muted",
          isPast && "opacity-60",
        )}
      >
        {weekdayFmt.format(day).replace(".", "")}
      </span>
      <span
        className={cn(
          "flex h-8 min-w-8 items-center justify-center rounded-full px-1.5 text-[1rem] font-semibold tabular-nums tracking-[-0.01em]",
          isToday
            ? "bg-accent text-accent-ink shadow-[0_4px_14px_-6px_color-mix(in_srgb,var(--color-brand)_70%,transparent)]"
            : isPast
              ? "text-ink/45"
              : "text-ink",
        )}
      >
        {day.getDate()}
      </span>
    </div>
  );
}

function TimeLabels({
  from,
  to,
  hourH,
  divider,
}: {
  from: number;
  to: number;
  hourH: number;
  divider: boolean;
}) {
  const count = (to - from) / 60;
  return (
    <div
      className={cn("relative", divider && "border-l border-line")}
      style={{ marginTop: 0, paddingTop: TOP_PAD }}
    >
      <div className="relative">
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            className={cn(
              "absolute right-2 text-[0.6563rem] font-medium tabular-nums text-muted/80",
              "-translate-y-1/2",
            )}
            style={{ top: i * hourH }}
          >
            {fmtTime(from + i * 60)}
          </span>
        ))}
      </div>
    </div>
  );
}

function DayColumn({
  segment,
  hourH,
  blocks,
  nowMin,
  pastUntil,
  highlight,
  preview,
  onSelectRange,
  onOpenBlock,
  onDropTodo,
  todos,
  onOpenTodo,
  compact,
}: {
  segment: Segment;
  hourH: number;
  blocks: TimeBlock[];
  nowMin: number | null;
  /** Bis zu dieser Minute ist die Zeit vergangen und wird abgedunkelt (0 = nichts, DAY_MIN = ganzer Tag) */
  pastUntil: number;
  /** Spalte dezent hervorheben (heute in der Wochenansicht) */
  highlight: boolean;
  preview: Range | null;
  onSelectRange: (r: Range) => void;
  onOpenBlock: (b: TimeBlock) => void;
  onDropTodo?: (r: Range, todo: { id: string; title: string }) => void;
  /** Todos dieses Tages mit Deadline-Uhrzeit */
  todos: Todo[];
  onOpenTodo?: (t: Todo) => void;
  compact: boolean;
}) {
  const { day, from, to } = segment;
  const pxPerMin = hourH / 60;
  const ref = useRef<HTMLDivElement>(null);
  // Zeitfenster und Todo-Deadlines gemeinsam anordnen: überlappende stehen nebeneinander wie Termine
  const todoById = useMemo(() => new Map(todos.map((t) => [TODO_PREFIX + t.id, t])), [todos]);
  const placed = useMemo(() => {
    const deadlines: TimeBlock[] = todos.map((t) => {
      const [h, m] = (t.due_time ?? "0:0").split(":").map(Number);
      const start = atMinutes(day, h * 60 + m);
      return {
        id: TODO_PREFIX + t.id,
        user_id: null,
        title: t.title,
        description: "",
        icon: null,
        color: "",
        start: start.toISOString(),
        end: new Date(start.getTime() + DEADLINE_MIN * 60_000).toISOString(),
        created_at: "",
        updated_at: "",
      };
    });
    return layoutDay([...blocks, ...deadlines], day).filter(
      (p) => p.endMin > from && p.startMin < to,
    );
  }, [blocks, todos, day, from, to]);
  const [drag, setDrag] = useState<{
    anchor: number;
    current: number;
    y0: number;
    moved: boolean;
    /** per langem Drücken (Touch) gestartet */
    touch: boolean;
  } | null>(null);
  const dragging = useRef(false);
  dragging.current = drag !== null;
  /** Letzte Finger-/Mausposition während des Ziehens (für das automatische Scrollen) */
  const lastY = useRef(0);
  const pressTimer = useRef<number>();
  /** Nach einem Touch-Ziehen: das Loslassen nicht als Wischen (Tageswechsel) werten */
  const suppressSwipe = useRef(false);

  // Touch-Ziehen: Scrollen der Seite unterdrücken (nur mit nicht-passivem Listener möglich)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onTouchMove = (e: TouchEvent) => {
      if (dragging.current && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      el.removeEventListener("touchmove", onTouchMove);
      window.clearTimeout(pressTimer.current);
    };
  }, []);

  // Beim Ziehen nahe am Rand des Rasters automatisch weiterscrollen
  const isDragging = drag !== null;
  useEffect(() => {
    if (!isDragging) return;
    const scroller = ref.current?.closest<HTMLElement>("[data-grid-scroll]");
    if (!scroller) return;
    let raf = 0;
    const tick = () => {
      const rect = scroller.getBoundingClientRect();
      const y = lastY.current;
      const speed =
        y < rect.top + AUTOSCROLL_EDGE
          ? -Math.ceil((rect.top + AUTOSCROLL_EDGE - y) / 6)
          : y > rect.bottom - AUTOSCROLL_EDGE
            ? Math.ceil((y - (rect.bottom - AUTOSCROLL_EDGE)) / 6)
            : 0;
      if (speed) {
        const before = scroller.scrollTop;
        scroller.scrollTop += speed;
        if (scroller.scrollTop !== before) {
          setDrag((d) => (d ? { ...d, current: minuteAt(y), moved: true } : d));
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDragging]);
  /** Startminute, während ein Todo über diese Spalte gezogen wird */
  const [dropMin, setDropMin] = useState<number | null>(null);
  const tap = useRef<{ min: number; x: number; y: number; t: number } | null>(
    null,
  );

  /** Minute (bezogen auf den ganzen Tag) an einer Bildschirm-Y-Position */
  const minuteAt = (clientY: number) => {
    const rect = ref.current!.getBoundingClientRect();
    return Math.max(from, Math.min(to, from + (clientY - rect.top) / pxPerMin));
  };
  const roundSnap = (m: number) =>
    Math.max(from, Math.min(to, Math.round(m / SNAP_MIN) * SNAP_MIN));

  /** Gezogene Spanne → auf die nächste Viertelstunde gerundet (wie im Apple-Kalender), mindestens MIN_DURATION */
  const rangeOf = (a: number, b: number) => {
    let s = roundSnap(Math.min(a, b));
    let e = roundSnap(Math.max(a, b));
    if (e - s < MIN_DURATION) e = Math.min(to, s + MIN_DURATION);
    if (e - s < MIN_DURATION) s = e - MIN_DURATION;
    return { startMin: s, endMin: e };
  };

  /** 1-Stunden-Fenster ab der angeklickten halben Stunde */
  const hourAt = (m: number) => {
    const s = Math.min(to - 60, Math.floor(m / 30) * 30);
    return { startMin: s, endMin: s + 60 };
  };

  /** Drop-Stelle → 1-Stunden-Fenster ab der Viertelstunde (am Tagesende begrenzt) */
  const dropRange = (m: number) => {
    const s = Math.min(DAY_MIN - 60, Math.floor(m / SNAP_MIN) * SNAP_MIN);
    return { startMin: s, endMin: s + 60 };
  };

  /** Minuten-Spanne → Position in dieser Spalte (auf den Ausschnitt begrenzt) */
  const place = (startMin: number, endMin: number) => {
    const s = Math.max(from, startMin);
    const e = Math.min(to, endMin);
    return { top: (s - from) * pxPerMin, height: (e - s) * pxPerMin };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("[data-block]"))
      return;
    const min = minuteAt(e.clientY);
    lastY.current = e.clientY;
    if (e.pointerType === "touch") {
      // Touch: kurzes Tippen → 1-Stunden-Fenster; Ziehen scrollt;
      // gedrückt halten → Fenster erscheint und lässt sich durch Ziehen auf die gewünschte Länge bringen
      tap.current = { min, x: e.clientX, y: e.clientY, t: performance.now() };
      const pointerId = e.pointerId;
      const target = e.currentTarget;
      window.clearTimeout(pressTimer.current);
      pressTimer.current = window.setTimeout(() => {
        const t = tap.current;
        tap.current = null;
        if (!t) return;
        try {
          target.setPointerCapture(pointerId);
        } catch {
          /* Finger schon weg */
        }
        navigator.vibrate?.(12);
        suppressSwipe.current = true;
        setDrag({ anchor: t.min, current: t.min, y0: t.y, moved: false, touch: true });
      }, LONG_PRESS_MS);
      return;
    }
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ anchor: min, current: min, y0: e.clientY, moved: false, touch: false });
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    lastY.current = e.clientY;
    const t = tap.current;
    // Vor Ablauf des langen Drückens bewegt → es wird gescrollt, kein Fenster
    if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) > TOUCH_SLOP) {
      tap.current = null;
      window.clearTimeout(pressTimer.current);
    }
    if (!drag) return;
    const moved = drag.moved || Math.abs(e.clientY - drag.y0) > (drag.touch ? TOUCH_SLOP : DRAG_THRESHOLD);
    setDrag({ ...drag, current: minuteAt(e.clientY), moved });
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    window.clearTimeout(pressTimer.current);
    const t = tap.current;
    tap.current = null;
    if (e.pointerType === "touch" && !drag) {
      if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) < TOUCH_SLOP && performance.now() - t.t < LONG_PRESS_MS) {
        onSelectRange({ day, ...hourAt(t.min) });
      }
      return;
    }
    if (!drag) return;
    if (drag.moved) onSelectRange({ day, ...rangeOf(drag.anchor, drag.current) });
    // Lange gedrückt, aber nicht gezogen → 1-Stunden-Fenster an der Stelle
    else if (drag.touch) onSelectRange({ day, ...hourAt(drag.anchor) });
    setDrag(null);
  };

  const dragRange = drag
    ? drag.moved
      ? rangeOf(drag.anchor, drag.current)
      : drag.touch
        ? hourAt(drag.anchor)
        : null
    : null;
  const previewRange =
    preview && preview.endMin > from && preview.startMin < to ? preview : null;
  const shownPreview =
    dragRange ??
    (dropMin !== null ? dropRange(dropMin) : null) ??
    (previewRange
      ? { startMin: previewRange.startMin, endMin: previewRange.endMin }
      : null);

  return (
    <div className={cn("border-l border-line", highlight && "bg-accent/[0.035]")} style={{ paddingTop: TOP_PAD }}>
      <div
        ref={ref}
        className="relative h-full cursor-crosshair select-none [-webkit-touch-callout:none]"
        style={{
          // Stundenlinien (durchgezogen) und halbe Stunden (dezent)
          backgroundImage: `linear-gradient(to bottom, var(--color-border) 1px, transparent 1px),
          linear-gradient(to bottom, color-mix(in srgb, var(--color-border) 45%, transparent) 1px, transparent 1px)`,
          backgroundSize: `100% ${hourH}px, 100% ${hourH / 2}px`,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          window.clearTimeout(pressTimer.current);
          setDrag(null);
          tap.current = null;
        }}
        // Langes Drücken: kein Kontextmenü (Android) bzw. keine Lupe/Callout (iOS)
        onContextMenu={(e) => {
          if (dragging.current || tap.current) e.preventDefault();
        }}
        onTouchEnd={(e) => {
          if (suppressSwipe.current) {
            suppressSwipe.current = false;
            e.stopPropagation();
          }
        }}
        onDragOver={(e) => {
          if (!onDropTodo || !e.dataTransfer.types.includes(TODO_DRAG_TYPE)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          const m = minuteAt(e.clientY);
          if (dropMin === null || Math.floor(m / SNAP_MIN) !== Math.floor(dropMin / SNAP_MIN)) setDropMin(m);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropMin(null);
        }}
        onDrop={(e) => {
          setDropMin(null);
          const raw = e.dataTransfer.getData(TODO_DRAG_TYPE);
          if (!onDropTodo || !raw) return;
          e.preventDefault();
          try {
            onDropTodo({ day, ...dropRange(minuteAt(e.clientY)) }, JSON.parse(raw));
          } catch {
            /* ungültige Daten ignorieren */
          }
        }}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest("[data-block]")) return;
          onSelectRange({ day, ...hourAt(minuteAt(e.clientY)) });
        }}
      >
        {placed.map((p) => {
          const todo = todoById.get(p.block.id);
          return todo ? (
            <TodoEventView
              key={p.block.id}
              todo={todo}
              placed={p}
              pos={place(p.startMin, p.endMin)}
              onOpen={() => onOpenTodo?.(todo)}
            />
          ) : (
            <BlockView
              key={p.block.id}
              placed={p}
              pos={place(p.startMin, p.endMin)}
              compact={compact}
              onOpen={() => onOpenBlock(p.block)}
            />
          );
        })}

        {shownPreview && (
          <div
            className="pointer-events-none absolute inset-x-1 z-20 rounded-lg border-2 border-dashed border-accent-fg/70 bg-accent/20 px-2 py-1 text-[0.75rem] font-medium tabular-nums text-ink"
            style={place(shownPreview.startMin, shownPreview.endMin)}
          >
            {fmtTime(shownPreview.startMin)} – {fmtTime(shownPreview.endMin)}
          </div>
        )}

        {/* Vergangene Zeit abdunkeln (über den Blöcken, damit auch sie zurücktreten) */}
        {pastUntil > from && (
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-[15] bg-app/45"
            style={{ height: (Math.min(pastUntil, to) - from) * pxPerMin }}
            aria-hidden
          />
        )}

        {nowMin !== null && nowMin >= from && nowMin < to && (
          <div
            className="pointer-events-none absolute inset-x-0 z-30"
            style={{ top: (nowMin - from) * pxPerMin }}
            aria-hidden
          >
            <div className="relative h-0.5 bg-danger shadow-[0_0_6px_color-mix(in_srgb,var(--color-danger)_60%,transparent)]">
              <span className="absolute -left-[5px] -top-1 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-card" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function BlockView({
  placed,
  pos,
  compact,
  onOpen,
}: {
  placed: PlacedBlock;
  pos: { top: number; height: number };
  compact: boolean;
  onOpen: () => void;
}) {
  const { block, startMin, endMin, lane, lanes } = placed;
  const { top, height } = pos;
  const short = height < 34;
  // Tagesansicht ohne Überschneidung: genug Breite für Uhrzeit, Titel und Beschreibung nebeneinander
  const wide = !compact && lanes === 1;
  return (
    <button
      type="button"
      data-block
      onClick={onOpen}
      title={`${block.title} · ${fmtTime(startMin)} – ${fmtTime(endMin)}`}
      className="absolute z-10 flex overflow-hidden rounded-[10px] text-left transition-[filter,transform] hover:brightness-110 active:scale-[0.98]"
      style={{
        top: top + 1,
        height: Math.max(height - 2, 14),
        left: `calc(${(lane / lanes) * 100}% + 2px)`,
        width: `calc(${100 / lanes}% - 4px)`,
        background: `linear-gradient(135deg, color-mix(in srgb, ${block.color} 30%, var(--color-surface)), color-mix(in srgb, ${block.color} 18%, var(--color-surface)))`,
        boxShadow: `inset 3px 0 0 ${block.color}, inset 0 0 0 1px color-mix(in srgb, ${block.color} 22%, transparent)`,
      }}
    >
      {wide ? (
        <WideBlockContent placed={placed} height={height} short={short} />
      ) : (
      <div
        className={cn(
          "min-w-0 flex-1 pl-2 pr-1.5",
          short ? "flex items-center gap-1.5 py-0" : "py-1",
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <EntityIcon
            icon={block.icon}
            fallback="task"
            size={compact ? 12 : 14}
            className="shrink-0"
          />
          <span className="truncate text-[0.75rem] font-semibold leading-tight text-ink">
            {block.title}
          </span>
        </div>
        {!short && (
          <div className="truncate text-[0.6875rem] tabular-nums text-ink/70">
            {fmtTime(startMin)} – {fmtTime(endMin)}
          </div>
        )}
        {!short && !compact && height > 70 && block.description && (
          <div className="mt-0.5 line-clamp-2 text-[0.6875rem] text-ink/60">
            {block.description}
          </div>
        )}
      </div>
      )}
    </button>
  );
}

/**
 * Tagesansicht (breite Spalte): Uhrzeit links, daneben Icon + Titel und Beschreibung, rechts die Dauer.
 * Kurze Fenster: alles in einer Zeile.
 */
function WideBlockContent({ placed, height, short }: { placed: PlacedBlock; height: number; short: boolean }) {
  const { block, startMin, endMin } = placed;
  // So viele Zeilen Beschreibung passen unter den Titel
  const descLines = Math.max(0, Math.floor((height - 30) / 16));
  return (
    <div className={cn("flex min-w-0 flex-1 gap-3 pl-3 pr-2.5", short ? "items-center" : "items-start py-1.5")}>
      <span className="w-[5.75rem] shrink-0 text-[0.75rem] font-medium leading-5 tabular-nums text-ink/70">
        {fmtTime(startMin)} – {fmtTime(endMin)}
      </span>
      <div className={cn("min-w-0 flex-1", short && "flex items-center gap-2")}>
        <div className="flex min-w-0 items-center gap-1.5">
          <EntityIcon icon={block.icon} fallback="task" size={15} className="shrink-0" />
          <span className="truncate text-[0.8125rem] font-semibold leading-5 text-ink">{block.title}</span>
        </div>
        {block.description &&
          (short ? (
            <span className="min-w-0 truncate text-[0.75rem] text-ink/60">{block.description}</span>
          ) : (
            descLines > 0 && (
              <p
                className="mt-0.5 overflow-hidden whitespace-pre-line text-[0.75rem] leading-4 text-ink/60"
                style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: descLines }}
              >
                {block.description}
              </p>
            )
          ))}
      </div>
      {!short && (
        <span className="hidden shrink-0 rounded-full bg-ink/[0.07] px-2 text-[0.6875rem] sm:inline font-medium leading-5 tabular-nums text-ink/70">
          {fmtDuration(endMin - startMin)}
        </span>
      )}
    </div>
  );
}

/** Todo mit Deadline-Uhrzeit als Ereignis: beginnt genau zur Deadline, gestrichelter Rand */
function TodoEventView({
  todo,
  placed,
  pos,
  onOpen,
}: {
  todo: Todo;
  placed: PlacedBlock;
  pos: { top: number; height: number };
  onOpen: () => void;
}) {
  const { lane, lanes } = placed;
  const overdue = isOverdue(todo);
  const short = pos.height < 34;
  return (
    <div
      data-block
      title={`Deadline ${todo.due_time} · ${todo.title}${todo.description ? `\n${todo.description}` : ""}`}
      className={cn(
        "group/todo absolute z-10 flex overflow-hidden rounded-lg border border-dashed bg-card",
        overdue ? "border-danger/80" : "border-accent-fg/80",
      )}
      style={{
        top: pos.top + 1,
        height: Math.max(pos.height - 2, 18),
        left: `calc(${(lane / lanes) * 100}% + 2px)`,
        width: `calc(${100 / lanes}% - 4px)`,
      }}
    >
      <div className={cn("flex min-w-0 flex-1 gap-1 px-1", short ? "items-center" : "items-start py-0.5")}>
        <button
          type="button"
          onClick={() => void todoStore.update(todo.id, { done: true })}
          aria-label={`„${todo.title}“ als erledigt markieren`}
          className="group/check flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
        >
          <span className="flex h-3 w-3 items-center justify-center rounded-full border-[1.5px] border-muted/80 text-transparent group-hover/check:border-accent-fg group-hover/check:text-accent-fg">
            <Check size={8} strokeWidth={3.5} />
          </span>
        </button>
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
          <span className="block truncate text-[0.75rem] font-semibold leading-4 text-ink">{todo.title}</span>
          {!short && (
            <span className={cn("flex items-center gap-0.5 text-[0.6875rem] tabular-nums leading-4", overdue ? "text-danger" : "text-muted")}>
              <Flag size={9} /> {todo.due_time}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm(`Aufgabe „${todo.title}“ löschen?`)) void todoStore.remove(todo.id);
          }}
          aria-label={`„${todo.title}“ löschen`}
          title="Aufgabe löschen"
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-muted hover:bg-danger/15 hover:text-danger [@media(hover:hover)]:hidden [@media(hover:hover)]:group-hover/todo:flex"
        >
          <X size={11} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}

/** Todo-Deadline als kleiner Chip: Kreis zum Abhaken, Titel (Klick → bearbeiten), × zum Löschen */
function TodoChip({
  todo,
  onOpen,
  showTime,
  className,
}: {
  todo: Todo;
  onOpen?: (t: Todo) => void;
  showTime?: boolean;
  className?: string;
}) {
  const overdue = isOverdue(todo);
  return (
    <div
      data-block
      className={cn(
        "group/todo flex h-5 min-w-0 items-center gap-1 rounded-md border bg-card pl-0.5 pr-0.5 text-[0.6875rem] leading-none shadow-sm",
        overdue ? "border-danger/60" : "border-line",
        className,
      )}
      title={`Deadline: ${todo.title}${todo.due_time ? ` · ${todo.due_time}` : ""}${todo.description ? `\n${todo.description}` : ""}`}
    >
      <button
        type="button"
        onClick={() => void todoStore.update(todo.id, { done: true })}
        aria-label={`„${todo.title}“ als erledigt markieren`}
        className="group/check flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
      >
        <span className="flex h-3 w-3 items-center justify-center rounded-full border-[1.5px] border-muted/70 text-transparent group-hover/check:border-accent-fg group-hover/check:text-accent-fg">
          <Check size={8} strokeWidth={3.5} />
        </span>
      </button>
      <button
        type="button"
        onClick={() => onOpen?.(todo)}
        className="flex min-w-0 flex-1 items-center gap-1 text-left"
      >
        <span className="truncate font-medium text-ink">{todo.title}</span>
        {showTime && todo.due_time && (
          <span className={cn("shrink-0 tabular-nums", overdue ? "text-danger" : "text-muted")}>{todo.due_time}</span>
        )}
      </button>
      <button
        type="button"
        onClick={() => {
          if (window.confirm(`Aufgabe „${todo.title}“ löschen?`)) void todoStore.remove(todo.id);
        }}
        aria-label={`„${todo.title}“ löschen`}
        title="Aufgabe löschen"
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-muted hover:bg-danger/15 hover:text-danger [@media(hover:hover)]:hidden [@media(hover:hover)]:group-hover/todo:flex"
      >
        <X size={11} strokeWidth={2.5} />
      </button>
    </div>
  );
}

/** Aktuelle Zeit, regelmäßig aktualisiert (für die Jetzt-Linie) */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
