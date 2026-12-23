// The owner's sound board: a page on claude.ai that plays the game's scenes through the game's own score, offers other
// recordings in a sound's place, and keeps what the owner picks in the page's own database, for take.ts to put in the
// game.
import { element } from '../../../site/panel/dom.ts';
import { ART } from '../../../client/src/platform/art.ts';
import { MUSIC, RECORDED, ROOMS, SOUNDS, type Sound } from '../../../client/src/platform/soundSheet.ts';
import sheet from '../../../client/src/platform/sounds.json' with { type: 'json' };
import { MOMENTS } from '../moments.ts';
import { asItIs, chosen, keyOf, namesOf, OFFERS, offerFor, servedAs, settingOf, untouched } from './choices.ts';
import type { Kind, Line, Option, Pick } from './choices.ts';
import { SCENES, type Scene } from './scenes.ts';
import { register, Stage } from './stage.ts';

const get = <Tag extends HTMLElement>(id: string) => document.getElementById(id) as Tag;
type Table = Record<string, Line>;
/** The sheet the score reads, and a copy of it as the game has it. */
const live: Record<Kind, Table> = {
  sounds: SOUNDS as unknown as Table,
  recorded: RECORDED as unknown as Table,
  music: MUSIC as unknown as Table,
  rooms: ROOMS as unknown as Table,
};
const game = Object.fromEntries(
  Object.entries(live).map(([kind, table]) => [kind, structuredClone({ ...table })]),
) as Record<Kind, Table>;

const recordings = OFFERS.flatMap(({ kind, options }) => (kind === 'music' ? [] : options));
register(recordings);
// A score reads every recording its sheet names before it plays, so a pick is heard at once.
for (const { id, set } of recordings)
  live.sounds['option ' + id] = { use: '', level: 0, ...(set as Partial<Sound>), recording: id };
const stage = new Stage((name) => {
  const [from, hash] = ART[name];
  return hash ? servedAs(from, hash) : from;
});

// What is picked: as saved, as changed since, and each change's row and what it was, for Undo.
const saved = new Map<string, Pick>();
const drafts = new Map<string, Pick>();
const history: [string, Pick | undefined][] = [];
const pickOf = (kind: Kind, name: string): Pick =>
  drafts.get(keyOf(kind, name)) ?? saved.get(keyOf(kind, name)) ?? asItIs(kind, name);
const same = (one: Pick, two: Pick) =>
  one.option === two.option && one.volume === two.volume && one.more === two.more && one.note === two.note;
const unsaved = () => [...drafts].filter(([key, pick]) => !same(pick, saved.get(key) ?? asItIs(pick.kind, pick.name)));

/** Sets the score's sheet to the picks, or to the game as it is. */
function apply(mine: boolean): void {
  for (const kind of Object.keys(game) as Kind[]) Object.assign(live[kind], game[kind]);
  if (!mine) return;
  for (const { kind, name, option, volume } of new Map([...saved, ...drafts]).values()) {
    const picked = offerFor(kind, name)?.options.find(({ id }) => id === option);
    for (const each of namesOf(kind, name)) {
      const line = game[kind][each];
      if (line) live[kind][each] = chosen(line, picked, volume);
    }
  }
}

// The scene on the tape: its level as it played, as the game is and with the picks.
let scene: Scene | null = SCENES[0]!;
let playing: { row: string; from: number; seconds: number; trace: number[] | null } | null = null;
const traces = new Map<string, number[]>();
const mine = () => get<HTMLInputElement>('which-mine').checked;
const COLUMNS = 240;

