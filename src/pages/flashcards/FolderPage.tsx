import { useParams, useNavigate } from 'react-router-dom';
import { FileInput, FolderInput, FolderPlus, MoreHorizontal, Pencil, Plus, Share, Trash2 } from 'lucide-react';
import { useLibrary } from '../../hooks/useDeckOverview';
import { countDeep, folderPath } from '../../utils/folderTree';
import { PageHeader } from '../../components/ui/PageHeader';
import { Breadcrumbs } from '../../components/ui/Breadcrumbs';
import { Button } from '../../components/ui/Button';
import { Menu } from '../../components/ui/Menu';
import { EmptyState } from '../../components/ui/EmptyState';
import { DeckTile, FolderTile, SectionTitle, TileGrid, starItem } from '../../components/library/Tiles';
import { StarButton } from '../../components/library/StarButton';
import { DeadlineBadge } from '../../components/library/Deadline';
import { useLibraryActions } from '../../components/library/LibraryActions';
import { useAppBar } from '../../components/layout/AppBarContext';
import { IconPicker } from '../../components/icons/IconPicker';
import { useRepository } from '../../services/repository/RepositoryProvider';

export function FolderPage() {
  const { folderId = '' } = useParams();
  const navigate = useNavigate();
  const { data } = useLibrary();
  const actions = useLibraryActions();
  const { repo, invalidate } = useRepository();
  const current = data?.tree.byId.get(folderId)?.folder;
  useAppBar(current?.name ?? 'Ordner', current?.parent_id ? `/folder/${current.parent_id}` : '/library');
  if (!data) return null;

  const node = data.tree.byId.get(folderId);
  if (!node) {
    return (
      <EmptyState title="Ordner nicht gefunden" action={<Button onClick={() => navigate('/flashcards')}>Zu den Karteikarten</Button>}>
        Dieser Ordner existiert nicht (mehr).
      </EmptyState>
    );
  }
  const { folder } = node;
  const path = folderPath(data.folders, folder.id).slice(0, -1);
  const { decks, folders } = countDeep(node);
  const empty = node.children.length === 0 && node.decks.length === 0;

  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs path={path} current={folder.name} />}
        icon={
          <IconPicker
            value={folder.icon}
            fallback="folder-open"
            onChange={async (icon) => {
              await repo.updateFolder(folder.id, { icon });
              invalidate();
            }}
          />
        }
        title={folder.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{`${decks} ${decks === 1 ? 'Deck' : 'Decks'}${folders ? ` · ${folders} Unterordner` : ''}`}</span>
            <DeadlineBadge deadline={data.deadlines.get(folder.id)} long />
          </span>
        }
        actions={
          // Smartphone: eine Zeile – „Neues Deck“ breit vorn, die anderen als Symbole
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button onClick={() => actions.newFolder(folder.id)} aria-label="Unterordner" title="Unterordner">
              <FolderPlus size={15} /> <span className="hidden sm:inline">Unterordner</span>
            </Button>
            <Button onClick={() => navigate(`/folder/${folder.id}/import`)} aria-label="Importieren" title="Importieren">
              <FileInput size={15} /> <span className="hidden sm:inline">Importieren</span>
            </Button>
            <Button variant="primary" className="order-first flex-1 justify-center sm:order-none sm:flex-none" onClick={() => actions.newDeck(folder.id)}>
              <Plus size={15} /> Neues Deck
            </Button>
            <StarButton
              starred={!!folder.starred_at}
              onToggle={() => void actions.toggleStar({ kind: 'folder', item: folder })}
              size={17}
              className="h-10 w-10"
            />
            <Menu
              trigger={(p) => (
                <Button {...p} variant="ghost" size="icon" aria-label="Weitere Aktionen">
                  <MoreHorizontal size={17} />
                </Button>
              )}
              items={[
                starItem(!!folder.starred_at, () => void actions.toggleStar({ kind: 'folder', item: folder })),
                { label: 'Bearbeiten', icon: <Pencil />, onSelect: () => actions.renameFolder(folder) },
                { label: 'Verschieben', icon: <FolderInput />, onSelect: () => actions.move({ kind: 'folder', id: folder.id }) },
                { label: 'Exportieren', icon: <Share />, onSelect: () => actions.exportFolder(folder) },
                { label: 'Ordner löschen', icon: <Trash2 />, onSelect: () => actions.deleteFolder(folder), danger: true },
              ]}
            />
          </div>
        }
      />

      {empty ? (
        <EmptyState
          title="Dieser Ordner ist leer"
          action={
            <>
              <Button onClick={() => actions.newFolder(folder.id)}>
                <FolderPlus size={14} /> Unterordner
              </Button>
              <Button onClick={() => navigate(`/folder/${folder.id}/import`)}>
                <FileInput size={14} /> Text importieren
              </Button>
              <Button variant="primary" onClick={() => actions.newDeck(folder.id)}>
                <Plus size={14} /> Deck anlegen
              </Button>
            </>
          }
        >
          Lege ein Deck oder einen Unterordner an – oder ziehe bestehende Decks aus der Seitenleiste hierher.
        </EmptyState>
      ) : (
        <>
          {node.children.length > 0 && (
            <>
              <SectionTitle>Ordner</SectionTitle>
              <TileGrid>
                {node.children.map((n) => (
                  <FolderTile key={n.folder.id} node={n} deadline={data.deadlines.get(n.folder.id)} />
                ))}
              </TileGrid>
            </>
          )}
          {node.decks.length > 0 && (
            <>
              <SectionTitle>Decks</SectionTitle>
              <TileGrid>
                {node.decks.map((d) => (
                  <DeckTile key={d.id} deck={d} stats={data.statsById.get(d.id)} deadline={data.deadlines.get(d.id)} />
                ))}
              </TileGrid>
            </>
          )}
        </>
      )}
    </>
  );
}
