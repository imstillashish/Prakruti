#!/usr/bin/env node
// Copy lint: reader-facing prose must be short, plain and number-attached.
//
// Rules
//   1. No sentence over 16 words.
//   2. No semicolon in reader-facing prose. Two clauses are two sentences.
//   3. No unexplained jargon in prose. Labels and headers are exempt.
//   4. No numbered parenthetical inside prose. "ECMWF IFS (0.25°) alone is
//      closer, at 0.49°C" puts the reader's eye on a figure before they know
//      what it measures.
//
// Opt-outs
//   // copy-lint: allow          skip the line
//   // copy-lint: allow-jargon   skip rule 3 for the whole file
//   // copy-lint: allow-file     skip the whole file

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const SRC = join(ROOT, 'src');

// Vendor registry components carry their own copy contract.
const SKIP_DIRS = ['components/spectrumui'];

const MAX_WORDS = 16;
const MAX_NUMBERS = 2;

// Terms a citizen cannot parse without being told what they mean.
const JARGON = [
  'RMSE', 'MAE', 'CSI', 'POD', 'FAR', 'BSS', 'ETS', 'NWP', 'NCMRWF', 'RPI',
  'P10-P90', 'inverse-RMSE', 'reanalysis', 'standard deviation',
  'skill score', 'ensemble member', 'bias correction', 'percentile',
  'quantile', 'CRPS', 'convective', 'diurnal', 'synoptic', 'holdout',
  'spread-error',
];

// Props whose string value is code, not prose.
const CODE_PROPS = new Set([
  'className', 'src', 'href', 'type', 'id', 'key', 'name', 'variant', 'size',
  'color', 'method', 'icon', 'role', 'as', 'to', 'path', 'target', 'rel',
  'autoComplete', 'inputMode', 'min', 'max', 'step', 'pattern', 'accept',
  'lang', 'dir', 'viewBox', 'd', 'fill', 'stroke', 'cx', 'cy', 'r', 'x', 'y',
  'width', 'height', 'opacity', 'strokeWidth', 'fontFamily', 'textAnchor',
  'charSet', 'viewBox', 'strokeDasharray', 'strokeLinecap', 'markerEnd',
  'class', 'for',
]);