function draw(): void {
  const canvas = get<HTMLCanvasElement>('trace');
  const [width, height] = [canvas.clientWidth, canvas.clientHeight];
  if (canvas.width !== width * 2 || canvas.height !== height * 2)
    [canvas.width, canvas.height] = [width * 2, height * 2];
  const pen = canvas.getContext('2d')!;
  pen.setTransform(2, 0, 0, 2, 0, 0);
  pen.clearRect(0, 0, width, height);
  if (!scene) return;
  const seconds = MOMENTS[scene.moment]!.seconds;
  const step = width / COLUMNS;
  for (const [which, colour] of [
    ['now', '#778394'],
    ['mine', '#ffc880'],
  ] as const) {
    pen.fillStyle = colour;
    pen.globalAlpha = which === (mine() ? 'mine' : 'now') ? 1 : 0.35;
    for (const [column, level] of (traces.get(`${scene.id} ${which}`) ?? []).entries())
      if (level) pen.fillRect(column * step, height * (1 - level), Math.max(1, step - 1), height * level);
  }
  pen.globalAlpha = 1;
  pen.fillStyle = '#2b3343';
  for (const [second] of scene.marks) pen.fillRect((second / seconds) * width, 0, 1, height);
  if (playing?.trace) {
    pen.fillStyle = '#ff644c';
    pen.fillRect((((performance.now() - playing.from) / 1000 / seconds) * width) | 0, 0, 2, height);
  }
}

function frame(): void {
  if (!playing) return draw();
  const age = (performance.now() - playing.from) / 1000;
  if (playing.trace) {
    const column = Math.min(COLUMNS - 1, Math.max(0, Math.floor((age / playing.seconds) * COLUMNS)));
    playing.trace[column] = Math.max(playing.trace[column] ?? 0, stage.level());
    const items = get('marks').children;
    scene?.marks.forEach(([second], index) =>
      items[index]?.classList.toggle('on', age >= second && age < second + 1.5),
    );
    draw();
  }
  requestAnimationFrame(frame);
}

function stop(): void {
  stage.stop();
  playing = null;
  get('status').textContent = '';
  for (const button of document.querySelectorAll('[aria-pressed="true"][data-play], #play'))
    button.setAttribute('aria-pressed', 'false');
  get('play').textContent = 'Play scene';
}

/** Plays with the picks or without, by `start`, and shows it on the button of `row`, or the scene's. */
function play(row: string, start: (begun: () => void, over: () => void) => Promise<void>, withPicks = mine()): void {
  const again = playing?.row === row && !row.includes('/');
  stop();
  if (again) return;
  apply(withPicks);
  const button = row ? document.querySelector(`[data-play="${CSS.escape(row)}"]`) : get('play');
  button?.setAttribute('aria-pressed', 'true');
  if (!row) button!.textContent = 'Stop';
  const seconds = scene ? MOMENTS[scene.moment]!.seconds : 0;
  const mineNow = (playing = { row, from: Infinity, seconds, trace: null });
  const waiting = setInterval(() => {
    if (playing !== mineNow || mineNow.from !== Infinity) return clearInterval(waiting);
    get('status').textContent = `Loading sounds: ${stage.read} of ${stage.wanted}`;
  }, 150);
  start(() => {
    if (playing !== mineNow) return;
    const { size } = stage.failed;
    get('status').textContent = size
      ? `${size} ${size === 1 ? 'sound' : 'sounds'} did not load. Press play again.`
      : '';
    playing.from = performance.now();
    if (!row && scene) {
      playing.trace = [];
      traces.set(`${scene.id} ${withPicks ? 'mine' : 'now'}`, playing.trace);
    }
    requestAnimationFrame(frame);
  }, stop).catch((error: unknown) => {
    if (playing !== mineNow) return;
    stop();
    get('status').textContent = `A sound did not load. Press play again. (${String(error)})`;
  });
}

// The rows.
const louder = (volume: number) =>
  volume ? `${Math.abs(volume)} dB ${volume > 0 ? 'louder' : 'quieter'}` : 'as it was';

function change(kind: Kind, name: string, next: Partial<Pick>): void {
  const key = keyOf(kind, name);
  const before = pickOf(kind, name);
  const after = { ...before, ...next };
  if (same(before, after)) return;
  const [last] = history.slice(-1);
  // One slide of a volume, or one note typed, is one step back.
  const goesOn = last?.[0] === key && ('note' in next || 'volume' in next) && steady === Object.keys(next)[0];
  if (!goesOn) history.push([key, drafts.get(key)]);
  steady = Object.keys(next)[0]!;
  drafts.set(key, after);
  // A change is there to be heard, so the scene goes on with it.
  get<HTMLInputElement>('which-mine').checked = true;
  if (playing) apply(true);
  mark(kind, name);
  keep();
}
let steady = '';

