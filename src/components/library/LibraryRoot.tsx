import { FolderPlus, Plus } from 'lucide-react';
import type { Library } from '../../hooks/useDeckOverview';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { DeckTile, FolderTile, TileGrid } from './Tiles';
import { useLibraryActions } from './LibraryActions';

/** Oberste Ebene der Bibliothek (Ordner + lose Decks) */
export function LibraryRoot({ data }: { data: Library }) {
  const actions = useLibraryActions();
  const empty = data.tree.roots.length === 0 && data.tree.rootDecks.length === 0;

  if (empty) {
    return (
      <EmptyState
        title="Deine Bibliothek ist leer"
        action={
          <>
            <Button onClick={() => actions.newFolder(null)}>
              <FolderPlus size={15} /> Ordner anlegen
            </Button>
            <Button variant="primary" onClick={() => actions.newDeck(null)}>
              <Plus size={15} /> Erstes Deck
            </Button>
          </>
        }
      >
        Organisiere deine Decks in Ordnern und Unterordnern – z. B. nach Fach und Semester.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      {data.tree.roots.length > 0 && (
        <TileGrid>
          {data.tree.roots.map((n) => (
            <FolderTile key={n.folder.id} node={n} deadline={data.deadlines.get(n.folder.id)} />
          ))}
        </TileGrid>
      )}
      {data.tree.rootDecks.length > 0 && (
        <TileGrid>
          {data.tree.rootDecks.map((d) => (
            <DeckTile key={d.id} deck={d} stats={data.statsById.get(d.id)} deadline={data.deadlines.get(d.id)} />
          ))}
        </TileGrid>
      )}
      <p className="hidden pt-2 text-[0.78125rem] text-muted md:block">
        Tipp: Decks und Ordner per Drag & Drop auf einen Ordner ziehen, um sie zu verschieben.
      </p>
    </div>
  );
}

export function NewButtons() {
  const actions = useLibraryActions();
  return (
    <>
      <Button size="sm" onClick={() => actions.newFolder(null)}>
        <FolderPlus size={15} /> Ordner
      </Button>
      <Button size="sm" onClick={() => actions.newDeck(null)}>
        <Plus size={15} /> Deck
      </Button>
    </>
  );
}
