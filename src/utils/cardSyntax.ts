/**
 * Karten-Syntax für importierte Texte (eine Kartenseite → Blöcke):
 *
 *   [plot: sin(x), cos(x); x=-2pi..2pi; y=-1.5..1.5]
 *     → ein Plot mit beiden Funktionen. Optional (mit ; getrennt, Reihenfolge egal):
 *       x=a..b · y=a..b (sonst automatisch) · gitter=aus · ableitung
 *     Funktionen: f(x)=x^2 oder einfach x^2; Beschriftung in Anführungszeichen: x^2 "Parabel".
 *     Mehrere [plot: …] = mehrere Plots.
 *   ---  (allein in einer Zeile) → Seitenumbruch: danach beginnt eine neue Slide.
 *   ![Beschreibung](data:image/…;base64,…) → eingebettetes Bild (so exportiert QubitMind Bilder).
 *   ```python … ``` → Codeblock; `x` bzw. ```x``` in einer Zeile → Code im Satz.
 *     In Code gilt keine Syntax: #, ---, [plot: …] usw. bleiben dort einfach Text.
 *
 * Alles andere bleibt Text (Markdown + LaTeX in $…$).
 */
import { evaluate } from 'mathjs';
import type { CardBlock, PlotBlock, PlotConfig, PlotFunction } from '../types/models';
import { blockId } from './id';
import { compileFunction } from './plotMath';
import { PLOT_COLORS } from './plotColors';
import { codeRanges } from './codeRanges';

export { codeRanges };

const PLOT_OPEN = /\[\s*plot\b\s*:?/i;
const DEFAULT_X: [number, number] = [-5, 5];
const IMAGE_RE = /!\[([^\]\n]*)\]\((data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+)\)/g;

export interface ParsedSide {
  blocks: CardBlock[];
  errors: string[];
}

/** Position des schließenden „]“ zu einer bei `start` geöffneten Klammer (verschachtelte [] erlaubt) */
function closingBracket(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '[') depth++;
    else if (text[i] === ']' && --depth === 0) return i;
  }
  return -1;
}

/** Bereiche [start, end) aller [plot …]-Ausdrücke – Trennzeichen darin zählen nicht */
export function plotRanges(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const re = new RegExp(PLOT_OPEN.source, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const end = closingBracket(text, m.index);
    if (end < 0) break;
    out.push([m.index, end + 1]);
    re.lastIndex = end + 1;
  }
  return out;
}

const inRanges = (ranges: Array<[number, number]>, pos: number) => ranges.some(([a, b]) => pos >= a && pos < b);

type Token = { kind: 'plot' | 'image'; start: number; end: number; match?: RegExpExecArray };

/** Plots und eingebettete Bilder in Textreihenfolge (überlappungsfrei) */
function tokens(text: string): Token[] {
  const out: Token[] = plotRanges(text).map(([start, end]) => ({ kind: 'plot' as const, start, end }));
  const re = new RegExp(IMAGE_RE.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) out.push({ kind: 'image', start: m.index, end: m.index + m[0].length, match: m });
  // Plots/Bilder innerhalb von Code sind keine
  const code = codeRanges(text);
  out.sort((a, b) => a.start - b.start);
  const clean: Token[] = [];
  for (const t of out) if (inRanges(code, t.start)) continue;
  else if (!clean.length || t.start >= clean[clean.length - 1].end) clean.push(t);
  return clean;
}

/** Bereiche, in denen Trennzeichen nicht zählen ([plot: …], eingebettete Bilder, Code) */
export function protectedRanges(text: string): Array<[number, number]> {
  return [...tokens(text).map((t): [number, number] => [t.start, t.end]), ...codeRanges(text)].sort((a, b) => a[0] - b[0]);
}

/** Text an Zeilen mit nur --- teilen – nicht innerhalb von Codeblöcken */
function splitBreaks(text: string): string[] {
  const code = codeRanges(text);
  const parts: string[] = [];
  let start = 0;
  let pos = 0;
  for (const line of text.split('\n')) {
    if (/^[ \t]*-{3,}[ \t]*$/.test(line) && !inRanges(code, pos)) {
      parts.push(text.slice(start, Math.max(start, pos - 1)));
      start = pos + line.length + 1;
    }
    pos += line.length + 1;
  }
  parts.push(text.slice(Math.min(start, text.length)));
  return parts;
}

/** Teilt an `sep`, aber nicht innerhalb von Klammern (z. B. max(x, 2)) */
function splitTop(text: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let last = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === sep && depth === 0) {
      parts.push(text.slice(last, i));
      last = i + 1;
    }
  }
  parts.push(text.slice(last));
  return parts.map((p) => p.trim()).filter(Boolean);
}

function num(expr: string): number {
  // „2pi“ → 2*pi, Komma als Dezimaltrennzeichen
  const v = evaluate(expr.replace(/,/g, '.').replace(/(\d)\s*(pi|π)/gi, '$1*$2').replace(/π/g, 'pi'));
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error();
  return v;
}

function range(raw: string): [number, number] | null {
  const m = raw.match(/^(.+?)\s*\.\.\s*(.+)$/);
  if (!m) return null;
  try {
    const a = num(m[1]);
    const b = num(m[2]);
    return a === b ? null : a < b ? [a, b] : [b, a];
  } catch {
    return null;
  }
}

