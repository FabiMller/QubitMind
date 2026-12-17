import type { ImportPreset } from '../types/models';
import { resolveTermSeparator, unescapeSeparator } from './bulkParser';

/** Lesbarer Name eines Trennzeichens für den Prompt */
function describe(sep: string): string {
  if (sep === '\t') return 'ein Tabulator-Zeichen';
  if (sep === '\n') return 'ein Zeilenumbruch';
  if (sep === '\n\n') return 'eine Leerzeile';
  return `„${sep}“`;
}

/**
 * Vordefinierter Prompt für eine KI (ChatGPT, Claude, …): beschreibt ausschließlich die Karten-Syntax,
 * die der Import versteht – passend zu den gewählten Trennzeichen.
 */
export function buildAiPrompt(preset: ImportPreset, opts: { multiDeck?: boolean } = {}): string {
  const term = resolveTermSeparator(preset) || '#';
  const card =
    preset.cardSeparator === 'newline'
      ? '\n'
      : preset.cardSeparator === 'double-newline'
        ? '\n\n'
        : unescapeSeparator(preset.customCardSeparator) || '##';
  const singleLine = card === '\n';
  const blankLineSeparates = card === '\n\n';
  /** Markdown-Überschriften nur, wenn # nicht schon Trennzeichen ist */
  const headingsAllowed = !term.includes('#') && !card.includes('#');
  const cardJoin = singleLine ? '\n' : blankLineSeparates ? '\n\n' : `\n${card}\n`;
  const termJoin = term === '\t' ? '\t' : `\n${term}\n`;
  const t = (front: string, back: string) => (singleLine ? `${front}${term}${back}` : `${front}${termJoin}${back}`);

  const example = singleLine
    ? [
        t('Was ist die Ableitung von $\\sin(x)$?', '$\\cos(x)$ [plot: sin(x) "sin", cos(x) "cos"; x=-2pi..2pi]'),
        t('Mitochondrien', 'Kraftwerke der Zelle: Glucose -> ATP durch Zellatmung.'),
      ].join(cardJoin)
    : [
        t('Was ist die Ableitung von $\\sin(x)$?', 'Die Ableitung ist $\\cos(x)$.\n[plot: sin(x) "sin", cos(x) "cos"; x=-2pi..2pi; y=-1.5..1.5]'),
        t(
          'Erkläre die Zellatmung',
          `${headingsAllowed ? '## Zellatmung\n' : ''}**Zellatmung** wandelt Glucose in Energie (ATP) um:\n$$C_6H_{12}O_6 + 6\\,O_2 \\rightarrow 6\\,CO_2 + 6\\,H_2O$$\n---\nDie drei Phasen:\n1. Glykolyse\n2. Citratzyklus\n3. Atmungskette\n   - findet in den *Mitochondrien* statt`,
        ),
        t('Gib eine Python-Funktion an, die verdoppelt', '```python\ndef f(x):\n    return x * 2\n```'),
      ].join(cardJoin);

  return `# Das ist der von mir verwendete Syntax für die Karten

## Trennzeichen
- Vorderseite und Rückseite trennt ${describe(term)}${singleLine ? '' : ' (auf einer eigenen Zeile)'}.
- Zwischen zwei Karten steht ${describe(card)}${singleLine || blankLineSeparates ? '' : ' (auf einer eigenen Zeile)'}.
${singleLine ? '- Jede Karte steht in genau EINER Zeile – keine Zeilenumbrüche innerhalb einer Karte.\n' : ''}${blankLineSeparates ? '- Innerhalb einer Karte keine Leerzeilen – eine Leerzeile beendet die Karte.\n' : ''}- Die Trennzeichen dürfen sonst nirgends im Inhalt vorkommen – außer in LaTeX-Formeln, Code und [plot: …].
- Nur die Karten ausgeben: keine Einleitung, kein Schlusssatz, keine Nummerierung der Karten, die Ausgabe NICHT als Ganzes in einen Codeblock setzen.
${
    opts.multiDeck
      ? `
## Mehrere Decks
- Vor den Karten jedes Decks steht eine eigene Zeile: === Deck: NAME ===
- Unterordner mit / davor: === Deck: Biologie / Zellen === (Ordner „Biologie“, Deck „Zellen“). Sonst kein / im Namen.
- Die erste Zeile der Ausgabe ist eine Deck-Überschrift. Nach dem letzten Karten-Inhalt eines Decks direkt die nächste Überschrift – kein Karten-Trennzeichen davor nötig.
`
      : ''
  }
## Text (Markdown)
- **fett**, *kursiv* oder _kursiv_.
${
    singleLine
      ? ''
      : `${headingsAllowed ? '- Überschriften: # Titel, ## Untertitel, ### Abschnitt (am Zeilenanfang, mit Leerzeichen danach).\n' : ''}- Aufzählung mit „- “ (oder „* “, „• “), nummerierte Liste mit „1. “ bzw. „1) “ – die geschriebene Nummer wird übernommen.
