import type { NewTimeBlockInput, TimeBlock, TimeBlockPatch, UUID } from '../../types/models';
import { uuid } from '../../utils/id';
import { createLocalCollection } from '../storage/localCollection';

/**
 * Speicher für TimeBox-Zeitblöcke.
 * Phase 1: LocalStorage (Key unten), reaktiv über useTimeBlocks().
 * Phase 2: gleiche Funktionen gegen eine Supabase-Tabelle `time_blocks` tauschen.
 */
const col = createLocalCollection<TimeBlock>('qubitmind:v1:timeBlocks');

export const timeBlockStore = {
  async create(input: NewTimeBlockInput): Promise<TimeBlock> {
    const now = new Date().toISOString();
    const block: TimeBlock = {
      id: uuid(),
      user_id: input.user_id ?? null,
      title: input.title,
      description: input.description ?? '',
      icon: input.icon ?? null,
      color: input.color,
      start: input.start,
      end: input.end,
      created_at: now,
      updated_at: now,
    };
    col.set([...col.get(), block]);
    return block;
  },

  async update(id: UUID, patch: TimeBlockPatch): Promise<void> {
    col.set(col.get().map((b) => (b.id === id ? { ...b, ...patch, updated_at: new Date().toISOString() } : b)));
  },

  async remove(id: UUID): Promise<void> {
    col.set(col.get().filter((b) => b.id !== id));
  },
};

/** Alle Zeitblöcke (reaktiv) */
export const useTimeBlocks = col.use;