/** Shows a row's pick, in place, so a control being used keeps its focus. */
function mark(kind: Kind, name: string): void {
  const key = keyOf(kind, name);
  const row = document.getElementById(key);
  const pick = pickOf(kind, name);
  if (row) {
    row.classList.toggle('changed', !untouched(pick));
    for (const button of row.querySelectorAll<HTMLElement>('.options button'))
      button.setAttribute('aria-pressed', String(button.dataset['option'] === pick.option));
    const [range, out, more, note] = [
      row.querySelector<HTMLInputElement>('input[type=range]')!,
      row.querySelector('output')!,
      row.querySelector<HTMLInputElement>('input[type=checkbox]')!,
      row.querySelector<HTMLInputElement>('input[type=text]')!,
    ];
    range.value = String(pick.volume);
    out.textContent = louder(pick.volume);
    more.checked = pick.more;
    note.hidden = !pick.more;
    if (note !== document.activeElement) note.value = pick.note;
  }
  const count = unsaved().length;
  get('count').textContent = count ? `${count} ${count === 1 ? 'change' : 'changes'} not saved` : message;
  get<HTMLButtonElement>('undo').disabled = !history.length;
  get<HTMLButtonElement>('save').disabled = !count || saving;
}

function rowOf(kind: Kind, name: string): HTMLElement {
  const key = keyOf(kind, name);
  const offered: readonly Option[] = offerFor(kind, name)?.options ?? [];
  const solo = (row: string, withPicks: boolean) =>
    play(row, (begun, over) => stage.solo(kind, name, begun, over), withPicks);
  const options = offered.map((option, index) => {
    const from = option.author ? `“${option.title}” by ${option.author} on Freesound` : '';
    const letter = 'ABCDEF'[index]!;
    const button = element('button', { type: 'button', 'data-option': option.id, title: from }, [
      element('b', {}, [letter]),
      option.words,
    ]);
    button.addEventListener('click', () => {
      change(kind, name, { option: option.id });
      solo(`${key}/${letter}`, true);
    });
    return button;
  });
  if (options.length) {
    const now = element('button', { type: 'button', 'data-option': '' }, [
      element('b', {}, ['Now']),
      kind !== 'music'
        ? 'The sound in the game today'
        : game.music[name]!['plays']
          ? 'No fight music in the game today: the area’s own plays on'
          : 'The music in the game today',
    ]);
    now.addEventListener('click', () => {
      change(kind, name, { option: '' });
      solo(`${key}/now`, true);
    });
    options.unshift(now);
  }
  const alone = element('button', { type: 'button', 'data-play': key, 'aria-pressed': 'false' }, ['Play']);
  alone.addEventListener('click', () => solo(key, true));
  const range = element('input', { type: 'range', min: '-20', max: '12', step: '1', id: `${key}-volume` });
  range.addEventListener('input', () => change(kind, name, { volume: Number(range.value) }));
  range.addEventListener('change', () => {
    if (!playing || playing.row) solo(`${key}/volume`, true);
  });
  const more = element('input', { type: 'checkbox', id: `${key}-more` });
  more.addEventListener('change', () => change(kind, name, { more: more.checked }));
  const note = element('input', {
    type: 'text',
    id: `${key}-note`,
    maxlength: '300',
    placeholder: 'What should it sound like?',
    'aria-label': 'What it should sound like',
  });
  note.addEventListener('input', () => change(kind, name, { note: note.value }));
  return element('article', { id: key }, [
    element('div', { class: 'row' }, [
      element('h3', {}, [(kind === 'music' && scene ? 'Music: ' : '') + game[kind][name]!.use]),
      alone,
    ]),
    ...(options.length ? [element('div', { class: 'options' }, options)] : []),
    element('div', { class: 'set' }, [
      element('label', { class: 'volume' }, ['Volume', range, element('output', {}, [])]),
      element('label', {}, [more, 'Find me others']),
    ]),
    note,
  ]);
}

const GROUPS: readonly (readonly [string, Kind, readonly string[]])[] = [
  ...Object.entries(sheet.sounds).map(([group, rows]) => [group, 'sounds', Object.keys(rows)] as const),
  ['On the recorders and the radio', 'recorded', Object.keys(sheet.recorded)],
  ['Music', 'music', Object.keys(sheet.music)],
  ['The rooms’ own sound', 'rooms', Object.keys(sheet.rooms)],
];
/** The sounds a row of another sound sets too. */
const paired = new Set(OFFERS.flatMap(({ kind, names }) => names.slice(1).map((name) => keyOf(kind, name))));

