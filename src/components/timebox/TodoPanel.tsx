import { useMemo, useState, type DragEvent } from 'react';
import { CalendarPlus, Check, Flag, GripVertical } from 'lucide-react';
import { Link } from 'react-router-dom';
import { todoStore, useTodos } from '../../services/timebox/todos';
import type { Todo } from '../../types/models';
import { cn } from '../../utils/cn';
import { TODO_DRAG_TYPE } from './timeboxUtils';
import { dueLabel, isOverdue, sortTodos } from './todoUtils';
import { TodoQuickAdd } from './TodoQuickAdd';
import { TagChip } from './TodoModal';
import { dayKey } from '../../utils/date';

/**
 * Offene Todos neben dem TimeBox-Raster.
 * Nach Deadline sortiert (nächste zuerst). Ins Raster ziehen oder Kalender-Symbol → neues Zeitfenster;
 * Klick auf den Titel → bearbeiten (Beschreibung, Deadline, Tags).
 */
export function TodoPanel({
  onPlan,
  onOpen,
  className,
}: {
  onPlan: (todo: Todo) => void;
  onOpen: (todo: Todo) => void;
  className?: string;
}) {
  const todos = useTodos();
  const open = useMemo(() => sortTodos(todos.filter((t) => !t.done), 'due'), [todos]);
  return (
    <aside className={cn('flex min-h-0 flex-col overflow-hidden rounded-2xl border border-line bg-card', className)}>
      <div className="flex items-baseline justify-between gap-2 border-b border-line px-3 py-2.5">
        <Link to="/timebox/todos" className="text-[0.875rem] font-semibold hover:text-accent-fg">
          Todos
        </Link>
        <span className="text-[0.75rem] text-muted">{open.length === 0 ? 'Alles erledigt' : `${open.length} offen`}</span>
      </div>

      <TodoQuickAdd compact className="border-b border-line px-2 pb-2 pt-1" />

      {open.length > 0 ? (
        <ul className="min-h-0 flex-1 overflow-y-auto scrollbar-thin py-1">
          {open.map((t) => (
            <TodoItem key={t.id} todo={t} onPlan={() => onPlan(t)} onOpen={() => onOpen(t)} />
          ))}
        </ul>
      ) : (
        <p className="px-3 py-6 text-center text-[0.8125rem] text-muted">Keine offenen Aufgaben.</p>
      )}

      {open.length > 0 && (
        <p className="hidden border-t border-line px-3 py-2 text-[0.6875rem] text-muted/80 lg:block">
          Tipp: Aufgabe in den Kalender ziehen, um ein Zeitfenster dafür anzulegen.
        </p>
      )}
    </aside>
  );
}

function TodoItem({ todo, onPlan, onOpen }: { todo: Todo; onPlan: () => void; onOpen: () => void }) {
  const [dragging, setDragging] = useState(false);
  const label = dueLabel(todo);
  const overdue = isOverdue(todo);
  const today = !overdue && todo.due_date === dayKey(new Date());

  const onDragStart = (e: DragEvent<HTMLLIElement>) => {
    e.dataTransfer.setData(TODO_DRAG_TYPE, JSON.stringify({ id: todo.id, title: todo.title }));
    e.dataTransfer.setData('text/plain', todo.title);
    e.dataTransfer.effectAllowed = 'copy';
    setDragging(true);
  };

  return (
    <li
      draggable
      onDragStart={onDragStart}
      onDragEnd={() => setDragging(false)}
      className={cn(
        'group flex cursor-grab items-center gap-2 px-2 py-1 active:cursor-grabbing',
        dragging && 'opacity-50',
      )}
    >
      <GripVertical size={14} className="hidden shrink-0 text-muted/50 group-hover:text-muted lg:block" aria-hidden />
      <button
        type="button"
        role="checkbox"
        aria-checked={false}
        aria-label="Als erledigt markieren"
        onClick={() => void todoStore.update(todo.id, { done: true })}
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-muted/60 text-transparent transition-colors hover:border-accent-fg hover:text-accent-fg"
      >
        <Check size={9} strokeWidth={3} />
      </button>
      <button type="button" onClick={onOpen} title="Bearbeiten" className="min-w-0 flex-1 py-1 text-left">
        <span className="block truncate text-[0.8125rem] text-ink">{todo.title}</span>
        {(label || todo.tags.length > 0) && (
          <span className="mt-0.5 flex min-w-0 items-center gap-1 overflow-hidden">
            {label && (
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-0.5 text-[0.6875rem] tabular-nums',
                  overdue ? 'text-danger' : today ? 'text-accent-fg' : 'text-muted',
                )}
              >
                <Flag size={10} /> {label}
              </span>
            )}
            {todo.tags.slice(0, 2).map((t) => (
              <TagChip key={t} tag={t} size="xs" />
            ))}
            {todo.tags.length > 2 && <span className="text-[0.6563rem] text-muted">+{todo.tags.length - 2}</span>}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={onPlan}
        aria-label="Als Zeitfenster einplanen"
        title="Als Zeitfenster einplanen"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-ink/[0.05] hover:text-ink focus:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
      >
        <CalendarPlus size={14} />
      </button>
    </li>
  );
}
