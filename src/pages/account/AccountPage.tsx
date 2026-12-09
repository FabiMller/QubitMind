import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Camera, Cloud, LogOut, RefreshCw, Smartphone, Trash2 } from 'lucide-react';
import { syncNow, useSyncStatus } from '../../services/sync/syncEngine';
import { cn } from '../../utils/cn';
import { useNavigate } from 'react-router-dom';
import { signOut, useSession } from '../../services/account/session';
import { removeAvatar, setAvatar } from '../../services/account/avatar';
import { Menu } from '../../components/ui/Menu';
import { Modal } from '../../components/ui/Modal';
import { useProfile } from '../../services/account/useProfile';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { Avatar } from '../../components/account/Avatar';
import { useAppBar } from '../../components/layout/AppBarContext';
import { dateFmt } from '../../utils/date';

/**
 * Account – Space-übergreifend (/account).
 * Erreichbar über den Account unten in der Seitenleiste bzw. den Avatar in der mobilen App-Bar
 * und über die Account-Karte in den Einstellungen.
 */
export function AccountPage() {
  useAppBar('Account', '/settings');

  return (
    <>
      <PageHeader title="Account" />
      <AccountSection />
      <InstallSection />
      <SignOutSection />
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-[1.0625rem] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function AccountSection() {
  const { profile, save, displayName } = useProfile();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.display_name);
    setEmail(profile.email);
  }, [profile]);

  const dirty = !!profile && name.trim() !== profile.display_name;

  const onSave = async () => {
    setBusy(true);
    setError(null);
    try {
      await save({ display_name: name.trim() });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Profil">
      <div className="rounded-2xl border border-line bg-card p-5">
        <div className="mb-5 flex items-center gap-4">
          <AvatarPicker name={name || displayName} />
          <div className="min-w-0">
            <div className="truncate text-[1rem] font-semibold">{name.trim() || displayName}</div>
            <div className="flex items-center gap-1.5 text-[0.8125rem] text-muted">
              <Cloud size={13} />
              <span className="truncate">Angemeldet als {profile?.email}</span>
            </div>
            {profile?.created_at && <div className="text-[0.75rem] text-muted">Erstellt am {dateFmt.format(new Date(profile.created_at))}</div>}
          </div>
        </div>

        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty) void onSave();
          }}
        >
          <Field label="Anzeigename">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Wie sollen wir dich nennen?" maxLength={60} />
          </Field>
          <Field label="E-Mail" hint="Die Anmelde-E-Mail lässt sich nur im Supabase-Dashboard ändern.">
            <Input type="email" value={email} readOnly disabled className="cursor-not-allowed opacity-70" />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button type="submit" variant="primary" disabled={!dirty || busy}>
              {busy ? 'Speichern …' : 'Speichern'}
            </Button>
            {saved && <span className="text-[0.8125rem] text-muted">Gespeichert</span>}
            {error && <span className="text-[0.8125rem] text-danger">{error}</span>}
          </div>
        </form>

        <SyncRow />
      </div>
    </Section>
  );
}

/** Profilbild ändern: Tippen auf den Avatar → Bild wählen bzw. entfernen */
function AvatarPicker({ name }: { name: string }) {
  const { avatarId } = useSession();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pick = () => fileRef.current?.click();
  const badge = (
    <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-ink text-app">
      <Camera size={12} />
    </span>
  );

  return (
    <div className="relative shrink-0">
      {avatarId ? (
        <Menu
          align="left"
          trigger={(p) => (
            <button {...p} type="button" className="relative block rounded-full" aria-label="Profilbild ändern" disabled={busy}>
              <Avatar name={name} size={60} className={cn(busy && 'opacity-50')} />
              {badge}
            </button>
          )}
          items={[
            { label: 'Neues Bild wählen', icon: <Camera />, onSelect: pick },
            { label: 'Bild entfernen', icon: <Trash2 />, danger: true, onSelect: () => void run(removeAvatar) },
          ]}
        />
      ) : (
        <button type="button" onClick={pick} className="relative block rounded-full" aria-label="Profilbild hinzufügen" disabled={busy}>
          <Avatar name={name} size={60} className={cn(busy && 'opacity-50')} />
          {badge}
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void run(() => setAvatar(file));
        }}
      />
      {error && <p className="absolute left-0 top-full mt-1 w-56 text-[0.75rem] text-danger">{error}</p>}
    </div>
  );
}

function InstallSection() {
  return (
    <Section title="Als App installieren">
      <div className="flex gap-4 rounded-2xl border border-line bg-card p-5">
        <Smartphone size={22} className="mt-0.5 shrink-0 text-accent-fg" />
        <div className="space-y-1.5 text-[0.875rem] text-ink/80">
          <p>
            <span className="font-medium text-ink">iPhone / iPad:</span> In Safari auf „Teilen“ tippen → „Zum Home-Bildschirm“.
          </p>
          <p>
            <span className="font-medium text-ink">Android:</span> Im Chrome-Menü „App installieren“ wählen.
          </p>
          <p>
            <span className="font-medium text-ink">Desktop:</span> In Chrome/Edge über das Installieren-Symbol in der Adressleiste.
          </p>
        </div>
      </div>
    </Section>
  );
}

function SignOutSection() {
  const [confirm, setConfirm] = useState(false);
  const navigate = useNavigate();

  return (
    <Section title="Abmelden">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-card p-5">
        <LogOut size={20} className="shrink-0 text-muted" />
        <p className="min-w-0 flex-1 text-[0.875rem] text-ink/80">
          Meldet dich auf diesem Gerät ab.
        </p>
        <Button variant="danger" onClick={() => setConfirm(true)}>
          <LogOut size={15} /> Abmelden
        </Button>
      </div>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Wirklich abmelden?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Abbrechen
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirm(false);
                navigate('/', { replace: true });
                void signOut();
              }}
            >
              Abmelden
            </Button>
          </>
        }
      >
        <p className="text-[0.875rem] text-muted">Du kannst dich jederzeit wieder anmelden.</p>
      </Modal>
    </Section>
  );
}

const syncTime = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

function SyncRow() {
  const sync = useSyncStatus();
  const text =
    sync.state === 'syncing'
      ? 'Wird synchronisiert …'
      : sync.state === 'offline'
        ? `Offline · ${sync.pending} Änderung${sync.pending === 1 ? '' : 'en'} warten auf Upload`
        : sync.state === 'error'
          ? `Synchronisierung fehlgeschlagen${sync.error ? `: ${sync.error}` : ''}`
          : sync.lastSync
            ? `Synchronisiert um ${syncTime.format(sync.lastSync)} Uhr`
            : 'Synchronisierung startet …';

  return (
    <div className="mt-5 flex items-center gap-3 border-t border-line pt-4 text-[0.8125rem]">
      <span
        className={cn(
          'h-2 w-2 shrink-0 rounded-full',
          sync.state === 'error' ? 'bg-danger' : sync.state === 'offline' ? 'bg-muted' : 'bg-accent',
        )}
      />
      <span className={cn('min-w-0 flex-1', sync.state === 'error' ? 'text-danger' : 'text-muted')}>{text}</span>
      <Button size="sm" variant="ghost" disabled={sync.state === 'syncing'} onClick={() => void syncNow()}>
        <RefreshCw size={13} className={cn(sync.state === 'syncing' && 'animate-spin')} /> Jetzt synchronisieren
      </Button>
    </div>
  );
}
