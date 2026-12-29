// Every line a player reads or hears, from the code that runs: the client's and the desktop app's scripts, the code
// they share with the servers, the servers' replies, the website, its launcher and panel, the Discord bot and the
// rules' Rust. A script is read by the compiler's own parse. A sum of strings is one line, each value it fills in
// written `{}`, and markup is read as the words between its tags.
//
//     node tools/words/gameWords.ts [<part of a path>]   lists the lines, each with its place and kind
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import tsc from 'typescript';
import type { Kind } from './breaches.ts';

export interface Word {
  readonly file: string;
  readonly line: number;
  readonly text: string;
  readonly kind: Kind;
  /** The names in the code that hold a line, and the mission's step its code asks for: `scenes.survey`. */
  readonly from?: string;
  /** Who says a line, and in how many seconds, where the code writes both before it. */
  readonly who?: string;
  readonly seconds?: number;
  /** What fills each `{}`, as the code has it. */
  readonly fills?: readonly string[];
}

const SCRIPTS = /^(client\/src|desktop\/src|shared|server|site)\/.+\.(c?ts|js)$/;
/** The pages, and the launcher's feed. */
const PAGES = /^(client|site)\/.+\.(html|json)$/;
const RUST = /^crates\/(mission|room|rules)\/src\/.+\.rs$/;
const TESTS = /\.test\.ts$|ForTests\.ts$|\.d\.ts$|(^|[/_])tests\.rs$/;
/** The accounts' blocked names, which no one is shown. */
const NEVER_SHOWN = new Set(['server/accounts/blockedWords.ts']);
/** The files whose sentences someone says. */
const SPOKEN = new Set([
  'client/src/game/courtResidents.ts',
  'client/src/mission/dialogue.ts',
  'client/src/mission/operations/shiftRadio.ts',
  'client/src/mission/passageDialogue.ts',
  'client/src/mission/rescueDialogue.ts',
  'shared/crew/marketStock.ts',
]);

/** Calls whose strings are names, selectors, keys or a developer's log. */
const CODE_CALLS =
  /^(console\.\w+|assert(\.\w+)?|require|import|matchMedia|fetch)$|\.(querySelector(All)?|getElementById|closest|matches|(add|remove)EventListener|(get|remove|has)Attribute|createElement|startsWith|endsWith|includes|(last)?indexOf|split|join|replace(All)?|match|test|pad(Start|End)|getContext|get|has|delete|(get|set|remove)Item|toggle|prepare|exec|(get|set|remove)Property|load)$/;
const ERROR = /^\w*(Error|Exception)$/;
const CODE_PROPERTIES = new Set(['key', 'keys', 'class', 'className', 'id', 'cursor', 'font', 'code']);
/** An HTTP header, whose value is a browser's to read. */
const HEADER = /^'([A-Z][a-z]+(-[A-Z][a-z]+)+|access-control-[a-z-]+)'$/;
const COMPARED = new Set([
  tsc.SyntaxKind.EqualsEqualsEqualsToken,
  tsc.SyntaxKind.ExclamationEqualsEqualsToken,
  tsc.SyntaxKind.InKeyword,
]);
const KIND_OF_CALL = new Map<string, Kind>([
  ['button', 'label'],
  ['title', 'heading'],
]);
const KIND_OF_TAG = new Map<string, Kind>([
  ['button', 'label'],
  ...['h1', 'h2', 'h3', 'h4'].map((tag): [string, Kind] => [tag, 'heading']),
]);
/** Tags that style words within a line, and never end it. */
const INLINE = new Set(['strong', 'b', 'em', 'i', 'a', 'kbd']);
/** The names that hold a refusal, an error or a notice. */
const MESSAGE = /refus|error|problem|toast|notice/i;

/** A condition on the mission's step. */
const STEP = /\bstep === '(\w+)'/;
/** Values supplied by the code and the two names in the intro. */
const FILLED = /\{(?:call|player|commander)?\}/g;

