/**
 * Hilfen für das Karten-Textfeld: Listen fortsetzen (Enter), Einrücken (Tab / Shift+Tab), Nummern nachziehen.
 * Reine Funktionen: Text + Auswahl rein → geänderter Bereich + neue Auswahl raus.
 */

export const INDENT = '    ';

export interface TextEdit {
  /** Bereich [from, to) im alten Text, der durch `insert` ersetzt wird */
  from: number;
  to: number;
  insert: string;
  /** Neue Auswahl (im neuen Text) */
  selStart: number;
  selEnd: number;
}

const ORDERED = /^(\s*)(\d{1,9})([.)])(\s+)(.*)$/;
const BULLET = /^(\s*)([-•*])(\s+)(.*)$/;

function indentWidth(s: string): number {
  let n = 0;
  for (const ch of s) {
    if (ch === ' ') n++;
    else if (ch === '\t') n += 4 - (n % 4);
    else break;
  }
  return n;
}

/**
 * Nummerierte Listen im zusammenhängenden Abschnitt (bis zur nächsten Leerzeile) fortlaufend nummerieren –
 * je Einrückungsebene eigener Zähler, Start mit der zuerst geschriebenen Nummer.
 */
function renumber(lines: string[]): string[] {
  const counters = new Map<number, number>();
  return lines.map((line) => {
    if (!line.trim()) {
      counters.clear();
      return line;
    }
    const indent = indentWidth(line);
    for (const k of [...counters.keys()]) if (k > indent) counters.delete(k);
    const m = ORDERED.exec(line);
    if (m) {
      const n = counters.has(indent) ? counters.get(indent)! + 1 : Number(m[2]);
      counters.set(indent, n);
      return `${m[1]}${n}${m[3]}${m[4]}${m[5]}`;
    }
    if (BULLET.test(line) || indent === 0) counters.delete(indent);
    return line;
  });
}

/** Zeilenbereich [start, end) um die Auswahl */
function lineBounds(text: string, from: number, to: number) {
  const start = text.lastIndexOf('\n', from - 1) + 1;
  let end = text.indexOf('\n', to);
  if (end < 0) end = text.length;
  return { start, end };
}

/** Abschnitt ohne Leerzeilen um [start, end) – dort wird nachnummeriert */
function blockBounds(text: string, start: number, end: number) {
  let s = start;
  while (s > 0) {
    const prevStart = text.lastIndexOf('\n', s - 2) + 1;
    if (!text.slice(prevStart, s - 1).trim()) break;
    s = prevStart;
  }
  let e = end;
  while (e < text.length) {
    let next = text.indexOf('\n', e + 1);
    if (next < 0) next = text.length;
    if (!text.slice(e + 1, next).trim()) break;
    e = next;
  }
  return { start: s, end: e };
}

/** Ersetzt [from, to) durch `insert` und nummeriert den Abschnitt nach; Cursor-Position wird mitgeführt */
function withRenumber(text: string, from: number, to: number, insert: string, selStart: number, selEnd: number): TextEdit {
  const next = text.slice(0, from) + insert + text.slice(to);
  const delta = insert.length - (to - from);
  const block = blockBounds(next, lineBounds(next, from, from).start, lineBounds(next, from + insert.length, from + insert.length).end);
  const original = next.slice(block.start, block.end);
  const fixed = renumber(original.split('\n')).join('\n');
  // Cursor: Längenänderung durch neue Nummern in Zeilen davor berücksichtigen
  const shift = (pos: number) => {
    if (pos < block.start || fixed === original) return pos;
    const before = next.slice(block.start, pos).split('\n');
    const fixedLines = fixed.split('\n');
    const lineIdx = before.length - 1;
    let p = block.start;
    for (let i = 0; i < lineIdx; i++) p += fixedLines[i].length + 1;
    const col = before[lineIdx].length + (fixedLines[lineIdx].length - original.split('\n')[lineIdx].length);
    return p + Math.max(0, Math.min(fixedLines[lineIdx].length, col));
  };
  // Gesamter geänderter Bereich im alten Text
  const oldFrom = Math.min(from, block.start);
  const oldTo = Math.max(to, block.end - delta);
  const newText = next.slice(0, block.start) + fixed + next.slice(block.end);
  const newTo = oldTo + (newText.length - text.length);
  return { from: oldFrom, to: oldTo, insert: newText.slice(oldFrom, newTo), selStart: shift(selStart), selEnd: shift(selEnd) };
}

