// The owner's text board: a page on claude.ai that lists every line of the game, takes the owner's wording of each and
// keeps it in the page's own database, for take.ts to put in the game.
import { element } from '../../../site/panel/dom.ts';
import { MOST, wordList, type Kind, type Term } from '../breaches.ts';
import { fastest, kindOnce, remarksOn, tidy, type Edit, type Line } from './edits.ts';

const EDITED = 'Your edits';
/** What a part of the game needs said about it. */
const ABOUT: Readonly<Record<string, string>> = {
  'Mission dialogue': 'In the order a player hears it. A sound goes between asterisks, as in *static*.',
  'Practice and backup lines':
    'Heard in practice, by a screen reader or not at all. What the mission says is in Mission dialogue.',
};
/** What a line is, where the code makes it plain. */
const KINDS: Readonly<Partial<Record<Kind, string>>> = {
  label: 'Button or label',
  heading: 'Heading',
  message: 'Message',
  hover: 'Hover text',
};
/** How many lines a list shows before it asks. */
const AT_ONCE = 150;

const find = <Kind extends HTMLElement>(id: string) => document.getElementById(id) as Kind;
const [areas, title, about, rows, more, readAll, status, search, unread, section] = [
  find('areas'),
  find('title'),
  find('about'),
  find('rows'),
  find<HTMLButtonElement>('more'),
  find<HTMLButtonElement>('read-all'),
  find('status'),
  find<HTMLInputElement>('search'),
  find<HTMLInputElement>('unread'),
  find<HTMLSelectElement>('section'),
];

/** What the page lists: a part of the game says the same words once. */
let lines: readonly Line[] = [];
/** The places that say each wording. */
const places = new Map<string, Line[]>();
let names: readonly string[] = [];
let terms: readonly Term[] = [];
let quickest = 0;
/** The wordings read in one part of the game. */
interface Marks {
  readonly ids: readonly string[];
}
/** What the database holds by its place there, `edits/<id>` or `read/<part>`, and what it has still to be sent: null
 *  takes it away. */
const saved = new Map<string, Edit | Marks>();
const unsent = new Map<string, Edit | Marks | null>();
let read = new Set<string>();
let database: Database | null = null;
let ready = false;
/** The key of the line being edited. */
let opened = '';
let shown = AT_ONCE;

const kept = (path: string) => (unsent.has(path) ? unsent.get(path) : saved.get(path)) ?? undefined;
const keptIn = (folder: string) =>
  [...new Set([...saved.keys(), ...unsent.keys()])]
    .filter((path) => path.startsWith(folder))
    .flatMap((path) => kept(path) ?? []);
const editOf = (id: string) => kept('edits/' + id) as Edit | undefined;
const edits = () => keptIn('edits/') as Edit[];
const keyOf = ({ file, place }: Line) => `${file}:${place}`;
const lineAt = (key: string) => lines.find((line) => keyOf(line) === key);
const isRead = ({ id }: Line) => read.has(id) || !!editOf(id);
const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-');
const area = () => [EDITED, ...names].find((name) => '#' + slug(name) === location.hash) ?? names[0] ?? '';

/** The lines the page lists now: those with the words looked for, the edited ones, or an area's. */
function listed(): Line[] {
  const wanted = tidy(search.value).toLowerCase();
  if (wanted)
    return lines.filter((line) =>
      [line.text, line.who, line.part, editOf(line.id)?.to].some((words) => words?.toLowerCase().includes(wanted)),
    );
  if (area() === EDITED) return lines.filter((line) => editOf(line.id) && places.get(line.id)![0] === line);
  // The line being edited stays, read or not.
  const left = (line: Line) => !unread.checked || !isRead(line) || keyOf(line) === opened;
  const within = (line: Line) => !section.value || line.part === section.value;
  return lines.filter((line) => line.area === area() && within(line) && left(line));
}

/** A line's words, each value the game fills in shown by what fills it. */
function worded(text: string, { fills = [] }: Partial<Line>): (Node | string)[] {
  let value = 0;
  return text.split(/(\{\w*\})/).map((part) => {
    if (part === '{}') return element('i', {}, [fills[value++] ?? 'value']);
    return /^\{\w+\}$/.test(part) ? element('i', {}, [part === '{call}' ? 'callsign' : part.slice(1, -1)]) : part;
  });
}

