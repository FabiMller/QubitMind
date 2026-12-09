import { derivative, parse, type EvalFunction } from 'mathjs';

export interface CompiledFunction {
  /** Ausdruck nach Normalisierung (ohne "f(x) =") */
  expression: string;
  /** Erkannter Funktionsname, z. B. "f" */
  name: string | null;
  evaluate: ((x: number) => number) | null;
  derivative: ((x: number) => number) | null;
  derivativeTex: string | null;
  error: string | null;
}

const PREFIX = /^\s*([a-zA-Z][\w']*)\s*\(\s*x\s*\)\s*=\s*/;
const Y_PREFIX = /^\s*y\s*=\s*/;

/** "f(x) = x^2 - 4" → { name: "f", body: "x^2 - 4" } ; "ln(x)" → "log(x)" */
export function normalizeExpression(input: string): { name: string | null; body: string } {
  let name: string | null = null;
  let body = input;
  const m = PREFIX.exec(body);
  if (m) {
    name = m[1];
    body = body.slice(m[0].length);
  } else if (Y_PREFIX.test(body)) {
    body = body.replace(Y_PREFIX, '');
  }
  body = body
    .replace(/\bln\s*\(/g, 'log(')
    .replace(/·/g, '*')
    .replace(/−/g, '-')
    .replace(/,(?=\d)/g, '.');
  return { name, body: body.trim() };
}

function toNumberFn(fn: EvalFunction): (x: number) => number {
  return (x: number) => {
    try {
      const v = fn.evaluate({ x });
      return typeof v === 'number' ? v : NaN;
    } catch {
      return NaN;
    }
  };
}

export function compileFunction(input: string): CompiledFunction {
  const { name, body } = normalizeExpression(input);
  if (!body) return { expression: body, name, evaluate: null, derivative: null, derivativeTex: null, error: 'Leerer Ausdruck' };
  try {
    const node = parse(body);
    const compiled = node.compile();
    // Probe-Auswertung, um unbekannte Symbole früh zu erkennen
    try {
      compiled.evaluate({ x: 0.5 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/Undefined (symbol|function)|Unknown function/i.test(msg)) throw err;
    }
    let deriv: ((x: number) => number) | null = null;
    let derivTex: string | null = null;
    try {
      const d = derivative(node, 'x');
      deriv = toNumberFn(d.compile());
      derivTex = d.toTex();
    } catch {
      deriv = null;
    }
    return { expression: body, name, evaluate: toNumberFn(compiled), derivative: deriv, derivativeTex: derivTex, error: null };
  } catch (err) {
    return {
      expression: body,
      name,
      evaluate: null,
      derivative: null,
      derivativeTex: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** "Schöne" Schrittweite (1, 2, 5 × 10^n) für Achsenticks */
export function niceStep(range: number, targetTicks: number): number {
  const raw = range / Math.max(1, targetTicks);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const nice = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
  return nice * mag;
}

export function ticks(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  const start = Math.ceil(min / step) * step;
  for (let v = start; v <= max + step * 1e-9; v += step) {
    out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    if (out.length > 200) break;
  }
  return out;
}

export function formatTick(v: number, step: number): string {
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const s = v.toFixed(Math.min(decimals, 6));
  return s.replace('-', '−').replace('.', ',');
}

export function formatCoord(v: number): string {
  if (!Number.isFinite(v)) return '—';
  const abs = Math.abs(v);
  const s = abs !== 0 && (abs < 1e-3 || abs >= 1e6) ? v.toExponential(2) : v.toFixed(abs < 10 ? 3 : abs < 1000 ? 2 : 1);
  return s.replace('-', '−').replace('.', ',');
}