/** Enter in einem Listenpunkt: nächsten Punkt beginnen („2. “, „- “); leerer Punkt beendet die Liste */
export function continueList(text: string, selStart: number, selEnd: number): TextEdit | null {
  if (selStart !== selEnd) return null;
  const { start, end } = lineBounds(text, selStart, selStart);
  const line = text.slice(start, end);
  const ordered = ORDERED.exec(line);
  const bullet = ordered ? null : BULLET.exec(line);
  if (!ordered && !bullet) return null;
  const prefixLen = line.length - (ordered ? ordered[5] : bullet![4]).length;
  // Cursor vor bzw. in der Markierung → normales Enter
  if (selStart - start < prefixLen) return null;
  const content = ordered ? ordered[5] : bullet![4];
  if (!content.trim()) {
    // Leerer Punkt: Markierung entfernen (eingerückt → eine Ebene zurück)
    const indent = (ordered ? ordered[1] : bullet![1]);
    if (indent.length) return outdentLines(text, selStart, selEnd);
    return withRenumber(text, start, end, '', start, start);
  }
  const marker = ordered ? `${ordered[1]}${Number(ordered[2]) + 1}${ordered[3]} ` : `${bullet![1]}${bullet![2]} `;
  const insert = `\n${marker}`;
  const caret = selStart + insert.length;
  return withRenumber(text, selStart, selEnd, insert, caret, caret);
}

/** Tab: ausgewählte Zeilen einrücken (ohne Auswahl außerhalb einer Liste: Einrückung am Cursor einfügen) */
export function indentLines(text: string, selStart: number, selEnd: number): TextEdit {
  const { start, end } = lineBounds(text, selStart, selEnd);
  const lines = text.slice(start, end).split('\n');
  const single = lines.length === 1;
  const isItem = ORDERED.test(lines[0]) || BULLET.test(lines[0]);
  // Leere Zeile oder mitten im Text: Einrückung am Cursor einfügen
  if (single && selStart === selEnd && !isItem && (!lines[0].trim() || selStart > start + indentWidth(lines[0]))) {
    // bis zum nächsten Tab-Stopp
    const col = selStart - start;
    const pad = ' '.repeat(4 - (col % 4) || 4);
    return { from: selStart, to: selStart, insert: pad, selStart: selStart + pad.length, selEnd: selStart + pad.length };
  }
  // Neu eingerückte Punkte einer nummerierten Liste beginnen bei 1
  const changed = lines.map((l) => {
    if (!l.trim()) return l;
    const m = ORDERED.exec(l);
    return m ? `${INDENT}${m[1]}1${m[3]}${m[4]}${m[5]}` : INDENT + l;
  });
  const added = (i: number) => changed[i].length - lines[i].length;
  const lastStart = end - lines[lines.length - 1].length;
  const total = changed.reduce((n, _, i) => n + added(i), 0);
  return withRenumber(
    text,
    start,
    end,
    changed.join('\n'),
    selStart + added(0),
    selEnd + (selEnd >= lastStart ? total : total - added(lines.length - 1)),
  );
}

/** Shift+Tab: ausgewählte Zeilen um eine Ebene ausrücken */
export function outdentLines(text: string, selStart: number, selEnd: number): TextEdit {
  const { start, end } = lineBounds(text, selStart, selEnd);
  const lines = text.slice(start, end).split('\n');
  const removed: number[] = [];
  const changed = lines.map((l) => {
    const m = /^( {1,4}|\t)/.exec(l);
    removed.push(m ? m[0].length : 0);
    return m ? l.slice(m[0].length) : l;
  });
  const total = removed.reduce((a, b) => a + b, 0);
  const lastStart = end - lines[lines.length - 1].length;
  // Ausgerückter Punkt bekommt die nächste Nummer der äußeren Liste (über renumber, Start-Nummer egal)
  const insert = changed
    .map((l) => {
      const m = ORDERED.exec(l);
      return m ? `${m[1]}${m[2]}${m[3]}${m[4]}${m[5]}` : l;
    })
    .join('\n');
  return withRenumber(
    text,
    start,
    end,
    insert,
    Math.max(start, selStart - removed[0]),
    Math.max(start, selEnd - (selEnd >= lastStart ? total : total - removed[removed.length - 1])),
  );
}
