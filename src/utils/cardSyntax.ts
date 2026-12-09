/**
 * Karten-Syntax für importierte Texte (eine Kartenseite → Blöcke):
 *
 *   [plot: sin(x), cos(x); x=-2pi..2pi; y=-1.5..1.5]
 *     → ein Plot mit beiden Funktionen. Optional (mit ; getrennt, Reihenfolge egal):
 *       x=a..b · y=a..b (sonst automatisch) · gitter=aus · ableitung
 *     Funktionen: f(x)=x^2 oder einfach x^2; Beschriftung in Anführungszeichen: x^2 "Parabel".
 *     Mehrere [plot: …] = mehrere Plots.
 *   ---  (allein in einer Zeile) → Seitenumbruch: danach beginnt eine neue Slide.
 *
 * Alles andere bleibt Text (Markdown + LaTeX in $…$).
 */
import { evaluate } from 'mathjs';
import type { CardBlock, PlotBlock, PlotFunction } from '../types/models';
import { blockId } from './id';
import { compileFunction } from './plotMath';
import { PLOT_COLORS } from './plotColors';

const BREAK_LINE = /^[ \t]*-{3,}[ \t]*$/m;
const PLOT_OPEN = /\[\s*plot\b\s*:?/i;
const DEFAULT_X: [number, number] = [-5, 5];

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
  const t = text.trim();
  if (t) blocks.push({ id: blockId(), type: 'text', content: t });
}

/** Text einer Kartenseite → Blöcke (Text, Plots, Seitenumbrüche) */
export function textToBlocks(text: string): ParsedSide {
  const blocks: CardBlock[] = [];
  const errors: string[] = [];
  const sections = text.split(new RegExp(BREAK_LINE.source, 'gm'));

  sections.forEach((section, si) => {
    if (si > 0 && blocks.length && blocks[blocks.length - 1].type !== 'break') blocks.push({ id: blockId(), type: 'break' });
    let last = 0;
    for (const [start, end] of plotRanges(section)) {
      pushText(blocks, section.slice(last, start));
      const inner = section.slice(start + 1, end - 1).replace(/^\s*plot\b\s*:?/i, '');
      const { block, error } = parsePlot(inner);
      if (block) blocks.push(block);
      if (error) errors.push(error);
      last = end;
    }
    pushText(blocks, section.slice(last));
  });

  while (blocks.length && blocks[blocks.length - 1].type === 'break') blocks.pop();
  return { blocks, errors };
}

