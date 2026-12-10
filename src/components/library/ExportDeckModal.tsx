import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, Copy, Download } from 'lucide-react';
import type { CardSeparatorPreset, Deck, Folder, ImportPreset, TermSeparatorPreset } from '../../types/models';
import { useRepository } from '../../services/repository/RepositoryProvider';
import { CARD_SEPARATORS, DEFAULT_IMPORT_PRESET, IMPORT_PRESET_KEY, TERM_SEPARATORS, sanitizePreset } from '../../utils/bulkParser';
import { exportCards, loadImageData, type ExportResult } from '../../utils/cardExport';
import { exportDeckBundle, type BundleEntry } from '../../utils/deckBundle';
import { SeparatorPicker } from '../import/SeparatorPicker';
import { sortCards } from '../../utils/cardOrder';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Toggle } from '../ui/Field';

const termOptions = (Object.keys(TERM_SEPARATORS) as Array<Exclude<TermSeparatorPreset, 'custom'>>).map((k) => ({
  value: k,
  label: TERM_SEPARATORS[k].label,
  display: TERM_SEPARATORS[k].display,
}));
const cardOptions = (Object.keys(CARD_SEPARATORS) as Array<Exclude<CardSeparatorPreset, 'custom'>>).map((k) => ({
  value: k,
  label: CARD_SEPARATORS[k].label,
  display: CARD_SEPARATORS[k].display,
}));

/** Eingebettete Bilder im exportierten Text */
const IMAGE_TOKEN = /!\[([^\]\n]*)\]\((data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+)\)/g;

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export type ExportTarget = { kind: 'deck'; deck: Deck } | { kind: 'folder'; folder: Folder };

/** Decks eines Ordners mit Pfad relativ zum Ordner (Unterordner … / Deck), Unterordner optional */
async function folderEntries(
  repo: ReturnType<typeof useRepository>['repo'],
  folderId: string,
): Promise<Array<BundleEntry & { depth: number }>> {
  const [folders, decks] = await Promise.all([repo.listFolders(), repo.listDecks()]);
  const byName = (a: string, b: string) => a.localeCompare(b, 'de');
  const out: Array<BundleEntry & { depth: number }> = [];
  const walk = async (id: string, prefix: string[]) => {
    for (const d of decks.filter((d) => d.folder_id === id).sort((a, b) => byName(a.title, b.title)))
      out.push({ path: [...prefix, d.title], cards: sortCards(await repo.listCards(d.id)), depth: prefix.length });
    for (const f of folders.filter((f) => f.parent_id === id).sort((a, b) => byName(a.name, b.name))) await walk(f.id, [...prefix, f.name]);
  };
  await walk(folderId, []);
  return out;
}

/**
 * Deck oder Ordner exportieren: 1) Trennzeichen wählen (wie beim Import, vorbelegt mit den zuletzt genutzten),
 * 2) Ergebnis im scrollbaren Fenster – Bilder sichtbar – kopieren oder als .txt speichern.
 * Der Text lässt sich mit denselben Trennzeichen wieder importieren (inkl. Plots, Slides, Bilder).
 * Ordner: je Deck eine Überschrift „=== Deck: Unterordner / Name ===“ (siehe deckBundle.ts).
 */
