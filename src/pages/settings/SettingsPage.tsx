import { Link } from 'react-router-dom';
import { ChevronRight, CloudOff, PanelLeft } from 'lucide-react';
import { useProfile } from '../../services/account/useProfile';
import { setSpaceVisible, useHiddenSpaces } from '../../services/settings/spaceVisibility';
import { setSidebarHoverExpand, useSidebarHoverExpand } from '../../services/settings/sidebarPrefs';
import { Toggle } from '../../components/ui/Field';
import { PageHeader } from '../../components/ui/PageHeader';
import { Avatar } from '../../components/account/Avatar';
import { useAppBar } from '../../components/layout/AppBarContext';
import { WORKSPACES } from '../../components/layout/WorkspaceSwitcher';
import { cn } from '../../utils/cn';

/**
 * Einstellungen der App – Space-übergreifend (/settings).
 * Oben eine Account-Karte (→ /account), darunter die Auswahl der Spaces fürs Dropdown und die Seitenleiste.
 */
export function SettingsPage() {
  useAppBar('Einstellungen');

  return (
    <>
      <PageHeader title="Einstellungen" />
      <AccountCard />
      <SpacesSection />
      <SidebarSection />
    </>
  );
}

/** Kurze Account-Karte – führt zur Account-Seite */
function AccountCard() {
  const { displayName, profile, signedIn } = useProfile();
  return (
    <Link
      to="/account"
      className="mb-8 flex items-center gap-4 rounded-2xl border border-line bg-card p-4 transition-colors hover:border-ink/15 hover:bg-ink/[0.02]"
    >
      <Avatar name={displayName} size={44} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[0.9375rem] font-semibold">{displayName}</div>
        <div className="flex items-center gap-1.5 truncate text-[0.8125rem] text-muted">
          {profile?.email ? (
            profile.email
          ) : (
            <>
              <CloudOff size={13} className="shrink-0" />
              {signedIn ? 'Angemeldet' : 'Nicht angemeldet · nur auf diesem Gerät'}
            </>
          )}
        </div>
      </div>
      <ChevronRight size={18} className="shrink-0 text-muted" />
    </Link>
  );
}

/** Verhalten der (Desktop-)Seitenleiste */
function SidebarSection() {
  const hoverExpand = useSidebarHoverExpand();
  return (
    <section className="mt-8">
      <h2 className="mb-1 text-[1.0625rem] font-semibold">Seitenleiste</h2>
      <p className="mb-3 text-[0.8125rem] text-muted">Gilt für die eingeklappte Seitenleiste am Computer (einklappen mit dem Symbol oben oder ⌘/Ctrl + B).</p>
      <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-card px-4 py-3.5">
        <PanelLeft size={18} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9062rem] font-medium text-ink">Sidebar beim Hovern öffnen</span>
          <span className="block text-[0.8125rem] text-muted">Fährst du mit der Maus über die eingeklappte Leiste, klappt sie vorübergehend auf.</span>
        </span>
        <Toggle checked={hoverExpand} onChange={setSidebarHoverExpand} label={<span className="sr-only">Sidebar beim Hovern öffnen</span>} />
      </div>
    </section>
  );
}

/** Space-Karten (2 Spalten, abwechselnd links/rechts): Name · Beschreibung · im Dropdown anzeigen */
function SpacesSection() {
  const hidden = useHiddenSpaces();
  const visibleCount = WORKSPACES.length - hidden.length;

  return (
    <section>
      <h2 className="mb-1 text-[1.0625rem] font-semibold">Spaces</h2>
      <p className="mb-3 text-[0.8125rem] text-muted">Wähle aus, welche Spaces im Dropdown-Menü angezeigt werden.</p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {WORKSPACES.map((w) => {
          const visible = !hidden.includes(w.id);
          // Mindestens ein Space muss sichtbar bleiben
          const locked = visible && visibleCount <= 1;
          return (
            <li key={w.id}>
              <label
                title={locked ? 'Mindestens ein Space muss sichtbar bleiben' : undefined}
                className={cn(
                  'flex items-center gap-3.5 rounded-2xl border border-line bg-card px-4 py-3.5 transition-colors',
                  locked ? 'cursor-not-allowed' : 'cursor-pointer hover:border-ink/15',
                )}
              >
                <w.icon size={18} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9062rem] font-medium text-ink">{w.label}</span>
                  <span className="block truncate text-[0.8125rem] text-muted">{w.hint}</span>
                </span>
                <input
                  type="checkbox"
                  checked={visible}
                  disabled={locked}
                  onChange={(e) => setSpaceVisible(w.id, e.target.checked)}
                  className={cn('h-[1.125rem] w-[1.125rem] shrink-0 cursor-pointer accent-[var(--color-brand)]', locked && 'cursor-not-allowed opacity-50')}
                />
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
