/**
 * Sprache eines Codeblocks erraten – anhand typischer Merkmale.
 * highlight.js rät bei kurzen Schnipseln oft daneben (Python → C++, Java → C#), daher eigene Erkennung zuerst.
 * Ergebnis: Name wie in highlight.js registriert, oder null wenn unklar.
 */

type Rule = [RegExp, number];

const RULES: Record<string, Rule[]> = {
  python: [
    [/^\s*def\s+\w+\s*\(.*\)\s*(->\s*[\w[\], .]+)?:\s*(#.*)?$/m, 4],
    [/^\s*class\s+\w+(\(.*\))?:\s*$/m, 3],
    [/^\s*(for\s+\w+(\s*,\s*\w+)*\s+in\s+.+|while\s+.+|if\s+.+|elif\s+.+|else|try|except(\s+.+)?|finally|with\s+.+)\s*:\s*(#.*)?$/m, 3],
    [/^\s*(from\s+[\w.]+\s+import\s+|import\s+[\w.]+(\s+as\s+\w+)?\s*$)/m, 3],
    // for … in ohne Klammern (auch in List Comprehensions)
    [/\bfor\s+\w+(\s*,\s*\w+)*\s+in\s+[\w([]/, 2],
    [/\bprint\s*\(/, 1],
    [/\brange\s*\(/, 1],
    [/\b(elif|None|True|False|self|lambda|nonlocal)\b/, 1],
    [/\blen\s*\(/, 1],
  ],
  java: [
    [/\bpublic\s+(static\s+)?(final\s+)?(class|interface|enum|void|int|String|boolean)\b/, 3],
    [/System\.(out|err)\.print/, 4],
    [/\bString\[\]\s+\w+/, 3],
    [/\b(private|protected)\s+\w+(<.+>)?\s+\w+\s*[;=(]/, 2],
    [/^\s*import\s+java\./m, 4],
    [/\bnew\s+[A-Z]\w*(<.*>)?\s*\(/, 1],
  ],
  csharp: [
    [/^\s*using\s+System(\.\w+)*\s*;/m, 4],
    [/\bConsole\.(Write|Read)/, 4],
    [/^\s*namespace\s+[\w.]+/m, 3],
    [/\b(public|private)\s+(static\s+)?(string|void|int|bool)\s+\w+\s*\(/, 1],
    [/\bvar\s+\w+\s*=\s*new\b/, 1],
  ],
  javascript: [
    [/\b(const|let)\s+[\w{[][\w\s,{}[\]]*\s*=/, 2],
    [/\bvar\s+\w+\s*=/, 1],
    [/=>\s*[{(\w]/, 1],
    [/\bconsole\.(log|error|warn)\s*\(/, 3],
    [/\bfunction\s+\w+\s*\([^)$]*\)\s*\{/, 3],
    [/\bfunction\s*\(/, 1],
    [/\b(document|window)\.\w+/, 3],
    [/\brequire\s*\(\s*['"]|\bmodule\.exports\b|\bexport\s+(default|const|function)\b/, 2],
    [/===|!==/, 1],
  ],
  typescript: [
    [/\b(const|let|function|\))\s*\w*\s*:\s*(string|number|boolean|any|unknown|void|never)(\[\])?\b/, 4],
    [/^\s*(export\s+)?(interface|type)\s+\w+(<.*>)?\s*(=|\{)/m, 4],
    [/\bas\s+(string|number|const|any)\b/, 2],
    [/^\s*(readonly\s+)?\w+\??\s*:\s*(string|number|boolean|Date|\w+\[\])\s*;?\s*$/m, 2],
  ],
  c: [
    [/#include\s*<\w+\.h>/, 4],
    [/\bprintf\s*\(/, 2],
    [/\bint\s+main\s*\(/, 2],
    [/\b(malloc|free|scanf|sizeof)\s*\(/, 2],
  ],
  cpp: [
    [/#include\s*<(iostream|vector|string|map|algorithm|memory)>/, 5],
    [/\bstd::/, 4],
    [/\bcout\s*<<|\bcin\s*>>/, 4],
    [/\busing\s+namespace\s+std\b/, 4],
    [/\btemplate\s*</, 3],
  ],
  sql: [
    [/^\s*(SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+(TABLE|VIEW|INDEX)|ALTER\s+TABLE|DROP\s+TABLE)\b/im, 5],
    [/\b(WHERE|GROUP\s+BY|ORDER\s+BY|JOIN|HAVING|LIMIT)\b/, 1],
  ],
  xml: [
    [/^\s*<(!DOCTYPE|html|head|body|div|span|p|a|ul|li|section|table|form|input|button|script|style|svg|\?xml)\b/im, 5],
    [/<\/\w+>/, 2],
  ],
  css: [
    [/^\s*[.#]?[\w-]+(\s*[,>+~]?\s*[.#:]?[\w-]+)*\s*\{\s*$/m, 2],
    [/^\s*[\w-]+\s*:\s*[^;{}]+;\s*$/m, 2],
    [/@media\b|@import\b|!important/, 2],
  ],
  bash: [
    [/^#!\/(usr\/)?bin\/(env\s+)?(ba|z)?sh/m, 6],
    [/^\s*(\$\s+)?(echo|cd|ls|sudo|apt(-get)?|brew|npm|npx|yarn|pip3?|git|export|mkdir|rm|cp|mv|chmod|curl|cat|grep)\s/m, 3],
    [/\$\{?\w+\}?/, 1],
    [/^\s*(fi|done|esac)\s*$/m, 3],
  ],
  go: [
    [/^\s*package\s+\w+\s*$/m, 4],
    [/\bfunc\s+(\(\w+\s+\*?\w+\)\s*)?\w+\s*\(/, 3],
    [/\bfmt\.\w+\(/, 4],
    [/:=/, 1],
  ],
  rust: [
    [/\bfn\s+\w+\s*(<.*>)?\s*\(/, 3],
    [/\blet\s+mut\b/, 4],
    [/\b(println|vec|format)!\s*[([]/, 4],
    [/\b(impl|pub\s+fn|use\s+std::)\b/, 2],
  ],
  php: [
    [/<\?php/, 6],
    [/\$\w+\s*=\s*.+;/, 1],
    [/\b(echo|function)\s+.*\$\w+/, 2],
  ],
  kotlin: [
    [/\bfun\s+\w+\s*\(/, 3],
    [/\b(val|var)\s+\w+(\s*:\s*\w+)?\s*=/, 1],
    [/\bprintln\s*\(/, 1],
  ],
  swift: [
    [/^\s*import\s+(UIKit|SwiftUI|Foundation)\b/m, 5],
    [/\bfunc\s+\w+\s*\(.*\)\s*(->\s*\w+)?\s*\{/, 3],
    [/\b(let|var)\s+\w+\s*:\s*[A-Z]\w*/, 1],
    [/\bguard\s+let\b|\bif\s+let\b/, 3],
  ],
  r: [
    [/\b\w+\s*<-\s*/, 3],
    [/\b(library|c|data\.frame)\s*\(/, 1],
    [/\bfunction\s*\(.*\)\s*\{/, 1],
  ],
  matlab: [
    [/^\s*function\s+(\[.*\]|\w+)\s*=\s*\w+\s*\(/m, 5],
    [/\b(disp|fprintf|zeros|ones|linspace)\s*\(/, 2],
    [/^\s*end\s*;?\s*$/m, 1],
    [/^\s*%[^{].*$/m, 1],
  ],
  yaml: [
    [/^\s*[\w-]+:\s*$/m, 1],
    [/^\s*[\w-]+:\s+[^{}\s][^{}]*$/m, 1],
    [/^\s*-\s+[\w-]+:\s/m, 2],
    [/^\s+-\s+\S/m, 1],
    [/^---\s*$/m, 1],
  ],
  json: [],
};

/** Anzahl Zeilen, die auf eine Regel passen, gedeckelt – damit lange Schnipsel nicht nur wegen Masse gewinnen */
function score(code: string, rules: Rule[]): number {
  let n = 0;
  for (const [re, w] of rules) {
    const flags = re.flags.includes('g') ? re.flags : re.flags + 'g';
    const hits = code.match(new RegExp(re.source, flags))?.length ?? 0;
    if (hits) n += w * Math.min(hits, 3);
  }
  return n;
}

export function detectLanguage(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed) return null;
  if (/^[[{]/.test(trimmed)) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // kein JSON
    }
  }
  const scores = Object.entries(RULES)
    .map(([lang, rules]) => [lang, score(code, rules)] as const)
    .filter(([, s]) => s > 0);
  // Obermengen: TypeScript ⊃ JavaScript, C++ ⊃ C
  const get = (l: string) => scores.find(([k]) => k === l)?.[1] ?? 0;
  const adjusted = scores.map(([l, s]) => [l, l === 'typescript' ? s + get('javascript') : l === 'cpp' ? s + get('c') : s] as const);
  adjusted.sort((a, b) => b[1] - a[1]);
  const [best, second] = adjusted;
  if (!best || best[1] < 3) return null;
  if (second && second[1] === best[1]) return null;
  return best[0];
}