/** y-Bereich automatisch: Werte über den x-Bereich abtasten, Ausreißer (Polstellen) abschneiden */
function autoY(fns: PlotFunction[], x: [number, number]): [number, number] {
  const values: number[] = [];
  for (const f of fns) {
    const c = compileFunction(f.expression);
    if (!c.evaluate) continue;
    for (let i = 0; i <= 200; i++) {
      const v = c.evaluate(x[0] + ((x[1] - x[0]) * i) / 200);
      if (Number.isFinite(v)) values.push(v);
    }
  }
  if (!values.length) return [-10, 10];
  values.sort((a, b) => a - b);
  let lo = values[Math.floor(values.length * 0.03)];
  let hi = values[Math.ceil(values.length * 0.97) - 1];
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.12;
  const round = (v: number) => Math.round(v * 100) / 100;
  return [round(lo - pad), round(hi + pad)];
}

/** Inhalt eines [plot: …] → Plot-Block (oder Fehlermeldung) */
export function parsePlot(inner: string): { block: PlotBlock | null; error: string | null } {
  const fns: PlotFunction[] = [];
  let x: [number, number] | null = null;
  let y: [number, number] | null = null;
  let grid = true;
  let derivs = false;

  for (const part of splitTop(inner, ';')) {
    const opt = part.match(/^([xy])\s*[=:]\s*(.+)$/i);
    if (opt && opt[2].includes('..')) {
      const r = range(opt[2]);
      if (!r) return { block: null, error: `Plot: Bereich „${part}“ nicht lesbar (Beispiel: x=-5..5)` };
      if (opt[1].toLowerCase() === 'x') x = r;
      else y = r;
      continue;
    }
    const g = part.match(/^(gitter|grid)\s*(?:[=:]\s*(\S+))?$/i);
    if (g) {
      grid = !/^(aus|off|nein|no|false|0)$/i.test(g[2] ?? 'an');
      continue;
    }
    if (/^(ableitung(en)?|derivatives?)$/i.test(part)) {
      derivs = true;
      continue;
    }
    for (const raw of splitTop(part, ',')) {
      const lm = raw.match(/^(.*?)\s*["„“”]([^"„“”]+)["“”]\s*$/);
      const expression = (lm ? lm[1] : raw).trim();
      const label = lm?.[2].trim();
      const { error } = compileFunction(expression);
      if (error) return { block: null, error: `Plot: „${expression}“ – ${error}` };
      fns.push({ expression, color: PLOT_COLORS[fns.length % PLOT_COLORS.length].light, ...(label ? { label } : {}) });
    }
  }

  if (!fns.length) return { block: null, error: 'Plot: keine Funktion angegeben (Beispiel: [plot: x^2])' };
  const xDomain = x ?? DEFAULT_X;
  return {
    block: {
      id: blockId(),
      type: 'plot',
      config: { functions: fns, xDomain, yDomain: y ?? autoY(fns, xDomain), showGrid: grid, showDerivatives: derivs },
    },
    error: null,
  };
}

function pushText(blocks: CardBlock[], text: string) {
  // Leerzeilen am Rand weg, Einrückung der ersten Zeile behalten
  const t = text.replace(/^\s*\n/, '').trimEnd();
  if (t.trim()) blocks.push({ id: blockId(), type: 'text', content: t });
}

/** Text einer Kartenseite → Blöcke (Text, Plots, Seitenumbrüche) */
export function textToBlocks(text: string): ParsedSide {
  const blocks: CardBlock[] = [];
  const errors: string[] = [];
  const sections = splitBreaks(text);

  sections.forEach((section, si) => {
    if (si > 0 && blocks.length && blocks[blocks.length - 1].type !== 'break') blocks.push({ id: blockId(), type: 'break' });
    let last = 0;
    for (const t of tokens(section)) {
      pushText(blocks, section.slice(last, t.start));
      if (t.kind === 'image' && t.match) {
        // media_id vorläufig = Data-URL; beim Import wird daraus eine gespeicherte Datei (resolveEmbeddedImages)
        blocks.push({ id: blockId(), type: 'image', media_id: t.match[2], ...(t.match[1].trim() ? { alt: t.match[1].trim() } : {}) });
      } else {
        const inner = section.slice(t.start + 1, t.end - 1).replace(/^\s*plot\b\s*:?/i, '');
        const { block, error } = parsePlot(inner);
        if (block) blocks.push(block);
        if (error) errors.push(error);
      }
      last = t.end;
    }
    pushText(blocks, section.slice(last));
  });

  while (blocks.length && blocks[blocks.length - 1].type === 'break') blocks.pop();
  return { blocks, errors };
}

/* ---------------- Rückrichtung (Export) ---------------- */

/** Zahl für die Syntax: Vielfache von π als „2pi“, sonst max. 4 Nachkommastellen */
function fmtNum(v: number): string {
  const k = v / Math.PI;
  if (v !== 0 && Math.abs(k * 2 - Math.round(k * 2)) < 1e-9) {
    const n = Math.round(k * 2) / 2;
    return n === 1 ? 'pi' : n === -1 ? '-pi' : `${n}pi`;
  }
  return String(Number(v.toFixed(4)));
}

/** Plot-Konfiguration → [plot: …] (Gegenstück zu parsePlot) */
export function plotToSyntax(cfg: PlotConfig): string {
  const fns = cfg.functions
    .filter((f) => f.expression.trim())
    .map((f) => (f.label ? `${f.expression.trim()} "${f.label.replace(/"/g, '')}"` : f.expression.trim()));
  const parts = [fns.join(', ')];
  parts.push(`x=${fmtNum(cfg.xDomain[0])}..${fmtNum(cfg.xDomain[1])}`);
  parts.push(`y=${fmtNum(cfg.yDomain[0])}..${fmtNum(cfg.yDomain[1])}`);
  if (cfg.showDerivatives) parts.push('ableitung');
  if (!cfg.showGrid) parts.push('gitter=aus');
  return `[plot: ${parts.join('; ')}]`;
}