function rowOf(line: Line): HTMLElement {
  const edit = editOf(line.id);
  const changed = !!edit && edit.to !== line.text;
  const row = element('article', { id: keyOf(line) });
  row.classList.toggle('changed', !!edit);
  const marks = [
    line.when,
    KINDS[line.kind],
    line.within,
    line.seconds && `${line.seconds} seconds`,
    isRead(line) && 'Read',
  ];
  const place = marks.filter(Boolean).join(', ');
  row.append(element('p', { class: 'meta' }, [...(line.who ? [element('b', {}, [line.who])] : []), place]));
  if (opened === keyOf(line)) {
    row.classList.add('open');
    row.append(editorOf(line, edit));
    return row;
  }
  const words = edit?.to ?? line.text;
  const say = element('button', { type: 'button', class: 'say' }, worded(words || 'Taken out', line));
  say.addEventListener('click', () => open(keyOf(line)));
  const said = element('div', {}, [say]);
  if (changed) said.append(element('p', { class: 'was' }, ['Was: ', element('s', {}, worded(line.text, line))]));
  if (edit?.note) said.append(element('p', { class: 'noted' }, ['Note: ' + edit.note]));
  row.append(said);
  return row;
}

function editorOf(line: Line, edit: Edit | undefined): HTMLElement {
  const words = element('textarea', { id: 'words', rows: '2', spellcheck: 'true' });
  words.value = edit?.to ?? line.text;
  const note = element('input', { id: 'note', type: 'text', autocomplete: 'off' });
  note.value = edit?.note ?? '';
  const remarks = element('ul', { class: 'remarks', 'aria-live': 'polite' });
  const tell = () => {
    const to = tidy(words.value);
    const count = wordList(to).length;
    const kind = kindOnce(line, to);
    const most = MOST[kind];
    // Past the most, a remark says so.
    const held = kind && count <= most ? [element('li', { class: 'length' }, [`${count} of ${most} words`])] : [];
    const found = to === line.text ? [] : remarksOn(line, to, terms, quickest);
    remarks.replaceChildren(...held, ...found.map((each) => element('li', {}, [each])));
  };
  const changed = () => {
    tell();
    const edited = { id: line.id, was: line.text, to: tidy(words.value), note: note.value.trim() };
    change('edits/' + line.id, edited.to === line.text && !edited.note ? null : edited);
  };
  words.addEventListener('input', changed);
  note.addEventListener('input', changed);
  const keys = (event: KeyboardEvent) => {
    if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    const all = listed();
    const next = all[all.indexOf(line) + 1];
    open(event.key === 'Enter' && next ? keyOf(next) : '');
  };
  words.addEventListener('keydown', keys);
  note.addEventListener('keydown', keys);
  const done = element('button', { type: 'button', class: 'gold' }, ['Done']);
  done.addEventListener('click', () => open(''));
  const back = element('button', { type: 'button' }, ['Put back']);
  back.addEventListener('click', () => {
    words.value = line.text;
    note.value = '';
    changed();
    words.focus();
  });
  tell();
  const among = places.get(line.id)!.length;
  const everywhere = `The game says this in ${among} places. Your wording goes to all of them.`;
  return element('div', { class: 'edit' }, [
    element('label', {}, ['Your wording', words]),
    remarks,
    ...(among > 1 ? [element('p', { class: 'length' }, [everywhere])] : []),
    element('label', {}, ['Note to Claude, such as “add a line after this”', note]),
    element('div', { class: 'acts' }, [done, back]),
  ]);
}

/** Marks lines as read, in the part of the game each is in. */
function mark(those: readonly Line[]): void {
  for (const name of new Set(those.map((line) => line.area))) {
    const path = 'read/' + slug(name);
    const { ids } = (kept(path) as Marks | undefined) ?? { ids: [] };
    const fresh = those.filter((line) => line.area === name && !isRead(line)).map(({ id }) => id);
    if (fresh.length) change(path, { ids: [...new Set([...ids, ...fresh])] });
  }
}

/** Opens a line to edit, and closes the last as read, touching no other row but those that say the same. */
function open(key: string): void {
  if (!ready && key) return;
  const last = lineAt(opened);
  opened = key;
  if (last) mark([last]);
  for (const line of new Set([...(last ? places.get(last.id)! : []), lineAt(key)]))
    if (line) document.getElementById(keyOf(line))?.replaceWith(rowOf(line));
  if (key) {
    if (!document.getElementById(key)) {
      shown += AT_ONCE;
      list();
    }
    const words = document.getElementById('words') as HTMLTextAreaElement | null;
    words?.focus();
    words?.setSelectionRange(words.value.length, words.value.length);
    words?.closest('article')?.scrollIntoView({ block: 'nearest' });
  } else if (last) document.getElementById(keyOf(last))?.querySelector<HTMLElement>('.say')?.focus();
  tabs();
}