- Unterpunkte durch Einrücken (2–4 Leerzeichen); eine eingerückte Zeile ohne Aufzählungszeichen setzt den Listenpunkt darüber fort.
- Zeilenumbruch = neue Zeile im selben Absatz; eingerückte Zeilen werden eingerückt dargestellt.${blankLineSeparates ? '' : '\n- Leerzeile = neuer Absatz.'}
`
  }- Zeichen mit fester Bedeutung wörtlich schreiben: \\$ \\* \\_ \\\`
- Schreibweisen, die automatisch zu Symbolen werden (auch in Formeln): -> →, <- ←, <-> ↔, => ⇒, <=> ⇔, >= ≥, <= ≤, != ≠

## Code
- Code im Satz mit Backticks: \`print(x)\` (auch \`\`x\`\` oder \`\`\`x\`\`\` in einer Zeile).
- Längerer Code als Codeblock${singleLine ? ' – nur möglich, wenn er in die Zeile passt; sonst Code im Satz verwenden.' : ' mit drei Backticks und Sprache (ohne Sprache wird sie automatisch erkannt):\n  \`\`\`python\n  def f(x):\n      return x * 2\n  \`\`\`'}
- Einrückung im Code beibehalten. In Code gilt keine Syntax: Trennzeichen, ---, $, [plot: …] usw. bleiben dort einfacher Text.

## Formeln (LaTeX)
- Inline mit $…$, abgesetzt mit $$…$$. NICHT \\( \\) oder \\[ \\] verwenden.

## Funktionsgraphen
- Schreibweise: [plot: FUNKTIONEN; OPTIONEN] – Optionen mit ; getrennt, Reihenfolge egal.
- Funktionen in mathjs-Syntax mit der Variable x, Multiplikation mit *: x^2, 2*x+1, sin(x), cos(x), tan(x), sqrt(x), exp(x), log(x) (natürlicher Log.), abs(x), pi, e. Auch als f(x)=x^2 schreibbar.
- Mehrere Funktionen in EINEM Graphen mit Komma trennen; Beschriftung optional in Anführungszeichen: [plot: x^2 "f", 2*x "f'"]
- Optionen: x=VON..BIS und y=VON..BIS (z. B. x=-2pi..2pi; ohne Angabe: x=-5..5, y automatisch), ableitung (zeigt zusätzlich die Ableitungen), gitter=aus (blendet das Gitter aus).
- Mehrere [plot: …] auf einer Seite = mehrere Graphen. Nur ein eigener Graph, wenn es inhaltlich ein anderer ist – sonst Funktionen zusammenfassen.

## Bilder
- ![Beschreibung](data:image/png;base64,…) bettet ein Bild ein (so exportiert QubitMind Bilder). Nicht selbst erfinden.
${singleLine ? '' : '\n## Mehrere Slides\n- Eine Zeile, die nur --- enthält, teilt eine Kartenseite in mehrere Slides (z. B. viel Text oder Text + Graph).\n'}
## Beispiel
${opts.multiDeck ? `=== Deck: Grundlagen ===\n${example}` : example}`;
}