/** The tabs that are lists: every sound with something new to pick, while there is any, and every sound. */
const LISTS = [
  ...(OFFERS.length ? [['new', 'New choices', 'Each sound that has something new to pick, by itself.'] as const] : []),
  ['all', 'Every sound', 'Each sound in the game, by itself. Open a group or find one by name.'],
] as const;
const TABS = [...LISTS.slice(0, -1), ...SCENES.map(({ id, title }) => [id, title] as const), ...LISTS.slice(-1)];

function show(): void {
  stop();
  const asked = location.hash.slice(1);
  const id = TABS.some(([tab]) => tab === asked) ? asked : TABS[0]![0];
  scene = SCENES.find((each) => each.id === id) ?? null;
  const list = LISTS.find(([each]) => each === id);
  for (const tab of get('tabs').children)
    tab.toggleAttribute('aria-current', (tab as HTMLAnchorElement).hash === '#' + id);
  get('stage').hidden = false;
  for (const part of ['play', 'tape', 'which']) get(part).hidden = !scene;
  get('find').hidden = id !== 'all';
  get('title').textContent = scene?.title ?? list![1];
  get('about').textContent = scene?.about ?? list![2];
  const rows: (readonly [Kind, string])[] = [];
  if (scene) {
    rows.push(...scene.rows);
    const { marks, moment } = scene;
    const seconds = MOMENTS[moment]!.seconds;
    get('marks').replaceChildren(
      ...marks.map(([second, words], index) => {
        const item = element('li', {}, [words]);
        const late = second / seconds > 0.75;
        // Close marks sit on lines of their own.
        item.style.cssText = `${late ? 'right' : 'left'}:${(late ? 1 - second / seconds : second / seconds) * 100}%;top:${(index % 4) * 18}px`;
        if (late) item.style.cssText += ';border-left:0;border-right:1px solid;padding:0 5px 0 0';
        return item;
      }),
    );
    get('rows').replaceChildren(...rows.map(([kind, name]) => rowOf(kind, name)));
  } else {
    const groups = GROUPS.flatMap(([title, kind, names]) => {
      const own = names.filter((name) => !paired.has(keyOf(kind, name)) && (id === 'all' || offerFor(kind, name)));
      if (!own.length) return [];
      rows.push(...own.map((name) => [kind, name] as const));
      return element('details', id === 'all' ? {} : { open: '' }, [
        element('summary', {}, [title]),
        element(
          'div',
          {},
          own.map((name) => rowOf(kind, name)),
        ),
      ]);
    });
    get('rows').replaceChildren(...groups);
    if (id === 'all') find();
  }
  for (const [kind, name] of rows) mark(kind, name);
  draw();
}

function find(): void {
  const words = get<HTMLInputElement>('search').value.trim().toLowerCase();
  for (const group of document.querySelectorAll('details')) {
    let found = 0;
    for (const row of group.querySelectorAll('article')) {
      row.hidden = !!words && !row.querySelector('h3')!.textContent.toLowerCase().includes(words);
      if (!row.hidden) found++;
    }
    group.hidden = !found;
    group.open = !!words;
  }
}

// Keeping the picks: in the page's database once saved, and what is not yet saved in this browser.
interface Snapshot {
  readonly docs: readonly { readonly id: string; data(): Pick & { was?: string } }[];
}
interface Database {
  collection(path: string): { onSnapshot(next: (snapshot: Snapshot) => void, failed: (error: unknown) => void): void };
  doc(path: string): { set(value: object): Promise<void> };
}
interface Claude {
  use(name: 'db'): Promise<Database | null>;
  readonly hot?: { snapshot(state: () => object): void; ready?(start: (state: object) => void): void };
}
const { claude } = globalThis as { claude?: Claude };
const KEPT = 'sound-board-drafts';
let database: Database | null = null;
let saving = false;
let message = 'Loading your saved picks';