/** An edit of a line the game has changed since, to the owner's words or others: kept until the owner lets it go. */
function strayOf(edit: Edit): HTMLElement {
  const drop = element('button', { type: 'button' }, ['Let it go']);
  drop.addEventListener('click', () => {
    change('edits/' + edit.id, null);
    list();
  });
  const said = lines.some(({ text }) => text === edit.to);
  return element('article', {}, [
    element('p', { class: 'meta' }, [said ? 'In the game’s next version' : 'The game has changed this line since']),
    element('div', { class: 'edit' }, [
      element('p', {}, [edit.to || 'Taken out']),
      element('p', { class: 'was' }, ['Was: ', element('s', {}, [edit.was])]),
      element('div', { class: 'acts' }, [drop]),
    ]),
  ]);
}

function list(): void {
  const all = listed();
  const looking = !!search.value.trim();
  title.textContent = looking ? `${all.length} lines with “${search.value.trim()}”` : area();
  const strays = !looking && area() === EDITED ? edits().filter(({ id }) => !places.has(id)) : [];
  const nothing = area() === EDITED ? 'Nothing edited yet. Pick a part of the game.' : 'You have read every line here.';
  const none = all.length || strays.length ? '' : nothing;
  about.textContent = looking ? '' : none || (ABOUT[area()] ?? '');
  const nodes: HTMLElement[] = strays.map(strayOf);
  let part = '';
  for (const line of all.slice(0, shown)) {
    if (line.part !== part) nodes.push(element('h3', {}, [line.part]));
    part = line.part;
    nodes.push(rowOf(line));
  }
  rows.replaceChildren(...nodes);
  more.hidden = all.length <= shown;
  readAll.hidden = looking || all.slice(0, shown).every(isRead);
  section.parentElement!.hidden = looking || section.length < 3;
}

function tabs(): void {
  read = new Set((keptIn('read/') as Marks[]).flatMap(({ ids }) => ids));
  const count = (name: string) => {
    if (name === EDITED) return edits().length;
    const own = lines.filter((line) => line.area === name);
    return `${own.filter(isRead).length} of ${own.length}`;
  };
  areas.replaceChildren(
    ...[EDITED, ...names].map((name) => {
      const link = element('a', { href: '#' + slug(name) }, [name, element('span', {}, [`${count(name)}`])]);
      if (name === area() && !search.value.trim()) link.setAttribute('aria-current', 'page');
      return link;
    }),
  );
}

/** Offers the sections of the part of the game the page is at. */
function sections(): void {
  const counts = new Map<string, number>();
  for (const line of lines) if (line.area === area()) counts.set(line.part, (counts.get(line.part) ?? 0) + 1);
  const choice = (name: string, value: string) => element('option', { value }, [name]);
  section.replaceChildren(
    choice('All of it', ''),
    ...[...counts].map(([name, count]) => choice(`${name} (${count})`, name)),
  );
}

/** Says how the edits stand. */
function report(problem = ''): void {
  const count = edits().length;
  const all = count === 1 ? '1 edit' : `${count} edits`;
  if (problem) status.textContent = problem;
  else if (!ready) return;
  else if (unsent.size) status.textContent = 'Saving';
  else status.textContent = count ? `${all} saved. Tell Claude: put my text edits in the game.` : 'Nothing edited yet';
}

const KEPT = 'text-board-unsent';
/** Keeps what is not in the database yet, through a reload or a new version of the page. */
function keep(): void {
  claude?.hot?.snapshot(() => ({ unsent: [...unsent], opened }));
  try {
    localStorage.setItem(KEPT, JSON.stringify([...unsent]));
  } catch {
    // A browser that keeps nothing still saves to the database.
  }
}

const waiting = new Map<string, ReturnType<typeof setTimeout>>();
/** Keeps a change at its place in the database, and sends it once the typing stops. */
function change(path: string, to: Edit | Marks | null): void {
  unsent.set(path, to);
  keep();
  report();
  clearTimeout(waiting.get(path));
  waiting.set(
    path,
    setTimeout(() => void send(path), 500),
  );
}

const sending = new Set<string>();
/** Sends one change, one write at a time to its place, and again if it changed on the way or was refused. */
async function send(path: string): Promise<void> {
  if (!database || sending.has(path) || !unsent.has(path)) return;
  const value = unsent.get(path)!;
  sending.add(path);
  let problem = '';
  try {
    const place = database.doc(path);
    await (value ? place.set(value) : place.delete());
    if (value) saved.set(path, value);
    else saved.delete(path);
    if (unsent.get(path) === value) unsent.delete(path);
  } catch {
    problem = 'Not saved yet. Your edits are kept in this browser, and it tries again.';
  }
  sending.delete(path);
  keep();
  tabs();
  report(problem);
  if (unsent.has(path)) setTimeout(() => void send(path), problem ? 8000 : 0);
}

