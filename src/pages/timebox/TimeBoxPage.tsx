import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ListTodo, Plus } from 'lucide-react';
import { useAppBar } from '../../components/layout/AppBarContext';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { TimeGrid, type Range } from '../../components/timebox/TimeGrid';
import { TimeBlockModal, type TimeBlockDraft } from '../../components/timebox/TimeBlockModal';
import { TodoPanel } from '../../components/timebox/TodoPanel';
import { TodoModal } from '../../components/timebox/TodoModal';
import { parseDayKey } from '../../components/timebox/todoUtils';
import { useTodos } from '../../services/timebox/todos';
import { DAY_MIN, startOfWeek } from '../../components/timebox/timeboxUtils';
import type { Todo } from '../../types/models';
import { cn } from '../../utils/cn';
import { useTimeBlocks } from '../../services/timebox/timeBlocks';
import { addDays, dayKey, startOfDay } from '../../utils/date';

type View = 'day' | 'week';

const TODOS_KEY = 'qubitmind:v1:timebox:showTodos';

const dayLabelFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
const yearFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * TimeBox › TimeBox: Zeitfenster über den Tag verteilen (Time-Boxing), Tages- oder Wochenansicht.
 * Neue Fenster über „+“ oder durch Ziehen mit gedrückter Maus im Raster.
 */
export function TimeBoxPage() {
  useAppBar(undefined);
  const blocks = useTimeBlocks();
  const todos = useTodos();
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const editingTodo = todos.find((t) => t.id === editingTodoId) ?? null;
  // Smartphone startet in der Tagesansicht
  const [view, setView] = useState<View>(() => (window.innerWidth < 768 ? 'day' : 'week'));
  const [anchor, setAnchor] = useState(() => startOfDay());
  const [draft, setDraft] = useState<TimeBlockDraft | null>(null);
  // Todo-Leiste ein-/ausblenden (gemerkt); auf großen Bildschirmen standardmäßig sichtbar
  const [showTodos, setShowTodos] = useState(() => {
    const saved = localStorage.getItem(TODOS_KEY);
    return saved === null ? window.innerWidth >= 1024 : saved === '1';
  });
  const toggleTodos = () =>
    setShowTodos((v) => {
      localStorage.setItem(TODOS_KEY, v ? '0' : '1');
      return !v;
    });

  const days = useMemo(() => {
    if (view === 'day') return [anchor];
    const monday = startOfWeek(anchor);
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }, [view, anchor]);

  const step = (dir: -1 | 1) => setAnchor((a) => addDays(a, dir * (view === 'day' ? 1 : 7)));

  const label =
    view === 'day' ? dayLabelFmt.format(anchor) : `${shortFmt.format(days[0])} – ${yearFmt.format(days[6])}`;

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
      <header className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <h1 className="text-[1.5rem] font-semibold tracking-[-0.025em] md:text-[1.75rem]">TimeBox</h1>
          <p className="truncate text-[0.875rem] text-muted">{label}</p>
          <p className="mt-0.5 hidden truncate text-[0.75rem] text-muted/80 lg:block">
            Tipp: Mit gedrückter Maus über eine Zeitspanne ziehen · Doppelklick legt eine Stunde an.
          </p>
        </div>

        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" onClick={() => step(-1)} aria-label={view === 'day' ? 'Vorheriger Tag' : 'Vorherige Woche'}>
            <ChevronLeft size={18} />
          </Button>
          <Button size="sm" onClick={() => setAnchor(startOfDay())}>
            Heute
          </Button>
          <Button size="icon" variant="ghost" onClick={() => step(1)} aria-label={view === 'day' ? 'Nächster Tag' : 'Nächste Woche'}>
            <ChevronRight size={18} />
          </Button>
        </div>

        <SegmentedControl
          value={view}
          onChange={setView}
          options={[
            { value: 'day', label: 'Tag' },
            { value: 'week', label: 'Woche' },
          ]}
        />

        <Button
          variant={showTodos ? 'secondary' : 'ghost'}
          onClick={toggleTodos}
          aria-pressed={showTodos}
          aria-label={showTodos ? 'Todos ausblenden' : 'Todos einblenden'}
          title={showTodos ? 'Todos ausblenden' : 'Todos einblenden'}
        >
          <ListTodo size={16} /> <span className="hidden sm:inline">Todos</span>
        </Button>

        <Button variant="primary" onClick={() => createNew()} aria-label="Neues Zeitfenster">
          <Plus size={16} /> <span className="hidden sm:inline">Zeitfenster</span>
        </Button>
      </header>

      {/* Raster + Todo-Leiste: ab lg nebeneinander, darunter Leiste über dem Raster */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        {showTodos && <TodoPanel onPlan={planTodo} onOpen={(t) => setEditingTodoId(t.id)} className={cn('max-h-52 shrink-0 lg:order-2 lg:max-h-none lg:w-64')} />}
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
          className="min-h-0 flex-1 rounded-2xl border border-line"
        />
      </div>

      <TimeBlockModal draft={draft} onClose={() => setDraft(null)} />
      <TodoModal todo={editingTodo} onClose={() => setEditingTodoId(null)} onPlan={planTodo} />
    </div>
  );
}
