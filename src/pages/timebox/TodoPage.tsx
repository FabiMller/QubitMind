import { useMemo, useState } from 'react';
import { prefChanged } from '../../services/settings/cloudPrefs';
import { Check, ChevronDown, Flag, X } from 'lucide-react';
import { useAppBar } from '../../components/layout/AppBarContext';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { TagChip, TodoModal } from '../../components/timebox/TodoModal';
import { TodoQuickAdd } from '../../components/timebox/TodoQuickAdd';
import {
  allTags,
  dueLabel,
  groupByDue,
  isDueToday,
  isOverdue,
  sortTodos,
  type TodoGroup,
  type TodoSort,
} from '../../components/timebox/todoUtils';
import { todoStore, useTodos } from '../../services/timebox/todos';
import type { Todo } from '../../types/models';
import { dayKey } from '../../utils/date';
import { cn } from '../../utils/cn';

type Filter = 'all' | 'today' | 'scheduled';

const SORT_KEY = 'qubitmind:v1:todos:sort';

/**
 * TimeBox › Todos: Aufgabenliste ähnlich Apple Erinnerungen.
 * Schnelleingabe mit #tags, Filter (Alle/Heute/Geplant/Tag), Sortierung nach Deadline (gruppiert), Erstellung oder Titel.
 * Klick auf eine Aufgabe öffnet den Dialog für Beschreibung, Deadline und Tags.
 */
