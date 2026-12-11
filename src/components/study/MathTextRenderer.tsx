import { memo, useMemo, type ReactNode } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { cn } from '../../utils/cn';
import { codeBlocks, codeRanges } from '../../utils/codeRanges';
import { highlightCode } from '../../utils/highlight';

/**
 * Rendert Markdown-Grundlagen (Überschriften, Listen, **fett**, *kursiv*, `code`, ```Codeblöcke```)
 * sowie $inline$ und $$block$$ LaTeX via KaTeX. KaTeX erbt `currentColor`,
 * daher passt sich die Formelfarbe automatisch an Light/Dark Mode an.
 */

const katexCache = new Map<string, { html: string; error: string | null }>();

function renderTex(tex: string, display: boolean) {
  const key = `${display ? 'D' : 'I'}:${tex}`;
  const hit = katexCache.get(key);
  if (hit) return hit;
  let result: { html: string; error: string | null };
  try {
    result = {
      html: katex.renderToString(tex, { displayMode: display, throwOnError: true, strict: 'ignore', output: 'htmlAndMathml' }),
      error: null,
    };
  } catch (err) {
    result = { html: '', error: err instanceof Error ? err.message : String(err) };
  }
  if (katexCache.size > 2000) katexCache.clear();
  katexCache.set(key, result);
  return result;
}