interface Snapshot {
  readonly docs: readonly { readonly id: string; data(): object | undefined }[];
  readonly metadata: { readonly fromCache: boolean };
}
interface Database {
  collection(path: string): { onSnapshot(next: (snapshot: Snapshot) => void, failed: (error: unknown) => void): void };
  doc(path: string): { set(value: object): Promise<void>; delete(): Promise<void> };
}
interface Claude {
  use(name: 'db'): Promise<Database | null>;
  readonly hot?: { snapshot(state: () => object): void; ready?(start: (state: object | null) => void): void };
}
const { claude } = globalThis as { claude?: Claude };

function restore(held: unknown): void {
  if (!Array.isArray(held)) return;
  for (const [path, value] of held as [string, Edit | Marks | null][]) if (!unsent.has(path)) unsent.set(path, value);
}

/** Follows one of the database's folders, and says each time whether the answer is the database's own. */
function follow(from: Database, folder: string, readAs: (id: string, data: object) => Edit | Marks) {
  return new Promise<void>((answered, failed) => {
    from.collection(folder).onSnapshot(({ docs, metadata }) => {
      for (const path of saved.keys()) if (path.startsWith(folder + '/')) saved.delete(path);
      for (const each of docs) saved.set(`${folder}/${each.id}`, readAs(each.id, each.data() ?? {}));
      refresh();
      if (!metadata.fromCache) answered();
      if (ready) report();
    }, failed);
  });
}

/** Draws everything again, unless the owner is typing: then only what lies outside the open line. */
function refresh(): void {
  tabs();
  if (document.getElementById('words')) return;
  const held = document.activeElement?.closest('article')?.id;
  list();
  if (held) document.getElementById(held)?.querySelector<HTMLElement>('.say')?.focus();
}

async function start(): Promise<void> {
  const load = async (file: string): Promise<unknown> => (await fetch(file)).json();
  const [found, told] = await Promise.all([load('lines.json'), load('about.json')]);
  const said = new Set<string>();
  for (const line of found as Line[]) places.set(line.id, [...(places.get(line.id) ?? []), line]);
  lines = (found as Line[]).filter(({ area, id }) => !said.has(area + id) && said.add(area + id));
  quickest = fastest(lines);
  ({ areas: names, terms } = told as { areas: readonly string[]; terms: readonly Term[] });
  names = names.filter((name) => lines.some((line) => line.area === name));
  sections();
  try {
    restore(JSON.parse(localStorage.getItem(KEPT) ?? '[]'));
  } catch {
    // Nothing readable was kept.
  }
  refresh();
  const late = setTimeout(
    () => report('Your saved edits cannot be reached yet. You can read, and edit once they load.'),
    10000,
  );
  database = (await claude?.use('db')) ?? null;
  if (!database) {
    clearTimeout(late);
    ready = true;
    return report('Saving is off here. Open this page on claude.ai, signed in, to save your edits.');
  }
  const stopped = () => {
    clearTimeout(late);
    report('The saved edits stopped answering. Reload the page to go on.');
  };
  const heard = [
    follow(database, 'edits', (id, data) => ({ was: '', to: '', note: '', ...data, id })),
    follow(database, 'read', (_id, data) => ({ ids: [], ...data })),
  ];
  Promise.all(heard).then(() => {
    clearTimeout(late);
    ready = true;
    for (const path of unsent.keys()) void send(path);
    report();
  }, stopped);
}

const turn = () => {
  opened = '';
  shown = AT_ONCE;
  tabs();
  list();
};
addEventListener('hashchange', () => {
  search.value = '';
  sections();
  turn();
  if (find('desk').getBoundingClientRect().top < 0) find('desk').scrollIntoView();
});
search.addEventListener('input', turn);
unread.addEventListener('change', turn);
section.addEventListener('change', turn);
readAll.addEventListener('click', () => {
  mark(listed().slice(0, shown));
  turn();
});
more.addEventListener('click', () => {
  shown += AT_ONCE;
  list();
});
claude?.hot?.ready?.((state) => {
  const { unsent: held, opened: last } = (state ?? {}) as { unsent?: unknown; opened?: string };
  restore(held);
  opened = last ?? '';
  if (lines.length) refresh();
});
start().catch(() => report('The game’s words did not load. Reload the page to try again.'));