export function TodoPage() {
  useAppBar('Todos');
  const todos = useTodos();
  const [showDone, setShowDone] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSortState] = useState<TodoSort>(() => (localStorage.getItem(SORT_KEY) as TodoSort | null) ?? 'due');
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = todos.find((t) => t.id === editingId) ?? null;

  const setSort = (s: TodoSort) => {
    localStorage.setItem(SORT_KEY, s);
    prefChanged();
    setSortState(s);
  };

  const tags = useMemo(() => allTags(todos), [todos]);
  const activeTag = tag ? (tags.find((t) => t.toLowerCase() === tag.toLowerCase()) ?? null) : null;

  const visible = useMemo(
    () =>
      todos.filter(
        (t) =>
          (!activeTag || t.tags.some((x) => x.toLowerCase() === activeTag.toLowerCase())) &&
          (filter === 'all' || (filter === 'today' ? isDueToday(t) : !!t.due_date)),
      ),
    [todos, filter, activeTag],
  );
  const open = useMemo(() => visible.filter((t) => !t.done), [visible]);
  const done = useMemo(
    () => visible.filter((t) => t.done).sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '')),
    [visible],
  );
  const groups: TodoGroup[] = useMemo(
    () => (sort === 'due' ? groupByDue(open) : [{ key: 'all', label: '', items: sortTodos(open, sort) }]),
    [open, sort],
  );

  const counts = useMemo(() => {
    const o = todos.filter((t) => !t.done);
    return { all: o.length, today: o.filter((t) => isDueToday(t)).length, scheduled: o.filter((t) => t.due_date).length };
  }, [todos]);

  /** Ohne eigene Planung: im Filter „Heute“/„Geplant“ → Deadline heute (sonst wäre sie gleich unsichtbar); aktiver Tag wird übernommen */
  const quickDefaults = (planned: boolean) => ({
    due_date: planned || filter === 'all' ? undefined : dayKey(new Date()),
    tags: activeTag ? [activeTag] : [],
  });

  return (
    <div className="mx-auto max-w-2xl">
      <header className="mb-5">
        <h1 className="text-[1.5rem] font-semibold tracking-[-0.025em] md:text-[1.75rem]">Todos</h1>
        <p className="text-[0.875rem] text-muted">
          {counts.all === 0 ? 'Alles erledigt' : `${counts.all} offen`}
          {counts.today > 0 && ` · ${counts.today} heute fällig`}
        </p>
      </header>

      <TodoQuickAdd className="mb-4" autoFocus={window.innerWidth >= 768} defaults={quickDefaults} />

      {/* Filter & Sortierung */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl<Filter>
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: <>Alle <Count n={counts.all} /></> },
            { value: 'today', label: <>Heute <Count n={counts.today} /></> },
            { value: 'scheduled', label: <>Geplant <Count n={counts.scheduled} /></> },
          ]}
        />
        <label className="flex items-center gap-1.5 text-[0.75rem] text-muted">
          Sortieren:
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as TodoSort)}
            className="h-7 rounded-md border border-line bg-card px-1.5 text-[0.75rem] text-ink focus:outline-none focus:ring-2 focus:ring-accent/50"
          >
            <option value="due">Deadline (nächste zuerst)</option>
            <option value="created">Neueste zuerst</option>
            <option value="title">Titel</option>
          </select>
        </label>
      </div>

      {tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <TagChip key={t} tag={t} active={activeTag === t} onClick={() => setTag(activeTag === t ? null : t)} />
          ))}
        </div>
      )}

      {open.length > 0 ? (
        <div className="space-y-4">
          {groups.map((g) => (
            <section key={g.key}>
              {g.label && (
                <h2
                  className={cn(
                    'mb-1.5 px-1 text-[0.8125rem] font-semibold',
                    g.tone === 'danger' ? 'text-danger' : g.tone === 'accent' ? 'text-accent-fg' : 'text-ink/80',
                  )}
                >
                  {g.label} <span className="font-normal text-muted">{g.items.length}</span>
                </h2>
              )}
              <ul className="overflow-hidden rounded-2xl border border-line bg-card">
                {g.items.map((t) => (
                  <TodoRow key={t.id} todo={t} onOpen={() => setEditingId(t.id)} onTag={setTag} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-card/50 px-6 py-10 text-center text-[0.875rem] text-muted">
          {todos.length === 0
            ? 'Noch keine Aufgaben – leg oben die erste an.'
            : filter === 'today'
              ? 'Heute ist nichts mehr fällig.'
              : 'Keine offenen Aufgaben. Stark!'}
        </div>
      )}

      {done.length > 0 && (
        <section className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowDone((v) => !v)}
              className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-muted hover:text-ink"
              aria-expanded={showDone}
            >
              <ChevronDown size={16} className={cn('transition-transform', !showDone && '-rotate-90')} />
              Erledigt ({done.length})
            </button>
            <Button size="sm" variant="ghost" onClick={() => void todoStore.clearDone()}>
              Erledigte löschen
            </Button>
          </div>
          {showDone && (
            <ul className="overflow-hidden rounded-2xl border border-line bg-card">
              {done.map((t) => (
                <TodoRow key={t.id} todo={t} onOpen={() => setEditingId(t.id)} onTag={setTag} />
              ))}
            </ul>
          )}
        </section>
      )}

      <TodoModal todo={editing} onClose={() => setEditingId(null)} />
    </div>
  );
}

function Count({ n }: { n: number }) {
  return n > 0 ? <span className="tabular-nums text-muted">{n}</span> : null;
}

function TodoRow({ todo, onOpen, onTag }: { todo: Todo; onOpen: () => void; onTag: (tag: string) => void }) {
  const label = dueLabel(todo);
  const overdue = isOverdue(todo);
  const today = !overdue && todo.due_date === dayKey(new Date());
  const hasMeta = !!label || todo.tags.length > 0;

  return (
    <li className="group flex items-start gap-3 border-b border-line px-3 py-2 last:border-b-0 md:px-4">
      <button
        type="button"
        role="checkbox"
        aria-checked={todo.done}
        aria-label={todo.done ? 'Als offen markieren' : 'Als erledigt markieren'}
        onClick={() => void todoStore.update(todo.id, { done: !todo.done })}
        className={cn(
          'mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
          todo.done ? 'border-accent bg-accent text-accent-ink' : 'border-muted/60 hover:border-accent-fg',
        )}
      >
        {todo.done && <Check size={12} strokeWidth={3} />}
      </button>

      <div className="min-w-0 flex-1">
        <button type="button" onClick={onOpen} title="Bearbeiten" className="block w-full min-w-0 py-0.5 text-left">
          <span className={cn('block truncate text-[0.9375rem]', todo.done ? 'text-muted line-through' : 'text-ink')}>
            {todo.title}
          </span>
          {todo.description && <span className="block truncate text-[0.8125rem] text-muted">{todo.description}</span>}
        </button>
        {hasMeta && (
          <div className="mb-0.5 mt-0.5 flex flex-wrap items-center gap-1.5">
            {label && (
              <button
                type="button"
                onClick={onOpen}
                title="Deadline"
                className={cn(
                  'inline-flex items-center gap-1 text-[0.75rem] tabular-nums',
                  todo.done ? 'text-muted' : overdue ? 'text-danger' : today ? 'text-accent-fg' : 'text-muted',
                )}
              >
                <Flag size={11} /> {label}
              </button>
            )}
            {todo.tags.map((t) => (
              <TagChip key={t} tag={t} size="xs" onClick={() => onTag(t)} />
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => void todoStore.remove(todo.id)}
        aria-label="Aufgabe löschen"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-opacity hover:bg-ink/[0.05] hover:text-danger focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"
      >
        <X size={16} />
      </button>
    </li>
  );
}
