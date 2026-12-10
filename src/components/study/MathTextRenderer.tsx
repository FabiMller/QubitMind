import { memo, useMemo, type ReactNode } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { cn } from '../../utils/cn';
import { codeBlocks, codeRanges } from '../../utils/codeRanges';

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
  const { html, error } = renderTex(tex.trim(), display);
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
      out.push(buf);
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

function withBreaks(lines: string[], keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  lines.forEach((line, idx) => {
    if (idx > 0) out.push(<br key={`${keyPrefix}-br${idx}`} />);
    out.push(...renderInline(line, `${keyPrefix}-l${idx}`));
  });
  return out;
}

function renderTextBlocks(text: string, keyPrefix: string): ReactNode[] {
  const lines = text.split('\n');
  const out: ReactNode[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let k = 0;

  const flushPara = () => {
    if (para.length) {
      const kk = `${keyPrefix}-p${k++}`;
      out.push(<p key={kk}>{withBreaks(para, kk)}</p>);
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      const kk = `${keyPrefix}-list${k++}`;
      const items = list.items.map((it, idx) => <li key={`${kk}-${idx}`}>{renderInline(it, `${kk}-${idx}`)}</li>);
      out.push(list.ordered ? <ol key={kk}>{items}</ol> : <ul key={kk}>{items}</ul>);
      list = null;
    }
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) {
      flushPara();
      flushList();
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushPara();
      flushList();
      const level = heading[1].length;
      const kk = `${keyPrefix}-h${k++}`;
      const content = renderInline(heading[2], kk);
      out.push(level === 1 ? <h1 key={kk}>{content}</h1> : level === 2 ? <h2 key={kk}>{content}</h2> : <h3 key={kk}>{content}</h3>);
      continue;
    }
    const ul = /^\s*[-•]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (ul || ol) {
      flushPara();
      const ordered = Boolean(ol);
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push((ul ?? ol)![1]);
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara();
  flushList();
  return out;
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
      nodes.push(
        <div key={`c${k++}`} className="code-block" data-no-flip>
          {b.lang && <div className="code-lang">{b.lang}</div>}
          <pre>
            <code>{b.code}</code>
          </pre>
        </div>,
      );
      last = b.end;
    }
    textPart(text.slice(last));
    return nodes;
  }, [text, inline]);

  if (inline) return <span className={cn('[&_.katex]:text-[1em]', className)}>{nodes}</span>;
  return <div className={cn('card-content', className)}>{nodes}</div>;
});
