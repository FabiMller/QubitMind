import { createContext, useCallback, useContext, useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Card, Deck, Folder } from '../../types/models';
import { useRepository, useRepoQuery } from '../../services/repository/RepositoryProvider';
import { buildTree, descendantIds, flattenFolders } from '../../utils/folderTree';
import { inheritedDeadline } from '../../utils/deadline';
import { FolderFormModal } from './FolderFormModal';
import { MoveDialog } from './MoveDialog';
import { ExportDeckModal, type ExportTarget } from './ExportDeckModal';
import { DeckFormModal } from '../layout/DeckFormModal';

export type LibraryItem = { kind: 'deck'; id: string } | { kind: 'folder'; id: string };

interface LibraryActionsValue {
  newFolder: (parentId: string | null) => void;
  renameFolder: (folder: Folder) => void;
  deleteFolder: (folder: Folder) => Promise<void>;
  newDeck: (folderId: string | null) => void;
  editDeck: (deck: Deck) => void;
  /** Löscht ein Deck samt Karten, Lernverlauf und Bildern (mit Rückfrage) – true wenn gelöscht */
  deleteDeck: (deck: Deck) => Promise<boolean>;
  /** Öffnet den Export-Dialog (Karten als Text in Import-Syntax) */
  exportDeck: (deck: Deck) => void;
  /** Export-Dialog für alle Decks eines Ordners (je Deck eine Überschrift) */
  exportFolder: (folder: Folder) => void;
  /** Stern setzen bzw. entfernen */
  toggleStar: (item: { kind: 'deck'; item: Deck } | { kind: 'folder'; item: Folder } | { kind: 'card'; item: Card }) => Promise<void>;
  /** Öffnet den Verschieben-Dialog */
  move: (item: LibraryItem) => void;
  /** Direktes Verschieben (Drag & Drop) – false bei ungültigem Ziel */
  moveTo: (item: LibraryItem, target: string | null) => Promise<boolean>;
}

const Ctx = createContext<LibraryActionsValue | null>(null);

