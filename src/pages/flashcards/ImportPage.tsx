import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeftRight, Check } from 'lucide-react';
import { useRepoQuery, useRepository } from '../../services/repository/RepositoryProvider';
import type { CardSeparatorPreset, ImportPreset, TermSeparatorPreset } from '../../types/models';
import {
  CARD_SEPARATORS,
  DEFAULT_IMPORT_PRESET,
  buildExample,
  sanitizePreset,
  TERM_SEPARATORS,
  normalizeForCompare,
  parseBulkText,
} from '../../utils/bulkParser';
import { sidePlainText } from '../../utils/cardText';
import { folderPath } from '../../utils/folderTree';
import { Breadcrumbs } from '../../components/ui/Breadcrumbs';
import { EmptyState } from '../../components/ui/EmptyState';
import { blockId } from '../../utils/id';
import { useDebounced } from '../../hooks/useDebounced';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Input, Textarea, Toggle, inputClass } from '../../components/ui/Field';
import { SeparatorPicker } from '../../components/import/SeparatorPicker';
import { ImportPreview } from '../../components/import/ImportPreview';
import { cn } from '../../utils/cn';
import { useAppBar } from '../../components/layout/AppBarContext';

// v2: neue Standard-Trennzeichen (# / ##) – ältere gespeicherte Einstellungen werden nicht übernommen
const PRESET_KEY = 'import_preset_v2';
const NEW_DECK = '__new__';

/**
 * Import ist nur im Kontext möglich:
 *  - /deck/:deckId/import     → Karten landen in diesem Deck
 *  - /folder/:folderId/import → neues Deck in diesem Ordner oder eines seiner Decks
 */