const CSS_LIKE = /[a-z-]+\s*:\s*[^;]+;|@media|rgba?\(/i;
const URL_LIKE = /^(https?:|\/|mailto:|#)/;
const PATH_LIKE = /^[A-Z_]{2,}$|^\/[a-z/_-]+$/;
// Tailwind and SVG geometry: `text-2xl sm:text-3xl`, `M92.8 37 A40 40 ...`
const TW_GEOMETRY = /\b(?:[a-z]+:)?(?:[a-z]+-)?(?:\d+(?:\.\d+)?(?:px|rem|em|%)|[trblxy]-\d+|text-\w+)/;

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const rel = relative(SRC, path);
      if (SKIP_DIRS.some((d) => rel === d || rel.startsWith(`${d}/`))) continue;
      walk(path, out);
    } else if (/\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

const words = (s) => s.match(/[A-Za-z][A-Za-z'’-]*|[0-9]+(?:[.,][0-9]+)*/g) || [];
const numbers = (s) => s.match(/\d+(?:[.,]\d+)*/g) || [];

// Decode HTML entities without embedding literal entity text in this file.
const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', deg: '°',
  mdash: '—', ndash: '–', middot: '·', rsquo: "'", lsquo: "'",
  ldquo: '"', rdquo: '"', hellip: '…', times: '×', minus: '−',
};
const decode = (s) =>
  s.replace(/&(#\d+|[a-z]+);/gi, (full, name) => {
    if (name[0] === '#') return String.fromCharCode(Number(name.slice(1)));
    return ENTITIES[name.toLowerCase()] ?? full;
  });

// Split on sentence punctuation, but never inside a decimal or an abbreviation.
function sentences(text) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=["'(A-Z0-9])/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

const isProse = (text) => {
  const raw = text.trim();
  if (!raw) return false;
  // Angle brackets in the raw source mean JSX or a tag, not prose.
  if (/[{}<>]/.test(raw)) return false;
  const t = decode(raw);
  if (!t) return false;
  if (CSS_LIKE.test(t) || URL_LIKE.test(t) || PATH_LIKE.test(t)) return false;
  if (t.includes('://') || t.includes('${')) return false;
  // SVG path data and Tailwind utility strings.
  if (/^[MmLlHhVvCcSsQqTtAaZz]\s*[\d.\-\s]/.test(t)) return false;
  if (/^rotate\(|^translate\(|^scale\(/.test(t)) return false;
  if (TW_GEOMETRY.test(t) && !/[A-Z][a-z]+\s+[a-z]/.test(t)) return false;
  return true;
};

const findings = [];

for (const file of walk(SRC)) {
  const source = readFileSync(file, 'utf8');
  if (source.includes('copy-lint: allow-file')) continue;
  // Brand marks, legal notices and sample payloads are not UI copy.
  const rel = relative(SRC, file);
  if (/^(components\/brand\/|components\/common\/ModelEmblem|data\/)/.test(rel)) continue;
  // Page metadata is a search-result description, not on-screen prose.
  if (rel === 'app/layout.tsx') continue;

  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );

  const lines = source.split('\n');
  const allowJargon = source.includes('copy-lint: allow-jargon');

  // An opt-out may sit on the flagged line, on the line above it, or inside
  // the enclosing JSX element (the natural place for a JSX comment).
  const lineAllowed = (line) =>
    (lines[line - 1]?.includes('copy-lint: allow') ?? false) ||
    (lines[line - 2]?.includes('copy-lint: allow') ?? false);

  const elementAllowed = (node) => {
    let n = node;
    while (n) {
      if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
        const text = n.getText(sourceFile);
        if (text.includes('copy-lint: allow')) return true;
      }
      n = n.parent;
    }
    return false;
  };

  const report = (node, text, kind = 'prose') => {
    if (!isProse(text)) return;
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    const lineNo = line + 1;
    if (lineAllowed(lineNo) || elementAllowed(node)) return;
    const prose = decode(text).replace(/\$\{[^}]*\}/g, 'X').trim();
    const w = words(prose);
    if (w.length < 3) return;

    // A label names a thing. It may carry a metric code because the code is
    // the name. It may not run on.
    const isLabel = kind === 'label' || (!/[.!?]$/.test(prose) && w.length <= 8);

    for (const sentence of sentences(prose)) {
      const sw = words(sentence);
      if (sw.length < 3) continue;
      const where = `${relative(ROOT, file)}:${lineNo}`;

      if (sw.length > MAX_WORDS) findings.push(`${where}  ${sw.length} words  ${sentence}`);
      if (sentence.includes(';')) findings.push(`${where}  semicolon  ${sentence}`);
      const n = numbers(sentence).length;
      // A list of values ("00, 06, 12 and 18 UTC") reads as one figure, not four.
      const isList = /(?:\d+(?:\.\d+)?\s*,\s*){2,}/.test(sentence) || /\d+\s+and\s+\d+/.test(sentence);
      if (n > MAX_NUMBERS && !isLabel && !isList) {
        findings.push(`${where}  ${n} numbers  ${sentence}`);
      }
      if (!allowJargon && !isLabel) {
        for (const term of JARGON) {
          const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          // Acronyms are uppercase. Case-sensitive matching keeps "How far
          // each model was off" from reading as the FAR metric.
          if (new RegExp(`\\b${escaped}\\b`).test(sentence)) {
            findings.push(`${where}  jargon "${term}"  ${sentence}`);
            break;
          }
        }
      }
    }
  };

  const visit = (node) => {
    // JSX text nodes. A heading or a label may carry a metric code.
    if (ts.isJsxText(node)) {
      const parent = node.parent;
      const tag = parent && ts.isJsxElement(parent) ? parent.openingElement.tagName.getText(sourceFile) : '';
      const kind = /^h[1-6]$|^(strong|em|b|i|span|code|kbd|sup|sub)$/.test(tag) ? 'label' : 'prose';
      report(node, node.getText(sourceFile), kind);
    }

    // JSX attributes holding prose.
    if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText(sourceFile);
      if (!CODE_PROPS.has(name) && !/^(data-|aria-)/.test(name)) {
        const init = node.initializer;
        const kind = /^(title|label|heading|caption|legend|metric|unit|term)$/.test(name) ? 'label' : 'prose';
        if (ts.isStringLiteral(init)) report(init, init.text, kind);
        else if (ts.isJsxExpression(init) && init.expression) {
          const expr = init.expression;
          if (ts.isStringLiteral(expr)) report(expr, expr.text, kind);
          else if (ts.isNoSubstitutionTemplateLiteral(expr)) report(expr, expr.text, kind);
          else if (ts.isTemplateExpression(expr)) {
            for (const span of [expr.head, ...expr.templateSpans]) {
              if (ts.isTemplateHead(span) || ts.isTemplateMiddle(span)) report(span, span.text, kind);
              else if (ts.isTemplateTail(span)) report(span, span.text, kind);
            }
          }
        }
      }
    }

    // Bare strings that are prose: variables, object fields, array items, returns.
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const parent = node.parent;
      const inJsxAttr =
        ts.isJsxAttribute(parent) ||
        (ts.isJsxExpression(parent) && ts.isJsxAttribute(parent.parent));
      const inImport = ts.isImportDeclaration(parent);
      const inType = parent.kind === ts.SyntaxKind.TypeReference ||
        ts.isTypeReferenceNode(parent) || ts.isTypeAliasDeclaration(parent);
      const inJsDoc =
        parent.kind >= ts.SyntaxKind.FirstJSDocNode &&
        parent.kind <= ts.SyntaxKind.LastJSDocNode;

      if (!inJsxAttr && !inImport && !inType && !inJsDoc) {
        const text = node.text;
        // Template literal parts get reported individually; skip the whole template.
        if (ts.isTemplateExpression(parent)) {
          // handled by the JsxAttribute branch or ignored here
        } else if (
          ts.isVariableDeclaration(parent) ||
          ts.isPropertyAssignment(parent) ||
          ts.isArrayLiteralExpression(parent) ||
          ts.isReturnStatement(parent) ||
          ts.isCaseClause(parent) ||
          ts.isShorthandPropertyAssignment(parent)
        ) {
          report(node, text);
        }
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
}

if (findings.length) {
  console.error(`copy-lint: ${findings.length} finding(s)\n`);
  for (const f of findings) console.error(`  ${f}`);
  console.error('\nRewrite each sentence: one idea per sentence, number attached to its meaning.');
  process.exit(1);
}

console.log('copy-lint: clean');

// ---------------------------------------------------------------------------
// Python side. The API composes reader-facing prose at runtime (advisories,
// confidence explanations, resource recommendations), so a source-only scan of
// the frontend cannot see it.
//
// Scope: only the modules whose strings reach a user screen. Pipeline logs and
// internal docstrings are developer-facing and stay as they are.
// ---------------------------------------------------------------------------
const REPO = join(ROOT, '..');
const PY_SKIP = new Set([
  '__pycache__', '.venv', 'node_modules', '.git', 'tests', 'scripts',
  '.verify-build', '.planning', 'scratch', 'outputs', 'data',
]);

// Files that put prose in front of a reader.
const PY_USER_FACING = [
  'app.py',
  'ai/advisories.py',
  'ai/alerts.py',
  'ai/confidence_engine.py',
];

function walkPy(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (PY_SKIP.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walkPy(path, out);
    else if (entry.name.endsWith('.py')) out.push(path);
  }
  return out;
}

const PY_JARGON = [
  'RMSE', 'MAE', 'CSI', 'POD', 'FAR', 'BSS', 'ETS', 'NWP', 'NCMRWF', 'RPI',
  'ERA5', 'CRPS', 'reanalysis', 'percentile', 'quantile', 'convective',
  'diurnal', 'synoptic', 'holdout', 'ensemble member', 'bias correction',
];

const pyFindings = [];

// Replace f-string placeholders with a single stand-in word so the sentence
// scanner sees prose, not interpolation syntax.
const flattenPlaceholders = (s) => s.replace(/\{[^{}]*\}/g, 'X');

// A Python string literal that carries prose: long enough, has letters, and is
// not a path, key, format spec or code token.
const looksLikeProse = (s) => {
  const t = s.trim();
  if (t.length < 20 || t.length > 400) return false;
  if (!/[a-z]/.test(t) || !/\s/.test(t)) return false;
  if (/^[A-Z_]{2,}$/.test(t)) return false;                 // CONSTANT
  if (/^https?:\/\//.test(t) || /^[\w/.-]+\.(csv|json|py|ts|tsx)$/.test(t)) return false;
  if (/^[a-z_]+(\.[a-z_]+)+$/.test(t)) return false;         // dotted key
  // A literal `{` or `[` at the start means a dict or list literal. An
  // f-string placeholder may also start the string, so flatten first.
  if (/^[{[]/.test(flattenPlaceholders(t).trim())) return false;  // json blob
  return true;
};

for (const file of walkPy(REPO)) {
  const rel = relative(REPO, file);
  if (!PY_USER_FACING.includes(rel)) continue;
  const source = readFileSync(file, 'utf8');
  if (source.includes('copy-lint: allow-file')) continue;
  const lines = source.split('\n');

  // Triple-quoted strings and single/double-quoted strings on one line.
  const stringRe = /('''[\s\S]*?'''|"""[\s\S]*?"""|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g;
  let m;
  while ((m = stringRe.exec(source))) {
    const raw = m[0];
    if (raw.startsWith('"""') || raw.startsWith("'''")) {
      // A docstring: internal documentation, not reader-facing prose.
      continue;
    }
    const text = raw.replace(/^['"]{3}|['"]{3}$/g, '').replace(/^['"]|['"]$/g, '');
    if (!looksLikeProse(text)) continue;
    // SQL and log lines are not reader-facing.
    if (/^\s*(CREATE|SELECT|INSERT|UPDATE|DELETE|ALTER)\s/i.test(text)) continue;
    if (/^[-\\|=*\s]+$/.test(text)) continue;
    if (/^\s*\\n---/.test(text)) continue;
    const lineNo = source.slice(0, m.index).split('\n').length;
    const optOut = (lines[lineNo - 1] ?? '').includes('copy-lint: allow')
      || (lines[lineNo - 2] ?? '').includes('copy-lint: allow');
    if (optOut) continue;

    for (const raw of text.split(/(?<=[.!?])\s+(?=[A-Z0-9“"'])/)) {
      const s = flattenPlaceholders(raw).trim();
      if (!s) continue;
      const w = s.match(/[A-Za-z][A-Za-z'’-]*|[0-9]+(?:[.,][0-9]+)*/g) || [];
      if (w.length < 3) continue;
      const where = `${rel}:${lineNo}`;
      if (w.length > MAX_WORDS) pyFindings.push(`${where} ${w.length} words ${s}`);
      else if (s.includes(';')) pyFindings.push(`${where} semicolon ${s}`);
      else if (/\([^)]*\d[^)]*\)/.test(s)) pyFindings.push(`${where} numbered parenthetical ${s}`);
      else {
        for (const term of PY_JARGON) {
          if (new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(s)) {
            pyFindings.push(`${where} jargon "${term}" ${s}`);
            break;
          }
        }
      }
    }
  }
}

if (pyFindings.length) {
  console.error(`copy-lint (python): ${pyFindings.length} finding(s)\n`);
  for (const f of pyFindings) console.error(`  ${f}`);
  console.error('\nRewrite each sentence: one idea per sentence, number attached to its meaning.');
  process.exit(1);
}

console.log('copy-lint (python): clean');
