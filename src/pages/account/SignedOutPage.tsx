import { useState, type FormEvent } from 'react';
import { LogIn } from 'lucide-react';
import { Logo } from '../../components/layout/Logo';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { signIn } from '../../services/account/session';
import { isSupabaseConfigured, missingSupabaseEnv } from '../../services/supabase/client';

/**
 * Anmeldeseite – wird statt der App angezeigt, solange man abgemeldet ist.
 * E-Mail + Passwort über Supabase. Keine Registrierung: Konten legt der Admin im Supabase-Dashboard an.
 * Fehlen die Supabase-Zugangsdaten im Build, ist Anmelden nicht möglich (Hinweis statt Zugang).
 */
export function SignedOutPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-[100dvh] items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="text-center">
          <Logo size={48} className="mx-auto mb-5 text-ink" />
          <h1 className="text-[1.5rem] font-semibold tracking-[-0.02em]">Bei QubitMind anmelden</h1>
          <p className="mt-2 text-[0.875rem] text-muted">Melde dich mit deinem Konto an.</p>
        </div>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          {!isSupabaseConfigured && (
            <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-[0.8125rem] text-danger">
              Die App ist nicht mit dem Server verbunden – Anmelden ist gerade nicht möglich.
              <span className="mt-1 block text-[0.75rem] text-danger/80">Fehlt beim Build: {missingSupabaseEnv.join(', ')}</span>
            </p>
          )}
              <Field label="E-Mail">
                <Input
                  type="email"
                  autoComplete="username"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10"
                />
              </Field>
              <Field label="Passwort">
                <Input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10"
                />
              </Field>

          {error && (
            <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-[0.8125rem] text-danger">
              {error}
            </p>
          )}

          <Button type="submit" variant="primary" size="lg" className="w-full justify-center" disabled={busy || !isSupabaseConfigured}>
            <LogIn size={16} /> {busy ? 'Anmelden …' : 'Anmelden'}
          </Button>
        </form>

        <p className="mt-6 text-center text-[0.75rem] text-muted">Noch kein Konto? Zugänge werden nur auf Einladung vergeben.</p>
        <p className="mt-8 text-center font-mono text-[0.6875rem] text-muted/60">Version {__APP_BUILD__}</p>
      </div>
    </main>
  );
}