function Tex({ tex, display }: { tex: string; display: boolean }) {
  const { html, error } = renderTex(texTypography(tex.trim()), display);
  if (error) {
    return (
      <span className="math-error" title={error}>
        {display ? `$$${tex}$$` : `$${tex}$`}
      </span>
    );
  }
  if (display) return <div className="katex-block" dangerouslySetInnerHTML={{ __html: html }} />;
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

/* ---------------- Tokenizer ---------------- */

/** Schreibweisen wie im Editor (Schrift mit Ligaturen) auch in der Anzeige: >= → ≥, -> → → … (nicht in Code) */
const TYPO: Array<[RegExp, string]> = [
  [/<=>/g, '⇔'],
  [/<->/g, '↔'],
  [/<=/g, '≤'],
  [/>=/g, '≥'],
  [/!=/g, '≠'],
  [/=>/g, '⇒'],
  [/->/g, '→'],
  [/<-/g, '←'],
];
function typography(text: string): string {
  let out = text;
  for (const [re, ch] of TYPO) out = out.replace(re, ch);
  return out;
}

/** Dasselbe in Formeln: $a >= b$ → \geq usw. */
function texTypography(tex: string): string {
  return tex
    .replace(/<=>/g, '\\Leftrightarrow ')
    .replace(/<=/g, '\\leq ')
    .replace(/>=/g, '\\geq ')
    .replace(/!=/g, '\\neq ');
}

type Segment = { kind: 'text'; text: string } | { kind: 'display'; tex: string };

/** Findet das nächste unmaskierte Vorkommen von `needle` ab `from` */
function findUnescaped(text: string, needle: string, from: number): number {
  let i = from;
  while (i < text.length) {
    const at = text.indexOf(needle, i);
    if (at < 0) return -1;
    let backslashes = 0;
    for (let j = at - 1; j >= 0 && text[j] === '\\'; j--) backslashes++;
    if (backslashes % 2 === 0) return at;
    i = at + 1;
  }
  return -1;
}

export function splitDisplayMath(text: string): Segment[] {
  const out: Segment[] = [];
  // $$ innerhalb von `Code` ist keine Formel
  const code = codeRanges(text);
  const inCode = (pos: number) => code.some(([a, b]) => pos >= a && pos < b);
  const next = (from: number) => {
    let at = findUnescaped(text, '$$', from);
    while (at >= 0 && inCode(at)) at = findUnescaped(text, '$$', at + 2);
    return at;
  };
  let i = 0;
  while (i < text.length) {
    const start = next(i);
    if (start < 0) break;
    const end = next(start + 2);
    if (end < 0) break;
    if (start > i) out.push({ kind: 'text', text: text.slice(i, start) });
    out.push({ kind: 'display', tex: text.slice(start + 2, end) });
    i = end + 2;
  }
  if (i < text.length) out.push({ kind: 'text', text: text.slice(i) });
  return out;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let buf = '';
  let i = 0;
  let k = 0;
  const flush = () => {
    if (buf) {
      out.push(typography(buf));
      buf = '';
    }
  };
  const key = () => `${keyPrefix}-${k++}`;

  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '\\' && (next === '$' || next === '*' || next === '`' || next === '_')) {
      buf += next;
      i += 2;
      continue;
    }
    if (ch === '$') {
      const end = findUnescaped(text, '$', i + 1);
      if (end > i + 1) {
        flush();
        out.push(<Tex key={key()} tex={text.slice(i + 1, end)} display={false} />);
        i = end + 1;
        continue;
      }
    }
    if (ch === '`') {
      // `x`, ``x`y`` oder ```x``` – schließende Folge mit gleich vielen Backticks
      let n = 0;
      while (text[i + n] === '`') n++;
      let j = i + n;
      let end = -1;
      while (j < text.length) {
        if (text[j] === '`') {
          let m = 0;
          while (text[j + m] === '`') m++;
          if (m === n) {
            end = j;
            break;
          }
          j += m;
        } else j++;
      }
      if (end > i + n) {
        flush();
        const inner = text.slice(i + n, end);
        out.push(<code key={key()}>{/^ .* $/.test(inner) ? inner.slice(1, -1) : inner}</code>);
        i = end + n;
        continue;
      }
      buf += '`'.repeat(n);
      i += n;
      continue;
    }
    if (ch === '*' && next === '*') {
      const end = text.indexOf('**', i + 2);
      if (end > i + 2) {
        flush();
        const kk = key();
        out.push(<strong key={kk} className="font-semibold">{renderInline(text.slice(i + 2, end), kk)}</strong>);
        i = end + 2;
        continue;
      }
    }
    if ((ch === '*' || ch === '_') && next && next !== ' ' && next !== ch) {
      const atWordStart = i === 0 || /[\s([{"'„]/.test(text[i - 1]);
      if (ch === '*' || atWordStart) {
        const end = text.indexOf(ch, i + 1);
        if (end > i + 1 && text[end - 1] !== ' ') {
          flush();
          const kk = key();
          out.push(<em key={kk}>{renderInline(text.slice(i + 1, end), kk)}</em>);
          i = end + 1;
          continue;
        }
      }
    }
    buf += ch;
    i++;
  }
  flush();
  return out;
}

/** Führende Leerzeichen (Tab = 4) */
function indentOf(line: string): number {
  let n = 0;
  for (const ch of line) {
    if (ch === ' ') n++;
    else if (ch === '\t') n += 4 - (n % 4);
    else break;
  }
  return n;
}

/** Einrückung → Abstand links (4 Leerzeichen = 2em) */
const indentStyle = (spaces: number) => (spaces > 0 ? { paddingLeft: `${Math.min(spaces, 32) * 0.5}em` } : undefined);

/** Absatzzeilen: normale Zeilen mit Umbruch, eingerückte Zeilen als eigene, eingerückte Zeile */
function renderLines(lines: string[], keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let inlineBefore = false;
  lines.forEach((line, idx) => {
    const indent = indentOf(line);
    const content = renderInline(line.trimStart(), `${keyPrefix}-l${idx}`);
    if (indent > 0) {
      out.push(
        <span key={`${keyPrefix}-in${idx}`} className="block" style={indentStyle(indent)}>
          {content}
        </span>,
      );
      inlineBefore = false;
    } else {
      if (inlineBefore) out.push(<br key={`${keyPrefix}-br${idx}`} />);
      out.push(...content);
      inlineBefore = true;
    }
  });
  return out;
}

interface ListItem {
  /** Geschriebene Nummer (1., 2., 7. …) – wird übernommen statt neu durchzuzählen */
  value?: number;
  lines: string[];
  sub: ListNode[];
}
interface ListNode {
  ordered: boolean;
  indent: number;
  items: ListItem[];
}

const LIST_RE = /^(\s*)(?:([-•*])|(\d{1,9})[.)])\s+(.*)$/;

function renderList(list: ListNode, kk: string): ReactNode {
  const items = list.items.map((it, idx) => (
    <li key={`${kk}-${idx}`} value={list.ordered ? it.value : undefined}>
      {renderLines(it.lines, `${kk}-${idx}`)}
      {it.sub.map((s, j) => renderList(s, `${kk}-${idx}-s${j}`))}
    </li>
  ));
  return list.ordered ? <ol key={kk}>{items}</ol> : <ul key={kk}>{items}</ul>;
}

function renderTextBlocks(text: string, keyPrefix: string): ReactNode[] {
  const lines = text.split('\n');
  const out: ReactNode[] = [];
  let para: string[] = [];
  /** Offene Listen von außen nach innen */
  let stack: ListNode[] = [];
  let k = 0;

  const flushPara = () => {
    if (para.length) {
      const kk = `${keyPrefix}-p${k++}`;
      out.push(<p key={kk}>{renderLines(para, kk)}</p>);
      para = [];
    }
  };
  const flushList = () => {
    if (stack.length) out.push(renderList(stack[0], `${keyPrefix}-list${k++}`));
    stack = [];
  };
  const openList = (ordered: boolean, indent: number) => {
    const list: ListNode = { ordered, indent, items: [] };
    const parent = stack[stack.length - 1];
    if (parent) parent.items[parent.items.length - 1].sub.push(list);
    stack.push(list);
    return list;
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) {
      flushPara();
      flushList();
      continue;
    }
    const indent = indentOf(line);
    const heading = indent === 0 ? /^(#{1,3})\s+(.*)$/.exec(line) : null;
    if (heading) {
      flushPara();
      flushList();
      const level = heading[1].length;
      const kk = `${keyPrefix}-h${k++}`;
      const content = renderInline(heading[2], kk);
      out.push(level === 1 ? <h1 key={kk}>{content}</h1> : level === 2 ? <h2 key={kk}>{content}</h2> : <h3 key={kk}>{content}</h3>);
      continue;
    }
    const m = LIST_RE.exec(line);
    if (m) {
      flushPara();
      const ordered = m[3] !== undefined;
      // Weniger eingerückt → zurück in die passende äußere Liste
      while (stack.length && indent < stack[stack.length - 1].indent) stack.pop();
      let top = stack[stack.length - 1];
      if (top && indent === top.indent && top.ordered !== ordered) {
        // Wechsel zwischen nummeriert und Aufzählung auf gleicher Ebene → neue Liste
        stack.pop();
        if (!stack.length) flushList();
        top = openList(ordered, indent);
      } else if (!top) {
        flushList();
        top = openList(ordered, indent);
      } else if (indent > top.indent) top = openList(ordered, indent);
      top.items.push({ value: ordered ? Number(m[3]) : undefined, lines: [m[4]], sub: [] });
      continue;
    }
    // Eingerückte Zeile direkt unter einem Listenpunkt gehört zu diesem Punkt
    if (stack.length && indent > stack[0].indent) {
      const top = stack[stack.length - 1];
      top.items[top.items.length - 1].lines.push(line.trimStart());
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara();
  flushList();
  return out;
}

/** Codeblock: Sprache oben rechts (angegeben oder erkannt), Färbung wie VS Code */
function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const { html, detected } = highlightCode(code, lang);
  const label = lang || detected;
  return (
    <div className="code-block" data-no-flip>
      {label && (
        <div className="code-lang" title={lang ? undefined : 'Automatisch erkannt – mit ```sprache festlegen'}>
          {label}
        </div>
      )}
      <pre>{html === null ? <code>{code}</code> : <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} />}</pre>
    </div>
  );
}

interface Props {
  text: string;
  className?: string;
  /** Kompakte Darstellung (eine Zeile, z. B. in Listen) */
  inline?: boolean;
}

export const MathTextRenderer = memo(function MathTextRenderer({ text, className, inline }: Props) {
  const nodes = useMemo<ReactNode[]>(() => {
    if (inline) {
      // Codeblöcke als Code im Satz, Rest einzeilig
      let flatText = '';
      let last = 0;
      for (const b of codeBlocks(text)) {
        flatText += text.slice(last, b.start) + ` \`\`${b.code.replace(/\s*\n\s*/g, ' ')}\`\` `;
        last = b.end;
      }
      flatText += text.slice(last);
      const flat = flatText.replace(/\$\$/g, '$').replace(/\n+/g, ' ');
      return renderInline(flat, 'i');
    }
    // Codeblöcke zuerst heraustrennen – darin gilt weder Markdown noch LaTeX
    const nodes: ReactNode[] = [];
    let last = 0;
    let k = 0;
    const textPart = (part: string) => {
      const kk = k++;
      nodes.push(
        ...splitDisplayMath(part).flatMap<ReactNode>((seg, idx) =>
          seg.kind === 'display' ? [<Tex key={`d${kk}-${idx}`} tex={seg.tex} display />] : renderTextBlocks(seg.text, `t${kk}-${idx}`),
        ),
      );
    };
    for (const b of codeBlocks(text)) {
      textPart(text.slice(last, b.start));
      nodes.push(<CodeBlock key={`c${k++}`} code={b.code} lang={b.lang} />);
      last = b.end;
    }
    textPart(text.slice(last));
    return nodes;
  }, [text, inline]);

  if (inline) return <span className={cn('[&_.katex]:text-[1em]', className)}>{nodes}</span>;
  return <div className={cn('card-content', className)}>{nodes}</div>;
});
