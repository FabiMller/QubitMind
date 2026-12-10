/** Code in Kartentexten – gemeinsam genutzt von Import (cardSyntax) und Anzeige (MathTextRenderer) */

/**
 * Bereiche [start, end) mit Code: ```…``` (auch mehrzeilig) sowie `…` / ``…`` innerhalb einer Zeile.
 * Die schließende Folge muss gleich viele Backticks haben; Ungeschlossenes ist kein Code.
 */
export function codeRanges(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '`' || (i > 0 && text[i - 1] === '\\')) {
      i++;
      continue;
    }
    let n = 0;
    while (text[i + n] === '`') n++;
    let j = i + n;
    let end = -1;
    while (j < text.length) {
      if (n < 3 && text[j] === '\n') break;
      if (text[j] === '`') {
        let m = 0;
        while (text[j + m] === '`') m++;
        if (m === n) {
          end = j + m;
          break;
        }
        j += m;
      } else j++;
    }
    if (end < 0) {
      i += n;
      continue;
    }
    out.push([i, end]);
    i = end;
  }
  return out;
}


export interface CodeBlock {
  start: number;
  end: number;
  /** Sprache hinter den öffnenden ``` (z. B. python), sonst '' */
  lang: string;
  code: string;
}

/** Mehrzeilige Codeblöcke (```sprache … ```) – einzeilige bleiben Code im Satz */
export function codeBlocks(text: string): CodeBlock[] {
  const out: CodeBlock[] = [];
  for (const [start, end] of codeRanges(text)) {
    let n = 0;
    while (text[start + n] === '`') n++;
    const inner = text.slice(start + n, end - n);
    if (n < 3 || !inner.includes('\n')) continue;
    const nl = inner.indexOf('\n');
    const lang = inner.slice(0, nl).trim();
    // Erste Zeile ist Sprache (ein Wort) – sonst gehört sie zum Code
    const hasLang = /^[\w+#.-]{1,20}$/.test(lang);
    const code = (hasLang || !lang ? inner.slice(nl + 1) : inner).replace(/\n[ \t]*$/, '');
    out.push({ start, end, lang: hasLang ? lang : '', code });
  }
  return out;
}
