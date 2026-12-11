import type { Deck, Folder, IconValue } from '../types/models';
import { comparePriority, deadlineIndex } from './deadline';

export interface FolderNode {
  folder: Folder;
  children: FolderNode[];
  decks: Deck[];
}

export interface LibraryTree {
  roots: FolderNode[];
  rootDecks: Deck[];
  byId: Map<string, FolderNode>;
}

export function buildTree(folders: Folder[], decks: Deck[]): LibraryTree {
  // Reihenfolge: Deadline (inkl. geerbter) zuerst, dann markiert, dann alphabetisch – siehe utils/deadline.ts
  const deadlines = deadlineIndex(folders, decks);
  const now = new Date();
  const prio = (x: { id: string; starred_at?: string | null }) => ({ deadline: deadlines.get(x.id), starred: !!x.starred_at });
  const byName = (a: Folder, b: Folder) => comparePriority(prio(a), prio(b), now) || a.name.localeCompare(b.name, 'de');
  const byTitle = (a: Deck, b: Deck) => comparePriority(prio(a), prio(b), now) || a.title.localeCompare(b.title, 'de');
  const byId = new Map<string, FolderNode>();
  for (const f of [...folders].sort(byName)) byId.set(f.id, { folder: f, children: [], decks: [] });

  const roots: FolderNode[] = [];
  for (const node of byId.values()) {
    const parent = node.folder.parent_id ? byId.get(node.folder.parent_id) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  const rootDecks: Deck[] = [];
  for (const d of [...decks].sort(byTitle)) {
    const parent = d.folder_id ? byId.get(d.folder_id) : undefined;
    (parent ? parent.decks : rootDecks).push(d);
  }
  return { roots, rootDecks, byId };
}

/** Pfad von der obersten Ebene bis einschließlich `folderId` */
export function folderPath(folders: Folder[], folderId: string | null | undefined): Folder[] {
  const map = new Map(folders.map((f) => [f.id, f]));
  const path: Folder[] = [];
  let cur = folderId ? map.get(folderId) : undefined;
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    path.unshift(cur);
    cur = cur.parent_id ? map.get(cur.parent_id) : undefined;
  }
  return path;
}

/** IDs des Ordners selbst und aller Nachfahren */
export function descendantIds(folders: Folder[], folderId: string): Set<string> {
  const out = new Set<string>([folderId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of folders) {
      if (f.parent_id && out.has(f.parent_id) && !out.has(f.id)) {
        out.add(f.id);
        added = true;
      }
    }
  }
  return out;
}

export interface FolderOption {
  id: string;
  name: string;
  depth: number;
  icon?: IconValue | null;
}

/** Flache, eingerückte Liste für Auswahlfelder (Tiefensuche) */
export function flattenFolders(tree: LibraryTree, exclude: Set<string> = new Set()): FolderOption[] {
  const out: FolderOption[] = [];
  const walk = (nodes: FolderNode[], depth: number) => {
    for (const n of nodes) {
      if (exclude.has(n.folder.id)) continue;
      out.push({ id: n.folder.id, name: n.folder.name, icon: n.folder.icon, depth });
      walk(n.children, depth + 1);
    }
  };
  walk(tree.roots, 0);
  return out;
}

export function countDeep(node: FolderNode): { decks: number; folders: number } {
  let decks = node.decks.length;
  let folders = node.children.length;
  for (const c of node.children) {
    const sub = countDeep(c);
    decks += sub.decks;
    folders += sub.folders;
  }
  return { decks, folders };
}

export function decksDeep(node: FolderNode): Deck[] {
  return [...node.decks, ...node.children.flatMap(decksDeep)];
}

export function pathLabel(folders: Folder[], folderId: string | null | undefined): string {
  return folderPath(folders, folderId).map((f) => f.name).join(' / ');
}
