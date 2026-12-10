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
 * Vordefinierter Prompt für eine KI (ChatGPT, Claude, …): fasst einen Text zu Karteikarten
 * in genau der Syntax zusammen, die der Import versteht – passend zu den gewählten Trennzeichen.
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
  const cardJoin = singleLine ? '\n' : card === '\n\n' ? '\n\n' : `\n${card}\n`;
  const termJoin = term === '\t' ? '\t' : `\n${term}\n`;
  const t = (front: string, back: string) => (singleLine ? `${front}${term}${back}` : `${front}${termJoin}${back}`);

  const example = singleLine
    ? [
        t('Was ist die Ableitung von $\\sin(x)$?', '$\\cos(x)$ [plot: sin(x) "sin", cos(x) "cos"; x=-2pi..2pi]'),
        t('Mitochondrien', 'Kraftwerke der Zelle: erzeugen ATP durch Zellatmung.'),
      ].join(cardJoin)
    : [
        t('Was ist die Ableitung von $\\sin(x)$?', 'Die Ableitung ist $\\cos(x)$.\n[plot: sin(x) "sin", cos(x) "cos"; x=-2pi..2pi; y=-1.5..1.5]'),
        t(
          'Erkläre die Zellatmung',
          '**Zellatmung** wandelt Glucose in Energie (ATP) um:\n$$C_6H_{12}O_6 + 6\\,O_2 \\rightarrow 6\\,CO_2 + 6\\,H_2O$$\n---\nDie drei Phasen:\n- Glykolyse\n- Citratzyklus\n- Atmungskette',
        ),
        t('Mitochondrien', 'Kraftwerke der Zelle: erzeugen ATP durch Zellatmung.'),
      ].join(cardJoin);

  return `Du erstellst Karteikarten für die Lern-App QubitMind. Fasse den Text am Ende zu prägnanten Karteikarten zusammen.

## Ausgabeformat – exakt einhalten, sonst kann die App den Text nicht importieren
- Vorderseite und Rückseite trennt ${describe(term)}${singleLine ? '' : ' (auf einer eigenen Zeile)'}.
- Zwischen zwei Karten steht ${describe(card)}${singleLine || card === '\n\n' ? '' : ' (auf einer eigenen Zeile)'}.
${singleLine ? '- Jede Karte steht in genau EINER Zeile – keine Zeilenumbrüche innerhalb einer Karte.\n' : ''}- Diese Trennzeichen dürfen sonst nirgends im Inhalt vorkommen (in LaTeX-Formeln ist es egal).
- Gib NUR die Karten aus: keine Einleitung, kein Schlusssatz, keine Nummerierung, und setze die Ausgabe NICHT als Ganzes in einen Codeblock.

${
    opts.multiDeck
      ? `## Mehrere Decks
- Teile die Karten nach Themen in Decks auf. Vor den Karten jedes Decks steht eine eigene Zeile: === Deck: NAME ===
- Unterordner mit / davor: === Deck: Biologie / Zellen === (Ordner „Biologie“, Deck „Zellen“). Sonst kein / im Namen.
- Die erste Zeile der Ausgabe ist eine Deck-Überschrift. Nach dem letzten Karten-Inhalt eines Decks direkt die nächste Überschrift – kein Karten-Trennzeichen davor nötig.

`
      : ''
  }## Inhalt
- Vorderseite: eine klare Frage oder ein Begriff. Rückseite: kurze, vollständige Antwort.
- Eine Karte = ein Gedanke. Lieber mehrere kurze Karten als eine lange.
- Nur Wichtiges aus dem Text, nichts erfinden. Sprache wie im Text.
- Markdown ist erlaubt: **fett**, *kursiv*${singleLine ? '' : ', Listen mit „- “'}.

## Code
- Code im Satz mit einfachen Backticks: \`print(x)\`.
- Längerer Code als Codeblock${singleLine ? ' – nur möglich, wenn er in die Zeile passt; sonst Code im Satz verwenden' : ' mit drei Backticks und Sprache:\n  \`\`\`python\n  def f(x):\n      return x * 2\n  \`\`\`'}.
- Einrückung im Code beibehalten. In Code dürfen die Trennzeichen vorkommen.

## Formeln (LaTeX)
- Inline mit $…$, abgesetzt mit $$…$$. NICHT \\( \\) oder \\[ \\] verwenden.

## Funktionsgraphen (nur wenn ein Graph wirklich hilft)
- Schreibweise: [plot: FUNKTIONEN; x=VON..BIS; y=VON..BIS]
- Funktionen in mathjs-Syntax mit der Variable x, Multiplikation mit *: x^2, 2*x+1, sin(x), cos(x), tan(x), sqrt(x), exp(x), log(x) (natürlicher Log.), abs(x), pi, e.
- Mehrere Funktionen in EINEM Graphen mit Komma trennen; Beschriftung optional in Anführungszeichen: [plot: x^2 "f", 2*x "f'"]
- x- und y-Bereich sind optional (z. B. x=-2pi..2pi). Mit „; ableitung“ werden zusätzlich die Ableitungen gezeigt.
- Nur ein eigener Graph, wenn es inhaltlich ein anderer ist – sonst Funktionen zusammenfassen.
${singleLine ? '' : '\n## Lange Antworten\n- Passt eine Antwort nicht auf eine Karte (viel Text, Text + Graph), teile sie mit einer Zeile, die nur --- enthält, in mehrere Slides.\n'}
## Beispiel
${opts.multiDeck ? `=== Deck: Grundlagen ===\n${example}` : example}

## Text
"""
[HIER DEN TEXT EINFÜGEN]
"""`;
}
