import type { NewTodoInput, Todo, TodoPatch, UUID } from '../../types/models';
import { uuid } from '../../utils/id';
import { createLocalCollection } from '../storage/localCollection';

/**
 * Speicher für TimeBox-Todos.
 * Phase 1: LocalStorage, reaktiv über useTodos(). Phase 2: Supabase-Tabelle `todos`.
 */
const col = createLocalCollection<Todo>('qubitmind:v1:todos', (t) => ({
  ...t,
  // Felder, die ältere Einträge noch nicht haben
  description: t.description ?? '',
  due_date: t.due_date ?? null,
  due_time: t.due_date ? (t.due_time ?? null) : null,
  tags: Array.isArray(t.tags) ? t.tags : [],
}));

export const todoStore = {
  async create(input: string | NewTodoInput): Promise<Todo> {
    const data = typeof input === 'string' ? { title: input } : input;
    const now = new Date().toISOString();
    const todo: Todo = {
      id: uuid(),
      user_id: null,
      title: data.title,
      description: data.description ?? '',
      due_date: data.due_date ?? null,
      due_time: data.due_date ? (data.due_time ?? null) : null,
      tags: data.tags ?? [],
      done: false,
      completed_at: null,
      created_at: now,
      updated_at: now,
    };
    col.set([todo, ...col.get()]);
    return todo;
  },

  async update(id: UUID, patch: TodoPatch): Promise<void> {
    const now = new Date().toISOString();
    col.set(
      col.get().map((t) => {
        if (t.id !== id) return t;
        const next = { ...t, ...patch };
        return {
          ...next,
          // Uhrzeit ohne Datum ergibt keinen Sinn
          due_time: next.due_date ? next.due_time : null,
          completed_at: patch.done === undefined ? t.completed_at : patch.done ? now : null,
          updated_at: now,
        };
      }),
    );
  },

  async remove(id: UUID): Promise<void> {
    col.set(col.get().filter((t) => t.id !== id));
  },

  async clearDone(): Promise<void> {
    col.set(col.get().filter((t) => !t.done));
  },
};

/** Alle Todos (reaktiv), neueste zuerst */
export const useTodos = col.use;