export function LibraryActionsProvider({ children }: { children: ReactNode }) {
  const { repo, media, invalidate } = useRepository();
  const navigate = useNavigate();
  const location = useLocation();
  const { data } = useRepoQuery(async (r) => ({ folders: await r.listFolders(), decks: await r.listDecks() }));
  const folders = useMemo(() => data?.folders ?? [], [data]);
  const decks = useMemo(() => data?.decks ?? [], [data]);

  const [folderForm, setFolderForm] = useState<{ folder: Folder | null; parentId: string | null } | null>(null);
  const [deckForm, setDeckForm] = useState<{ deck: Deck | null; folderId: string | null } | null>(null);
  const [moving, setMoving] = useState<LibraryItem | null>(null);
  const [exporting, setExporting] = useState<ExportTarget | null>(null);

  const moveTo = useCallback(
    async (item: LibraryItem, target: string | null) => {
      try {
        if (item.kind === 'deck') await repo.updateDeck(item.id, { folder_id: target });
        else {
          if (target && descendantIds(folders, item.id).has(target)) return false;
          await repo.updateFolder(item.id, { parent_id: target });
        }
        invalidate();
        return true;
      } catch (err) {
        console.warn(err);
        return false;
      }
    },
    [repo, invalidate, folders],
  );

  const deleteFolder = useCallback(
    async (folder: Folder) => {
      const parent = folders.find((f) => f.id === folder.parent_id);
      const ok = window.confirm(
        `Ordner „${folder.name}“ löschen?\n\nEnthaltene Decks und Unterordner werden nach „${parent?.name ?? 'Bibliothek'}“ verschoben – es gehen keine Karten verloren.`,
      );
      if (!ok) return;
      await repo.deleteFolder(folder.id);
      invalidate();
      // Nur wenn man gerade im gelöschten Ordner (oder dessen Import) steht: in den übergeordneten Ordner wechseln
      if (location.pathname === `/folder/${folder.id}` || location.pathname.startsWith(`/folder/${folder.id}/`)) {
        navigate(parent ? `/folder/${parent.id}` : '/library', { replace: true });
      }
    },
    [repo, invalidate, folders, location.pathname, navigate],
  );

  const deleteDeck = useCallback(
    async (deck: Deck) => {
      const cards = await repo.listCards(deck.id);
      const ok = window.confirm(
        `Deck „${deck.title}“ mit ${cards.length} ${cards.length === 1 ? 'Karte' : 'Karten'} endgültig löschen?\n\nKarten und Lernverlauf gehen dabei verloren.`,
      );
      if (!ok) return false;
      const mediaIds = cards.flatMap((c) =>
        [...c.front_blocks, ...c.back_blocks].flatMap((b) => (b.type === 'image' ? [b.media_id] : [])),
      );
      await repo.deleteDeck(deck.id);
      await Promise.all(mediaIds.map((id) => media.delete(id).catch(() => undefined)));
      invalidate();
      // Steht man gerade im Deck (oder dessen Import), zum übergeordneten Ordner wechseln
      if (location.pathname.startsWith(`/deck/${deck.id}`)) {
        navigate(deck.folder_id ? `/folder/${deck.folder_id}` : '/library', { replace: true });
      }
      return true;
    },
    [repo, media, invalidate, location.pathname, navigate],
  );

  const toggleStar = useCallback<LibraryActionsValue['toggleStar']>(
    async (t) => {
      const starred_at = t.item.starred_at ? null : new Date().toISOString();
      if (t.kind === 'deck') await repo.updateDeck(t.item.id, { starred_at });
      else if (t.kind === 'folder') await repo.updateFolder(t.item.id, { starred_at });
      else await repo.updateCard(t.item.id, { starred_at });
      invalidate();
    },
    [repo, invalidate],
  );

  const value = useMemo<LibraryActionsValue>(
    () => ({
      newFolder: (parentId) => setFolderForm({ folder: null, parentId }),
      renameFolder: (folder) => setFolderForm({ folder, parentId: folder.parent_id }),
      deleteFolder,
      newDeck: (folderId) => setDeckForm({ deck: null, folderId }),
      editDeck: (deck) => setDeckForm({ deck, folderId: deck.folder_id }),
      deleteDeck,
      exportDeck: (deck) => setExporting({ kind: 'deck', deck }),
      exportFolder: (folder) => setExporting({ kind: 'folder', folder }),
      toggleStar,
      move: setMoving,
      moveTo,
    }),
    [deleteFolder, deleteDeck, moveTo, toggleStar],
  );

  const tree = useMemo(() => buildTree(folders, decks), [folders, decks]);
  const moveOptions = useMemo(
    () => flattenFolders(tree, moving?.kind === 'folder' ? descendantIds(folders, moving.id) : new Set()),
    [tree, moving, folders],
  );
  const movingLabel =
    moving?.kind === 'deck'
      ? decks.find((d) => d.id === moving.id)?.title ?? ''
      : folders.find((f) => f.id === moving?.id)?.name ?? '';
  const movingCurrent =
    moving?.kind === 'deck'
      ? decks.find((d) => d.id === moving.id)?.folder_id ?? null
      : folders.find((f) => f.id === moving?.id)?.parent_id ?? null;

  return (
    <Ctx.Provider value={value}>
      {children}

      <FolderFormModal
        open={folderForm !== null}
        onClose={() => setFolderForm(null)}
        folder={folderForm?.folder}
        parentName={folderForm?.parentId ? folders.find((f) => f.id === folderForm.parentId)?.name : null}
        inherited={folderForm ? inheritedDeadline(folders, folderForm.parentId) : null}
        onSubmit={async (name, icon, deadline) => {
          if (!folderForm) return;
          if (folderForm.folder) {
            await repo.updateFolder(folderForm.folder.id, { name, icon, deadline });
          } else {
            const f = await repo.createFolder({ name, icon, deadline, parent_id: folderForm.parentId });
            navigate(`/folder/${f.id}`);
          }
          invalidate();
        }}
      />

      <DeckFormModal
        open={deckForm !== null}
        onClose={() => setDeckForm(null)}
        deck={deckForm?.deck}
        defaultFolderId={deckForm?.folderId ?? null}
        onSaved={(d) => {
          if (!deckForm?.deck) navigate(`/deck/${d.id}`);
        }}
      />

      <ExportDeckModal target={exporting} onClose={() => setExporting(null)} />

      <MoveDialog
        open={moving !== null}
        onClose={() => setMoving(null)}
        itemLabel={movingLabel}
        options={moveOptions}
        current={movingCurrent}
        onMove={async (target) => {
          if (moving) await moveTo(moving, target);
        }}
      />
    </Ctx.Provider>
  );
}

export function useLibraryActions(): LibraryActionsValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLibraryActions muss innerhalb von <LibraryActionsProvider> verwendet werden');
  return v;
}

/* ---------------- Drag & Drop ---------------- */

const DND_TYPE = 'application/x-qubitmind-item';

export function setDragItem(e: DragEvent, item: LibraryItem) {
  e.dataTransfer.setData(DND_TYPE, JSON.stringify(item));
  e.dataTransfer.effectAllowed = 'move';
}

export function hasDragItem(e: DragEvent): boolean {
  return Array.from(e.dataTransfer.types).includes(DND_TYPE);
}

export function getDragItem(e: DragEvent): LibraryItem | null {
  try {
    const raw = e.dataTransfer.getData(DND_TYPE);
    return raw ? (JSON.parse(raw) as LibraryItem) : null;
  } catch {
    return null;
  }
}