export function ExportDeckModal({ target, onClose }: { target: ExportTarget | null; onClose: () => void }) {
  const { repo, media } = useRepository();
  const [preset, setPreset] = useState<ImportPreset>(DEFAULT_IMPORT_PRESET);
  const [withImages, setWithImages] = useState(true);
  const [withSubfolders, setWithSubfolders] = useState(true);
  const [withHeader, setWithHeader] = useState(false);
  const [entries, setEntries] = useState<Array<BundleEntry & { depth: number }> | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);

  useEffect(() => {
    if (!target) return;
    setResult(null);
    setEntries(null);
    setCopied(null);
    let alive = true;
    const load =
      target.kind === 'deck'
        ? repo.listCards(target.deck.id).then((list) => [{ path: [target.deck.title], cards: sortCards(list), depth: 0 }])
        : folderEntries(repo, target.folder.id);
    void Promise.all([repo.getMeta<ImportPreset>(IMPORT_PRESET_KEY), load]).then(([p, list]) => {
      if (!alive) return;
      setPreset(sanitizePreset(p ?? null));
      setEntries(list);
    });
    return () => {
      alive = false;
    };
  }, [target, repo]);

  const isFolder = target?.kind === 'folder';
  const hasSubfolders = !!entries?.some((e) => e.depth > 0);
  const chosen = useMemo(() => (entries ?? []).filter((e) => withSubfolders || e.depth === 0), [entries, withSubfolders]);
  const cards = useMemo(() => chosen.flatMap((e) => e.cards), [chosen]);
  const imageCount = useMemo(
    () => cards.reduce((n, c) => n + [...c.front_blocks, ...c.back_blocks].filter((b) => b.type === 'image').length, 0),
    [cards],
  );
  const set = (patch: Partial<ImportPreset>) => setPreset((p) => ({ ...p, ...patch }));

  const run = async () => {
    if (!entries) return;
    setBusy(true);
    try {
      const images = withImages && imageCount ? await loadImageData(cards, media) : null;
      setResult(isFolder || withHeader ? exportDeckBundle(chosen, preset, images) : exportCards(cards, preset, images));
    } finally {
      setBusy(false);
    }
  };
  const name = target ? (target.kind === 'deck' ? target.deck.title : target.folder.name) : '';

  const copy = async () => {
    if (!result) return;
    try {
      if (result.images && 'ClipboardItem' in window) {
        // Mit Bildern zusätzlich als HTML – in Word, Notizen usw. erscheinen die Bilder dann direkt
        const html = `<div style="white-space:pre-wrap;font-family:monospace">${result.text
          .split(IMAGE_TOKEN)
          .map((part, i) => (i % 3 === 0 ? escapeHtml(part) : i % 3 === 2 ? `<img src="${part}" style="max-width:320px">` : ''))
          .join('')}</div>`;
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([result.text], { type: 'text/plain' }),
            'text/html': new Blob([html], { type: 'text/html' }),
          }),
        ]);
      } else await navigator.clipboard.writeText(result.text);
      setCopied('ok');
    } catch {
      setCopied('fail');
    }
    window.setTimeout(() => setCopied(null), 2500);
  };

  const download = () => {
    if (!result || !target) return;
    const url = URL.createObjectURL(new Blob([result.text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Export'}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Modal open={target !== null} onClose={onClose} title={target ? `„${name}“ exportieren` : ''} className="sm:max-w-2xl">
      {!result ? (
        <div className="space-y-5 px-6 pb-6 pt-3">
          <p className="text-[0.8438rem] text-muted">
            Wähle die Trennzeichen – wie beim Import. Mit denselben Einstellungen lässt sich der Text später wieder importieren.
            {isFolder && ' Jedes Deck beginnt mit einer Zeile „=== Deck: Name ===“ – so entstehen beim Import in einen Ordner wieder dieselben Decks.'}
          </p>
          <SeparatorPicker
            label="Zwischen Begriff und Definition"
            options={termOptions}
            value={preset.termSeparator}
            onChange={(v) => set({ termSeparator: v as TermSeparatorPreset })}
            customValue={preset.customTermSeparator}
            onCustomChange={(v) => set({ customTermSeparator: v })}
            customPlaceholder="#"
          />
          <SeparatorPicker
            label="Zwischen Karten"
            options={cardOptions}
            value={preset.cardSeparator}
            onChange={(v) => set({ cardSeparator: v as CardSeparatorPreset })}
            customValue={preset.customCardSeparator}
            onCustomChange={(v) => set({ customCardSeparator: v })}
            customPlaceholder="##"
          />
          {(hasSubfolders || !isFolder) && (
            <div className="border-t border-line pt-4">
              {isFolder ? (
                <Toggle checked={withSubfolders} onChange={setWithSubfolders} label="Unterordner einbeziehen" />
              ) : (
                <Toggle checked={withHeader} onChange={setWithHeader} label="Deck-Namen als Überschrift" />
              )}
              <p className="mt-1 text-[0.75rem] text-muted">
                {isFolder
                  ? 'Decks in Unterordnern bekommen den Pfad im Namen („Unterordner / Deck“) – der Import legt die Unterordner wieder an.'
                  : 'Mit „=== Deck: Name ===“ am Anfang lässt sich der Text in einen Ordner importieren – das Deck entsteht dort mit diesem Namen.'}
              </p>
            </div>
          )}
          {imageCount > 0 && (
            <div className="border-t border-line pt-4">
              <Toggle
                checked={withImages}
                onChange={setWithImages}
                label={`${imageCount} ${imageCount === 1 ? 'Bild' : 'Bilder'} einbetten`}
              />
              <p className="mt-1 text-[0.75rem] text-muted">
                Bilder stehen dann als Daten im Text (![…](data:…)) – der Text wird dadurch deutlich länger.
              </p>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[0.8125rem] text-muted">
              {!entries
                ? 'Lädt …'
                : `${isFolder ? `${chosen.length} ${chosen.length === 1 ? 'Deck' : 'Decks'} · ` : ''}${cards.length} ${cards.length === 1 ? 'Karte' : 'Karten'}`}
            </span>
            <Button variant="primary" onClick={() => void run()} disabled={!entries || !chosen.length || (!isFolder && !cards.length) || busy}>
              {busy ? 'Exportiere …' : 'Exportieren'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col px-6 pb-6 pt-3">
          {result.warnings.length > 0 && (
            <ul className="mb-3 space-y-1.5 rounded-xl border border-danger/30 bg-danger/[0.05] px-3.5 py-2.5 text-[0.7812rem] text-ink/85">
              {result.warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-danger" />
                  {w}
                </li>
              ))}
            </ul>
          )}
          <ExportPreview text={result.text} />
          <p className="mt-2 text-[0.75rem] text-muted">
            {result.cards} {result.cards === 1 ? 'Karte' : 'Karten'}
            {result.images ? ` · ${result.images} ${result.images === 1 ? 'Bild' : 'Bilder'} eingebettet` : ''} · {Math.max(1, Math.round(result.text.length / 1024))} KB
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="ghost" onClick={() => setResult(null)}>
              <ArrowLeft size={15} /> Zurück
            </Button>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button onClick={download}>
                <Download size={15} /> Als Datei
              </Button>
              <Button variant="primary" onClick={() => void copy()}>
                {copied === 'ok' ? <Check size={15} /> : <Copy size={15} />}
                {copied === 'ok' ? 'Kopiert' : 'Kopieren'}
              </Button>
            </div>
          </div>
          {copied === 'fail' && <p className="mt-2 text-[0.75rem] text-danger">Kopieren nicht möglich – nutze „Als Datei“.</p>}
        </div>
      )}
    </Modal>
  );
}

/** Exportierter Text, eingebettete Bilder als Vorschaubild statt langer Daten */
function ExportPreview({ text }: { text: string }) {
  const parts = useMemo(() => text.split(IMAGE_TOKEN), [text]);
  return (
    <div className="max-h-[50dvh] min-h-[10rem] overflow-auto rounded-xl border border-line bg-app/60 p-3.5 scrollbar-thin">
      <div className="whitespace-pre-wrap break-words font-mono text-[0.75rem] [font-variant-ligatures:none] leading-relaxed text-ink/90">
        {parts.map((part, i) =>
          i % 3 === 0 ? (
            <span key={i}>{part}</span>
          ) : i % 3 === 2 ? (
            <span key={i} className="my-1 inline-flex flex-col gap-1 align-top">
              <img src={part} alt={parts[i - 1]} className="max-h-36 max-w-[14rem] rounded-md border border-line object-contain" />
              <span className="text-[0.6875rem] text-muted">![{parts[i - 1] || 'Bild'}](data:…)</span>
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
