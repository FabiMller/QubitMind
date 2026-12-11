/**
 * Syntaxfärbung für Codeblöcke (highlight.js mit gängigen Sprachen).
 * Sprache nach ``` (z. B. ```python) hat Vorrang, sonst wird sie automatisch erkannt.
 * Farben wie VS Code „Dark+“: .code-block .hljs-* in index.css.
 */
import hljs from 'highlight.js/lib/core';
import { detectLanguage } from './detectLanguage';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import go from 'highlight.js/lib/languages/go';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import kotlin from 'highlight.js/lib/languages/kotlin';
import matlab from 'highlight.js/lib/languages/matlab';
import php from 'highlight.js/lib/languages/php';
import python from 'highlight.js/lib/languages/python';
import r from 'highlight.js/lib/languages/r';
import rust from 'highlight.js/lib/languages/rust';
import sql from 'highlight.js/lib/languages/sql';
import swift from 'highlight.js/lib/languages/swift';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

const LANGUAGES = { bash, c, cpp, csharp, css, go, java, javascript, json, kotlin, matlab, php, python, r, rust, sql, swift, typescript, xml, yaml };
for (const [name, lang] of Object.entries(LANGUAGES)) hljs.registerLanguage(name, lang);

/** Anzeigename oben rechts bei automatischer Erkennung */
const LABELS: Record<string, string> = { csharp: 'c#', cpp: 'c++', xml: 'html', bash: 'shell' };

/** Weitere Schreibweisen hinter ``` */
const ALIASES: Record<string, string> = {
  py: 'python',
  python3: 'python',
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  'c++': 'cpp',
  cc: 'cpp',
  h: 'c',
  'c#': 'csharp',
  cs: 'csharp',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  terminal: 'bash',
  html: 'xml',
  svg: 'xml',
  kt: 'kotlin',
  rs: 'rust',
  yml: 'yaml',
  m: 'matlab',
};

/** Sprachname für highlight.js – null, wenn nicht unterstützt */
export function resolveLanguage(lang: string): string | null {
  const name = lang.trim().toLowerCase();
  const resolved = ALIASES[name] ?? name;
  return resolved in LANGUAGES ? resolved : null;
}

/**
 * VS Code färbt Kontrollfluss (for, if, return, import …) lila, andere Schlüsselwörter (def, class, const …) blau –
 * highlight.js kennt nur „keyword“, daher hier nachträglich unterscheiden.
 */
const CONTROL = new Set(
  'if else elif elsif for foreach while do loop return break continue switch case default match when try catch except finally throw throws raise yield await import from export goto with pass in of then unless until defer select go'.split(
    ' ',
  ),
);

export interface Highlighted {
  /** HTML mit <span class="hljs-…"> – null: ungefärbt */
  html: string | null;
  /** Erkannte Sprache (nur bei automatischer Erkennung), für die Anzeige */
  detected: string | null;
}

const cache = new Map<string, Highlighted>();

/** Färbt mit angegebener Sprache; ohne Angabe wird sie erkannt (nur bei eindeutigem Ergebnis) */
export function highlightCode(code: string, lang: string): Highlighted {
  const key = `${lang}\u0000${code}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let result: Highlighted = { html: null, detected: null };
  try {
    if (lang.trim()) {
      const name = resolveLanguage(lang);
      if (name) result = { html: hljs.highlight(code, { language: name, ignoreIllegals: true }).value, detected: null };
    } else {
      // Eigene Erkennung zuerst; highlight.js nur, wenn es sich sehr sicher ist
      const guess = detectLanguage(code);
      if (guess) result = { html: hljs.highlight(code, { language: guess, ignoreIllegals: true }).value, detected: LABELS[guess] ?? guess };
      else {
        const auto = hljs.highlightAuto(code);
        if (auto.language && auto.relevance >= 10) result = { html: auto.value, detected: LABELS[auto.language] ?? auto.language };
      }
    }
  } catch {
    result = { html: null, detected: null };
  }
  if (result.html)
    result.html = result.html.replace(/<span class="hljs-keyword">(\w+)<\/span>/g, (m, w: string) =>
      CONTROL.has(w) ? `<span class="hljs-keyword hljs-control">${w}</span>` : m,
    );
  if (cache.size > 500) cache.clear();
  cache.set(key, result);
  return result;
}