export function ImportPage() {
  const { deckId: routeDeckId, folderId } = useParams();
  const navigate = useNavigate();
  const { repo, invalidate } = useRepository();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const backTo = routeDeckId ? `/deck/${routeDeckId}` : folderId ? `/folder/${folderId}` : '/library';
  useAppBar('Importieren', backTo);

  // Im Ordner ist „Neues Deck“ voreingestellt
  const [deckId, setDeckId] = useState<string>(routeDeckId ?? NEW_DECK);
  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [text, setText] = useState('');
  const [preset, setPreset] = useState<ImportPreset>(DEFAULT_IMPORT_PRESET);
  const [presetLoaded, setPresetLoaded] = useState(false);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<number | null>(null);

  const { data: lib } = useRepoQuery(async (r) => ({ decks: await r.listDecks(), folders: await r.listFolders() }));
  const contextDeck = routeDeckId ? lib?.decks.find((d) => d.id === routeDeckId) : undefined;
  const contextFolder = folderId ? lib?.folders.find((f) => f.id === folderId) : undefined;
  /** Decks direkt in diesem Ordner (nur im Ordner-Kontext auswählbar) */
  const folderDecks = useMemo(
    () => (folderId ? (lib?.decks ?? []).filter((d) => d.folder_id === folderId).sort((a, b) => a.title.localeCompare(b.title, 'de')) : []),
    [lib, folderId],
  );
  const { data: existingFronts } = useRepoQuery(
    async (r) => {
      if (!deckId || deckId === NEW_DECK) return new Set<string>();
      const cards = await r.listCards(deckId);
      return new Set(cards.map((c) => normalizeForCompare(sidePlainText(c.front_blocks))));
    },
    [deckId],
  );

  // Zuletzt verwendete Trennzeichen laden / speichern
  useEffect(() => {
    repo.getMeta<ImportPreset>(PRESET_KEY).then((p) => {
      if (p) setPreset(sanitizePreset(p));
      setPresetLoaded(true);
    });
  }, [repo]);
  useEffect(() => {
    if (presetLoaded) void repo.setMeta(PRESET_KEY, preset);
  }, [preset, presetLoaded, repo]);

  const debouncedText = useDebounced(text, 180);
  const result = useMemo(
    () => parseBulkText(debouncedText, preset, existingFronts ?? new Set()),
    [debouncedText, preset, existingFronts],
  );

  const set = (patch: Partial<ImportPreset>) => setPreset((p) => ({ ...p, ...patch }));

  const jumpToLine = (line: number) => {
    const el = textareaRef.current;
    if (!el) return;
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    const start = lines.slice(0, line - 1).reduce((acc, l) => acc + l.length + 1, 0);
    const end = start + (lines[line - 1]?.length ?? 0);
    el.focus();
    el.setSelectionRange(start, end);
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 20;
    el.scrollTop = Math.max(0, (line - 3) * lineHeight);
  };

  const doImport = async () => {
    const final = parseBulkText(text, preset, existingFronts ?? new Set());
    const cards = final.cards.filter((c) => !(preset.skipDuplicates && c.duplicate));
    if (!cards.length) return;
    setImporting(true);
    try {
      let targetId = deckId;
      if (deckId === NEW_DECK) {
        const deck = await repo.createDeck({ title: newDeckTitle.trim() || 'Importiertes Deck', folder_id: folderId ?? null });
        targetId = deck.id;
      }
      await repo.createCards(
        cards.map((c) => ({
          deck_id: targetId,
          front_blocks: [{ id: blockId(), type: 'text', content: c.front }],
          back_blocks: [{ id: blockId(), type: 'text', content: c.back }],
        })),
      );
      invalidate();
      setDone(cards.length);
      setText('');
      setTimeout(() => navigate(`/deck/${targetId}`), 700);
    } finally {
      setImporting(false);
    }
  };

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

  const duplicates = result.cards.filter((c) => c.duplicate).length;
  const canImport = result.importable > 0 && !importing && (deckId !== NEW_DECK || newDeckTitle.trim().length > 0);

  if (lib && !contextDeck && !contextFolder) {
    return (
      <EmptyState title="Ziel nicht gefunden" action={<Button onClick={() => navigate('/library')}>Zur Bibliothek</Button>}>
        Importieren geht direkt in einem Deck oder Ordner – dieses existiert nicht (mehr).
      </EmptyState>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow={<Breadcrumbs path={folderPath(lib?.folders ?? [], contextDeck ? contextDeck.folder_id : folderId)} current={contextDeck?.title} backTo={contextDeck ? `/deck/${contextDeck.id}` : undefined} />}
        title={contextDeck ? `Import in „${contextDeck.title}“` : contextFolder ? `Import in „${contextFolder.name}“` : 'Importieren'}
        description="Füge Listen aus Excel, Google Sheets, Quizlet oder Notizen ein. LaTeX in $…$ wird direkt unterstützt."
        actions={
          folderId ? (
            <>
              <select
                value={deckId}
                onChange={(e) => setDeckId(e.target.value)}
                className={cn(inputClass, 'h-10 w-full pr-7 sm:w-64')}
                aria-label="Ziel-Deck"
              >
                <option value={NEW_DECK}>+ Neues Deck in diesem Ordner</option>
                {folderDecks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
              {deckId === NEW_DECK && (
                <Input
                  value={newDeckTitle}
                  onChange={(e) => setNewDeckTitle(e.target.value)}
                  placeholder="Name des neuen Decks"
                  className="h-10 w-full sm:w-56"
                />
              )}
            </>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Links: Eingabe + Konfiguration */}
        <section className="space-y-5">
          <div className="space-y-4 rounded-2xl border border-line bg-card p-5">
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
            <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-3">
              <Toggle
                checked={preset.swapSides}
                onChange={(v) => set({ swapSides: v })}
                label={
                  <span className="inline-flex items-center gap-1.5">
                    <ArrowLeftRight size={13} className="text-muted" /> Seiten tauschen
                  </span>
                }
              />
              <Toggle checked={preset.trimWhitespace} onChange={(v) => set({ trimWhitespace: v })} label="Leerzeichen trimmen" />
              <Toggle checked={preset.skipDuplicates} onChange={(v) => set({ skipDuplicates: v })} label="Duplikate überspringen" />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[0.75rem] font-medium text-muted">Text einfügen</span>
              {!text && (
                <button type="button" className="text-[0.75rem] text-muted underline-offset-2 hover:text-ink hover:underline" onClick={() => setText(buildExample(preset))}>
                  Beispiel einfügen
                </button>
              )}
            </div>
            <Textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                // Tab einfügen statt Fokuswechsel – wichtig für Tab-getrennte Listen
                if (e.key === 'Tab' && !e.shiftKey && preset.termSeparator === 'tab') {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const { selectionStart: s, selectionEnd: en } = el;
                  const next = text.slice(0, s) + '\t' + text.slice(en);
                  setText(next);
                  requestAnimationFrame(() => el.setSelectionRange(s + 1, s + 1));
                }
              }}
              spellCheck={false}
              placeholder={buildExample(preset, [['Begriff', 'Definition'], ['Begriff', 'Definition']])}
              className="h-[46vh] min-h-[17.5rem] resize-y whitespace-pre font-mono text-[0.7812rem] [tab-size:16]"
            />
          </div>
        </section>

        {/* Rechts: Live-Vorschau */}
        <section className="flex min-h-0 flex-col">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[0.7812rem] text-muted">
              <span className="font-mono text-ink">{result.cards.length}</span> erkannt
              {result.errors.length > 0 && (
                <>
                  {' · '}
                  <button type="button" className="text-danger hover:underline" onClick={() => jumpToLine(result.errors[0].line)}>
                    {result.errors.length} fehlerhaft
                  </button>
                </>
              )}
              {duplicates > 0 && <> · {duplicates} Duplikate</>}
            </div>
            <Button variant="primary" disabled={!canImport} onClick={doImport}>
              {done !== null ? (
                <>
                  <Check size={14} /> {done} importiert
                </>
              ) : (
                <>{result.importable} Karten importieren</>
              )}
            </Button>
          </div>
          <div className="max-h-[calc(46vh+190px)] min-h-[17.5rem] overflow-y-auto pr-1 scrollbar-thin">
            <ImportPreview
              cards={result.cards}
              errors={result.errors}
              skipDuplicates={preset.skipDuplicates}
              onJumpToLine={jumpToLine}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