/** Whether a string reads as words: never an id, a path, a style, a shader, a palette or code. */
export function looksLikeWords(text: string): boolean {
  // Clock times are player text. Mask their colon only while looking for code or a URL.
  const plain = text
    .replace(FILLED, ' ')
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, '$1.$2')
    .trim();
  // “I’m {commander}.” has just a contraction left after masking the name.
  if (!/\p{L}['’]?\p{L}/u.test(plain)) return false;
  if (/[=<>{}\\`_[\]]|;(?! \p{L})|\|(?! )|--|\w\(|:\w|^[#.@/]|\w\/\w+\/|^\W*[a-z]+:\/\//u.test(plain)) return false;
  if (/\d(px|rem|em|vh|vw|deg)\b|^\W*px |\.(ts|js|json|png|webp|wav|bin|wasm)\b/.test(plain)) return false;
  const words = plain.split(/\s+/);
  if (words.every((word) => /^([0-9a-f]{6}|[A-Z]?\d+)$/i.test(word)) || /^M\d/.test(plain)) return false;
  if (words.length === 1) return /^\W*\p{Lu}[\p{L}'’.-]+\W*$/u.test(plain);
  return !words.some((word) => /[a-z][A-Z]\w*[a-z]\W*$|^[a-z]+-[a-z]+-/.test(word)) || /[.!?]$/.test(plain);
}

/** The words in a text that may be markup, each with the kind its tag gives it. */
export function wordsIn(markup: string): { readonly text: string; readonly kind: Kind | null }[] {
  if (!/<\/?[a-z]/i.test(markup)) return [{ text: markup, kind: null }];
  const found: { text: string; kind: Kind | null }[] = [];
  const open: string[] = [];
  let run = '';
  const end = () => {
    const kind = open.map((tag) => KIND_OF_TAG.get(tag)).find((held) => held !== undefined) ?? '';
    found.push({ text: run, kind });
    run = '';
  };
  for (const part of markup.split(/(<\/?[a-z][^>]*>?)/i)) {
    const tag = /^<(\/?)([a-z][a-z0-9]*)/i.exec(part);
    if (!tag) {
      run += part;
      continue;
    }
    for (const [, name, said] of part.matchAll(/\b(aria-label|placeholder|title|alt|content)="([^"]*)"/g))
      found.push({ text: said!, kind: name === 'title' ? 'hover' : '' });
    const name = tag[2]!.toLowerCase();
    if (INLINE.has(name)) continue;
    end();
    if (!tag[1]) open.push(name);
    else if (open.includes(name)) open.length = open.lastIndexOf(name);
  }
  end();
  return found;
}

const clean = (text: string) =>
  text
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&amp;', '&')
    .replace(/&[a-z]+;/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** A text's paragraphs and the points of its lists, each a line of its own. */
const paragraphs = (text: string) => text.split(/\n\s*\n|\n(?=•)/);

const isSum = (node: tsc.Node): node is tsc.BinaryExpression =>
  tsc.isBinaryExpression(node) && node.operatorToken.kind === tsc.SyntaxKind.PlusToken;
const isText = (node: tsc.Node): node is tsc.StringLiteralLike | tsc.TemplateExpression =>
  tsc.isStringLiteralLike(node) || tsc.isTemplateExpression(node);

/** A string, a template or a sum of them as one text, each value it fills in written `{}`. */
function textOf(node: tsc.Expression): string {
  if (tsc.isStringLiteralLike(node)) return node.text;
  if (tsc.isTemplateExpression(node))
    return node.head.text + node.templateSpans.map((span) => '{}' + span.literal.text).join('');
  if (isSum(node)) return textOf(node.left) + textOf(node.right);
  return '{}';
}

/** The values a text fills in, in their order. */
function fillsOf(node: tsc.Expression): string[] {
  if (tsc.isStringLiteralLike(node)) return [];
  if (tsc.isTemplateExpression(node)) return node.templateSpans.map((span) => span.expression.getText());
  return isSum(node) ? [...fillsOf(node.left), ...fillsOf(node.right)] : [node.getText()];
}

/** Whether a text stands where a person may read it, and never as a name, a key, a type or a comparison. */
function isShown(node: tsc.Node): boolean {
  const { parent } = node;
  if (tsc.isImportDeclaration(parent) || tsc.isExportDeclaration(parent) || tsc.isLiteralTypeNode(parent)) return false;
  if (tsc.isCaseClause(parent) || tsc.isTaggedTemplateExpression(parent) || tsc.isExpressionStatement(parent))
    return false;
  if (tsc.isElementAccessExpression(parent)) return false;
  if (tsc.isBinaryExpression(parent) && COMPARED.has(parent.operatorToken.kind)) return false;
  if (tsc.isPropertyAssignment(parent) || tsc.isPropertySignature(parent))
    return parent.name !== node && !CODE_PROPERTIES.has(parent.name.getText()) && !HEADER.test(parent.name.getText());
  // A list written as one string, split where it is written: names, or sounds.
  if (tsc.isPropertyAccessExpression(parent)) return parent.name.text !== 'split';
  if (!tsc.isCallExpression(parent) && !tsc.isNewExpression(parent)) return true;
  // The desks' errors are shown as they are and end as sentences. A developer's end with no full stop.
  if (ERROR.test(parent.expression.getText())) return textOf(node as tsc.Expression).endsWith('.');
  return !CODE_CALLS.test(parent.expression.getText());
}

/** The kind the code gives a text: by the call that draws it, or by the names of what holds it. */
function kindOf(node: tsc.Node, file: string): Kind {
  let step = node.parent;
  if (
    file === 'client/src/mission/operations/shiftManifest.ts' &&
    tsc.isPropertyAssignment(step) &&
    step.initializer === node
  )
    return 'message';
  // Silent Expedition records are [source, message]. A room name can come from the plan.
  if (
    (file === 'client/src/mission/operations/expeditionLog.ts' ||
      file === 'client/src/mission/operations/shiftPapers.ts') &&
    tsc.isArrayLiteralExpression(step) &&
    step.elements.length === 2
  )
    return step.elements[0] === node ? 'label' : 'message';
  while (tsc.isConditionalExpression(step) || tsc.isParenthesizedExpression(step)) step = step.parent;
  if ((tsc.isCallExpression(step) || tsc.isNewExpression(step)) && ERROR.test(step.expression.getText()))
    return 'message';
  if (tsc.isCallExpression(step)) return KIND_OF_CALL.get(step.expression.getText().split('.').at(-1)!) ?? '';
  for (; step; step = step.parent) {
    if (tsc.isBinaryExpression(step) && step.operatorToken.kind === tsc.SyntaxKind.EqualsToken)
      return MESSAGE.test(step.left.getText()) ? 'message' : '';
    const name = (step as Partial<tsc.NamedDeclaration>).name;
    if (name && tsc.isIdentifier(name) && MESSAGE.test(name.text)) return 'message';
  }
  return '';
}

/** A sentence someone says; a speaker's name and a key are none. */
const isSaid = (text: string) => /[.!?*]$/.test(text) && text !== '.';

/** The names that hold a line and the steps its conditions ask for, outermost first. */
function fromOf(node: tsc.Node): string {
  const names: string[] = [];
  for (let inner = node, outer = node.parent; outer; inner = outer, outer = outer.parent) {
    const { name } = outer as Partial<tsc.NamedDeclaration>;
    if (name && (tsc.isIdentifier(name) || tsc.isStringLiteral(name))) names.unshift(name.text);
    const asked = tsc.isIfStatement(outer) && inner === outer.thenStatement && STEP.exec(outer.expression.getText());
    if (asked) names.unshift(asked[1]!);
  }
  return names.join('.');
}

/** Who says a line and for how long, where its list or call has them before it: `start, end, who, line`, or the
 *  seconds alone. */
function cueOf(node: tsc.Node): Pick<Word, 'who' | 'seconds'> {
  const { parent } = node;
  const list = tsc.isArrayLiteralExpression(parent)
    ? parent.elements
    : tsc.isCallExpression(parent)
      ? parent.arguments
      : null;
  if (!list) return {};
  const place = list.indexOf(node as tsc.Expression);
  const [start, end, who] = [list[place - 3], list[place - 2], list[place - 1]];
  if (!who || !tsc.isStringLiteral(who) || isSaid(who.text)) return {};
  if (!end || !tsc.isNumericLiteral(end)) return { who: clean(who.text) };
  const from = start && tsc.isNumericLiteral(start) && +start.text < +end.text ? +start.text : 0;
  return { who: clean(who.text), seconds: Math.round((+end.text - from) * 100) / 100 };
}

export function wordsOfScript(file: string, code: string): Word[] {
  const source = tsc.createSourceFile(file, code, tsc.ScriptTarget.Latest, true);
  const found: Word[] = [];
  const visit = (node: tsc.Node, within: boolean): void => {
    const whole = isText(node) || isSum(node);
    if (whole && !within && isShown(node)) {
      const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      const parts = wordsIn(textOf(node)).flatMap(({ text, kind }) =>
        paragraphs(text).map((paragraph) => ({ text: clean(paragraph), kind })),
      );
      const fills = parts.length === 1 ? fillsOf(node) : [];
      for (const part of parts) {
        const { text } = part;
        if (!looksLikeWords(text)) continue;
        const said = SPOKEN.has(file) && isSaid(text);
        const kind = said ? (text.endsWith('!') ? 'bark' : 'line') : (part.kind ?? kindOf(node, file));
        const cue = said ? cueOf(node) : {};
        found.push({ file, line, text, kind, from: fromOf(node), ...cue, ...(fills.length && { fills }) });
      }
    }
    // A sum's own strings are read with it. What it fills in is read alone.
    tsc.forEachChild(node, (child) => visit(child, isSum(node) && (isText(child) || isSum(child))));
  };
  visit(source, false);
  return found;
}

/** A page's lines, or a feed's: every string its JSON holds. */
export function wordsOfPage(file: string, code: string): Word[] {
  const found: Word[] = [];
  const add = (raw: string, kind: Kind) => {
    // The place is where the line's first words stand, as many of them as no tag parts.
    const words = raw.trim().split(/\s+/);
    let place = -1;
    for (let count = Math.min(5, words.length); place < 0 && count > 0; count--)
      place = code.indexOf(words.slice(0, count).join(' '));
    const line = code.slice(0, Math.max(0, place)).split('\n').length;
    for (const text of paragraphs(raw).map(clean)) if (looksLikeWords(text)) found.push({ file, line, text, kind });
  };
  const walk = (value: unknown): void => {
    if (typeof value === 'string') add(value, '');
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  if (file.endsWith('.json')) walk(JSON.parse(code));
  else for (const { text, kind } of wordsIn(code.replace(/<!--[^]*?-->/g, ''))) add(text, kind ?? '');
  return found;
}

const ROW = /\(\s*(?:[\d.]+,\s*([\d.]+),\s*)?"(\p{Lu}[^"]*)",\s*$/u;
const CALL = /^\)?(?:\.into\(\))?,\s*([\d.]+)(?:,\s*"(\p{Lu}[^"]*)")?\s*,?\s*\)/u;
/** Who says a line of the rules and for how long: before it in a film's rows, or after it in its call. */
function cueInRust(before: string, after: string): { who?: string; seconds?: number } {
  const row = ROW.exec(before);
  const call = CALL.exec(after);
  const who = row?.[2] ?? call?.[2] ?? (/\.venn\(\s*$/.test(before) ? 'Venn' : undefined);
  const seconds = row?.[1] ?? call?.[1];
  return who ? { who, ...(seconds && { seconds: +seconds }) } : {};
}

/** The rules' lines: what a character says over the radio, and what is announced. A string is read whole, so its
 *  tests, which quote it, are left out. */
export function wordsOfRust(file: string, code: string): Word[] {
  const runs = code.split(/^#\[cfg\(test\)\]/m)[0]!;
  const found: Word[] = [];
  for (const match of runs.matchAll(/(\/\/.*)|"((?:[^"\\]|\\[^])*)"/g)) {
    const text = clean((match[2] ?? '').replace(/\\\n\s*/g, '').replace(/\{[^}]*\}/g, '{}'));
    if (!/^(\p{Lu}|\{\}|\*)/u.test(text) || !isSaid(text) || !looksLikeWords(text)) continue;
    const line = runs.slice(0, match.index).split('\n').length;
    const before = runs.slice(0, match.index);
    const holds = before.slice(
      Math.max(0, before.lastIndexOf('\npub const '), before.lastIndexOf('\nconst '), before.lastIndexOf('fn ')),
    );
    const step = [...holds.matchAll(/(?:step|next) == Step::(\w+)/g)].at(-1)?.[1];
    const from = [/^(?:fn|\n?(?:pub )?const) (\w+)/.exec(holds)?.[1], step].filter(Boolean).join('.');
    const after = runs.slice(match.index + match[0].length);
    const cue = cueInRust(before, after);
    // A receipt of the visor's is said by its function's one call, not always beside its words.
    if (!cue.who && /\.advise\(|"Visor"/.test(holds + after.split(/\n\s*(?:pub(?:\(\w+\))? )?fn /)[0]!))
      cue.who = 'Visor';
    if (text.startsWith('*') && !cue.who) continue;
    found.push({ file, line, text, kind: text.endsWith('!') ? 'bark' : 'line', from, ...cue });
  }
  return found;
}

/** Every line of one file, by what the file is. */
export function wordsOf(file: string, code: string): Word[] {
  if (file.endsWith('.rs')) return wordsOfRust(file, code);
  return PAGES.test(file) ? wordsOfPage(file, code) : wordsOfScript(file, code);
}

/** Every line in the repository at `root`. */
export function gameWords(root: string): Word[] {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
  });
  return files
    .split('\n')
    .filter((file) => [SCRIPTS, PAGES, RUST].some((kind) => kind.test(file)))
    .filter((file) => !TESTS.test(file) && !NEVER_SHOWN.has(file))
    .flatMap((file) => wordsOf(file, readFileSync(join(root, file), 'utf8')));
}

if (import.meta.main) {
  const part = process.argv[2] ?? '';
  for (const { file, line, text, kind } of gameWords(process.cwd()))
    if (file.includes(part)) process.stdout.write(`${file}:${line}\t${kind}\t${text}\n`);
}
