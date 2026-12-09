import { useLibrary } from '../../hooks/useDeckOverview';
import { PageHeader } from '../../components/ui/PageHeader';
import { LibraryRoot, NewButtons } from '../../components/library/LibraryRoot';
import { useAppBar } from '../../components/layout/AppBarContext';

export function LibraryPage() {
  const { data } = useLibrary();
  useAppBar('Bibliothek');
  if (!data) return null;
  return (
    <>
      <PageHeader title="Bibliothek" description={`${data.folders.length} Ordner · ${data.decks.length} Decks`} actions={<NewButtons />} />
      <LibraryRoot data={data} />
    </>
  );
}
