import { memo, useMemo, type ReactNode } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { cn } from '../../utils/cn';

/**
 * Rendert Markdown-Grundlagen (Überschriften, Listen, **fett**, *kursiv*, `code`)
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
  let i = 0;
  while (i < text.length) {
    const start = findUnescaped(text, '$$', i);
    if (start < 0) break;
    const end = findUnescaped(text, '$$', start + 2);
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
      const end = text.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push(<code key={key()}>{text.slice(i + 1, end)}</code>);
        i = end + 1;
        continue;
      }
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
      const flat = text.replace(/\$\$/g, '$').replace(/\n+/g, ' ');
      return renderInline(flat, 'i');
    }
    return splitDisplayMath(text).flatMap<ReactNode>((seg, idx) =>
      seg.kind === 'display' ? [<Tex key={`d${idx}`} tex={seg.tex} display />] : renderTextBlocks(seg.text, `t${idx}`),
    );
  }, [text, inline]);

  if (inline) return <span className={cn('[&_.katex]:text-[1em]', className)}>{nodes}</span>;
  return <div className={cn('card-content', className)}>{nodes}</div>;
});