const state = () => ({ drafts: unsaved().map(([, pick]) => pick) });
function keep(): void {
  claude?.hot?.snapshot(state);
  try {
    localStorage.setItem(KEPT, JSON.stringify(state()));
  } catch {
    // A browser that keeps nothing still saves to the database.
  }
}
const known = <Kept extends Partial<Pick>>(pick: Kept | undefined): pick is Kept & Pick =>
  !!pick?.kind && !!pick.name && Object.hasOwn(game[pick.kind] ?? {}, pick.name);
function restore(kept: { drafts?: Pick[] }): void {
  for (const pick of kept.drafts ?? [])
    if (known(pick)) drafts.set(keyOf(pick.kind, pick.name), { ...asItIs(pick.kind, pick.name), ...pick });
}

async function save(): Promise<void> {
  const changes = unsaved();
  if (!database) return offline(changes.map(([, pick]) => pick));
  saving = true;
  message = 'Saving';
  refresh();
  try {
    for (const [key, pick] of changes) {
      // What the game had when it was picked, so an older save is not put over a newer sound.
      const was = settingOf(game[pick.kind][pick.name]!);
      await database.doc('picks/' + key).set({ ...pick, was, at: new Date().toISOString() });
      saved.set(key, pick);
      if (drafts.get(key) === pick) drafts.delete(key);
    }
    history.length = 0;
    message = 'Saved. Tell Claude to put them in the game.';
  } catch (error) {
    message = '';
    get('status').textContent = `Your picks were not saved. Press save again. (${String(error)})`;
  }
  saving = false;
  keep();
  refresh();
}

/** With no database here, the picks go through the clipboard. */
function offline(picks: readonly Pick[]): void {
  void navigator.clipboard
    .writeText(JSON.stringify(picks))
    .then(() => (get('status').textContent = 'Saving is off here. Your picks are copied: paste them to Claude.'))
    .catch(() => (get('status').textContent = `Saving is off here. Send this to Claude: ${JSON.stringify(picks)}`));
}

const refresh = () => {
  const rows = document.querySelectorAll('article');
  const named = new Map(
    GROUPS.flatMap(([, kind, names]) => names.map((name) => [keyOf(kind, name), [kind, name]] as const)),
  );
  for (const { id } of rows) mark(...(named.get(id) as [Kind, string]));
  if (!rows.length) mark('sounds', 'step');
};

async function open(): Promise<void> {
  const late = setTimeout(() => {
    message = 'Your saved picks did not load. You can still listen.';
    refresh();
  }, 10_000);
  database = (await claude?.use('db')) ?? null;
  if (!database) {
    clearTimeout(late);
    message = 'Saving is off here. Save copies your picks.';
    return refresh();
  }
  database.collection('picks').onSnapshot(
    ({ docs }) => {
      clearTimeout(late);
      saved.clear();
      for (const each of docs) {
        const pick = each.data();
        // One of a sound that has changed since is in the game already.
        if (known(pick) && pick.was === settingOf(game[pick.kind][pick.name]!))
          saved.set(each.id, { ...asItIs(pick.kind, pick.name), ...pick });
      }
      if (!message.startsWith('Saved.')) message = saved.size ? 'Your picks are saved' : 'Nothing changed yet';
      refresh();
    },
    () => {
      clearTimeout(late);
      message = 'Your saved picks did not load. You can still listen.';
      refresh();
    },
  );
}

get('tabs').append(...TABS.map(([id, title]) => element('a', { href: '#' + id }, [title])));
get('play').addEventListener('click', () => {
  if (scene) play('', (begun, over) => stage.play(scene!.moment, begun, over));
});
get('undo').addEventListener('click', () => {
  const last = history.pop();
  if (!last) return;
  const [key, before] = last;
  if (before) drafts.set(key, before);
  else drafts.delete(key);
  steady = '';
  if (playing) apply(true);
  keep();
  refresh();
});
get('save').addEventListener('click', () => void save());
get('which').addEventListener('change', () => {
  if (playing && !playing.row) apply(mine());
  draw();
});
get('search').addEventListener('input', find);
addEventListener('hashchange', show);
new ResizeObserver(draw).observe(get('trace'));
try {
  restore(JSON.parse(localStorage.getItem(KEPT) ?? '{}') as object);
} catch {
  // Nothing kept, or nothing that can be read.
}
show();
claude?.hot?.ready?.((kept) => {
  restore(kept ?? {});
  refresh();
});
void open();
