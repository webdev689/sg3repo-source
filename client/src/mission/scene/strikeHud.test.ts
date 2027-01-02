import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { breaches } from '../../../../tools/words/breaches.ts';
import { BOMB, OPENS, PIECE, callClock } from '../ordnance/clock.ts';
import { C } from '../arms/painter.ts';
import { edge, setFrame, type Frame } from './frame.ts';
import { REF_SCREEN, screenOf, type Screen } from './screen.ts';

// The real HUD without the art of the arms, the actors and the items.
const bare: Readonly<Record<string, string>> = {
  '../arms/sheets.ts': 'export const ARMORY={glyphs:{}},iconAtlas={}',
  '../itemArt.ts': 'export const drawItem=()=>false,loadItems=()=>{}',
  './elsewhere.ts': 'export const Arms={draw(){},guns:{}},Hostiles={},Raum={},Keel={},Crew={portrait(){}},Wreck={}',
};
registerHooks({
  resolve: (specifier, context, next) =>
    specifier in bare
      ? { url: 'data:text/javascript,' + bare[specifier], shortCircuit: true }
      : next(specifier, context),
});
const { hud, lootWarnings } = await import('./hud.ts');
const { touchHud } = await import('./touch.ts');

type Spot = readonly [x: number, y: number];
/** A canvas that keeps each word and each shape in the order they are drawn, and the box it covers on the screen. */
function canvas() {
  const drawn: {
    word: string;
    font: string;
    colour: string;
    left: number;
    top: number;
    right: number;
    bottom: number;
  }[] = [];
  let [across, down, from]: Spot[] = [
    [1, 0],
    [0, 1],
    [0, 0],
  ];
  const way = (x: number, y: number): Spot => [across![0] * x + down![0] * y, across![1] * x + down![1] * y];
  const at = (x: number, y: number): Spot => [way(x, y)[0] + from![0], way(x, y)[1] + from![1]];
  const cover = (word: string, spots: readonly Spot[]) => {
    const [xs, ys] = [spots.map(([x]) => x), spots.map(([, y]) => y)];
    const [left, top, right, bottom] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (spots.length)
      drawn.push({ word, left, top, right, bottom, font: String(state['font']), colour: String(state['fillStyle']) });
  };
  const box = (x: number, y: number, w: number, h: number) => [at(x, y), at(x + w, y), at(x, y + h), at(x + w, y + h)];
  const kept: Spot[][] = [];
  let path: Spot[] = [];
  const line = (x: number, y: number) => path.push(at(x, y));
  const state: Record<string, unknown> = { globalAlpha: 1 };
  const own: Record<string, unknown> = {
    save: () => kept.push([across!, down!, from!]),
    restore: () => ([across, down, from] = kept.pop()!),
    translate: (x: number, y: number) => (from = at(x, y)),
    scale: (x: number, y: number) => ([across, down] = [way(x, 0), way(0, y)]),
    rotate: (by: number) => ([across, down] = [way(Math.cos(by), Math.sin(by)), way(-Math.sin(by), Math.cos(by))]),
    beginPath: () => (path = []),
    ...{ moveTo: line, lineTo: line },
    arc: (x: number, y: number, r: number) => path.push(...box(x - r, y - r, 2 * r, 2 * r)),
    fill: () => cover('', path),
    stroke: () => cover('', path),
    fillRect: (...sides: Parameters<typeof box>) => cover('', box(...sides)),
    fillText(word: string, x: number, y: number) {
      const wide = 6 * word.length;
      const left = x - wide * ({ center: 0.5, right: 1 }[String(state['textAlign'])] ?? 0);
      cover(word, box(left, y - 9, wide, 12));
    },
    measureText: (word: string) => ({ width: 6 * word.length }),
  };
  const ctx = new Proxy(state, {
    get: (_, name) =>
      own[String(name)] ??
      state[String(name)] ??
      (String(name).startsWith('create') ? () => ({ addColorStop() {} }) : () => undefined),
  });
  return { ctx, drawn };
}

const army = { strength: 100, full: 110, sweep: 0 };
const exit = { x: 80, z: 80, radius: 8, phase: 'locked', clock: 0, span: 20 };
const fight = { t: 10, level: 0, finds: [], hunted: false, use: null, outcome: null, exit };
const conquest = {
  ...{ ...fight, ours: 'Crimson', theirs: 'Dorset', attacks: true, armies: [army, army], friends: [], medics: [] },
  ...{ posts: [], won: null, armour: { pool: null, crews: [], falls: [], shells: [] } },
};
const wounded = { id: 0, x: 1, z: 20, kind: 'rescue', state: 'open', near: 0, alarm: true, left: 60, progress: 0 };
const front = {
  ...{ t: 10, ours: 'Crimson', region: 'contested', phase: 'contact', saved: 0, lost: 0, friends: [], crews: [] },
  ...{ sites: [{ ...wounded, hull: null, actor: 9 }], use: null, strike: null, radio: null },
};
const operation = { sortie: { ...fight, jobs: [], camps: [], caches: [] }, front };
const lane = [
  { x: 0, z: -8 },
  { x: 0, z: 8 },
];
const walker = {
  ...{ id: 14, kind: 'bulwark', hp: 50, x: 0, z: 13, wind: true, status: 'attack', dealt: false, t: 1, age: 1 },
  volley: { tracks: [lane], start: 64, finish: 66, radius: 3, phase: 1 },
};
const roam = {
  ...{ arms: 'roof', sides: [0, 0, 0, 0], springs: [0, 0, 0, 0], contact: 4, dirt: 0, shows: 0, side: 0 },
  ...{ service: 0, tipped: false, tumbles: 0 },
};
const panther = {
  ...{ id: 7, frame: 'panther', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, slip: 0, left: 0, right: 0 },
  ...{ full: 100, hp: 100, braking: 0, gear: 1, rpm: 0.3, wear: [0, 0, 0, 0], wrecked: null, roam },
  turret: { yaw: 0, pitch: 0, heat: 0, wait: 0, locked: false },
};

/** An enemy observer's call on the player, in the last second and a half before it lands. */
const called = (slot: number) => {
  const hit = slot === PIECE.artillery ? BOMB.hits : OPENS[slot]!;
  const rounds = [{ x: 0, z: -1, at: hit, gun: 0, salvo: 0 }];
  return { slot, army: 'theirs', anothers: true, age: hit - 1.4, x: 0, y: 0, z: -1, yaw: 0, seed: 5, rounds };
};
/** The player's own strike, just over. */
const over = { slot: PIECE.artillery, age: BOMB.hits + 1.5, x: 0, y: 0, z: -60, yaw: 0, seed: 5, killed: 2 };

interface View {
  readonly input?: 'keys' | 'pad' | 'touch';
  readonly screen?: Screen;
  readonly open?: boolean;
  readonly looting?: boolean;
}
/** The whole HUD, with all that is marked in the world standing right behind the strike's own plate. */
function show(state: object, { input = 'keys', screen = REF_SCREEN, open = false, looting = false }: View = {}) {
  const { ctx, drawn } = canvas();
  const run = {
    ...{ t: 65, step: 'operation', age: 65, dead: 0, hurt: 0, act: 1, action: 'idle', aim: 0, walk: 0, gun: 'Crimson' },
    p: { x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0, hp: 80, lag: 80, stam: 70, motion: { kind: 'ground', height: 0 } },
    ...{ host: [], fx: [], marks: [], craters: [], ramps: [], walls: [], cover: [], sites: [], hits: [], ammo: {} },
    ...{ works: [called(PIECE.railcannon)], frags: 0, frag: null, thrown: null, ...state },
  };
  setFrame({
    ...{ run, ctx, prefs: { steady: true }, profile: { look: {} }, screen },
    ...{ touchMode: input === 'touch', padMode: input === 'pad', playable: () => true, touches: new Map() },
    field: { height: () => 0, solids: [], stands: () => true, chart: {} },
    g: {
      cam: { x: 0, y: 1.7, z: 0, yaw: 0, pitch: 0 },
      project: () => ({ x: 384 + edge.x, y: 126 + edge.t, depth: 10, k: 8 }),
    },
  } as unknown as Frame);
  if (looting) lootWarnings();
  else {
    hud(-1, open);
    if (input === 'touch') touchHud();
  }
  return drawn;
}

const screens = [
  screenOf({ width: 568, height: 320, ratio: 2 }),
  screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] }),
  screenOf({ width: 1024, height: 768, ratio: 2 }),
  screenOf({ width: 2560, height: 1080, ratio: 1 }),
];
const riding = { brought: [], vehicles: [panther], ride: { id: 7, chair: 'wheel', stuck: 0 } };
const gunning = { vehicles: [panther], ride: { id: 7, boom: 0, marked: null, target: [0, 1, -60] } };
const calls = (support: object) => ({
  ...{ ...operation, brought: [{ slot: 15, id: 'meerkatAuto', ready: true, wait: 0 }] },
  support: { selected: 0, available: [], cooldown: [], strikes: 0, flight: null, crate: null, ...support },
});

test('a live search keeps danger, impact and boarding readings above the smallest landscape panel', () => {
  const state = {
    paused: true,
    company: { names: ['Pilot', 'Rook'] },
    hurt: 1,
    incoming: [{ born: 65, loss: 22, bearing: 0 }],
    host: [walker],
    sortie: { ...operation.sortie, exit: { ...exit, phase: 'closing', clock: 5 } },
    returnToArea: { left: 2, span: 10, bearing: 0 },
  };
  for (const screen of screens) {
    for (const attack of [{}, { works: [], ...calls({ flight: { slot: 3, age: 1, x: 2, z: -1 } }) }]) {
      const drawn = show({ ...attack, ...state }, { input: 'touch', screen, looting: true });
      for (const label of ['GET CLEAR', '−22 HP', 'TRANSMAT LEAVES']) {
        const at = drawn.findIndex(({ word }) => word === label);
        assert.ok(at >= 0, label);
        const { left, top, right, bottom } = drawn[at]!;
        assert.ok(top >= edge.t && bottom <= edge.t + 46 && left >= edge.l && right <= 768 + edge.r, label);
        // The recording pen overestimates the depth of a glyph by half a pixel above the clock's rail.
        const across = drawn
          .slice(at + 1)
          .filter((one) => one.left < right && one.right > left && one.top < bottom - 0.5 && one.bottom > top);
        assert.deepEqual(across, [], label);
      }
    }
  }
});
for (const [said, when, { open = false, ...state }] of [
  ['GET CLEAR', 'while a walker locks on', { ...operation, host: [walker] }],
  ['GET CLEAR', 'in a called vehicle while a walker locks on', { ...operation, host: [walker], ...riding }],
  ['GET CLEAR', 'beside a soldier who calls for help', operation],
  ['GET CLEAR', 'under the name of a called vehicle', { ...operation, brought: [], vehicles: [panther] }],
  ['GET CLEAR', 'before a crate of supplies', calls({ crate: { x: 0, z: -9, near: false } })],
  ['GET CLEAR', 'over a beacon of their own', calls({ flight: { slot: PIECE.barrage, age: 1, x: 0, z: -40 } })],
  ['GET CLEAR', 'beside the open list of calls', { ...calls({}), open: true }],
  ['GET CLEAR', 'in a fight for posts', { conquest }],
  ['GET CLEAR', 'at a gun in a fight for posts', { conquest, ...gunning }],
  ['2 KILLED', 'while a walker locks on', { ...operation, host: [walker], works: [over] }],
] as readonly [string, string, { open?: boolean }][])
  test(`the words ${said} stay in sight ${when}`, () => {
    for (const screen of screens)
      for (const input of ['keys', 'pad', 'touch'] as const) {
        const drawn = show(state, { input, screen, open });
        const at = drawn.findIndex(({ word }) => word.startsWith(said));
        assert.ok(at >= 0, 'they are said');
        const { left, top, right, bottom } = drawn[at]!;
        const across = drawn
          .slice(at + 1)
          .filter((one) => one.left < right && one.right > left && one.top < bottom && one.bottom > top);
        assert.deepEqual(across, [], `${input} at ${screen.width} by ${screen.height}`);
      }
  });

test('a pack on the ground asks to be taken, but for a soldier with a Medpatch in hand', () => {
  const landed = [{ slot: PIECE.boost, x: 0, z: -1, born: 0, near: true }];
  const asked = (held: boolean, kind = 'medkit') =>
    show({
      ...operation,
      works: [],
      landed,
      utility: { held, stock: 2, item: { kind, grade: 0, phase: 'idle', ms: 0 } },
    })
      .map(({ word }) => word)
      .includes('Take the Boost pack');
  assert.ok(asked(false));
  assert.ok(!asked(true), 'the rules take no other command with a Medpatch in hand');
});

test('what the player reads of each strike on them keeps the law on text', () => {
  for (const slot of [PIECE.artillery, PIECE.barrage, PIECE.railcannon]) {
    const said = show({ conquest, works: [called(slot)] }).find(({ word }) => word.startsWith('GET CLEAR'))!.word;
    assert.deepEqual(breaches({ text: said, kind: '' }), [], said);
    assert.match(said, /^GET CLEAR {4}Enemy .+ {3}\d\.\d s$/);
  }
});

test('the active beacon and strike use the same field plate, rail and faces above the prompt', () => {
  const drops = [
    {
      state: { ...calls({ flight: { slot: 2, age: callClock.land, x: 0, z: -40 } }), works: [] },
      name: 'FIELD SUPPLIES',
      phase: 'LOCK',
      left: '1.0 s',
      tone: C.teal,
    },
    {
      state: { ...calls({}), works: [{ ...over, age: BOMB.hits - 1 }] },
      name: 'ARTILLERY STRIKE',
      phase: 'INCOMING',
      left: '1.0 s',
      tone: C.warn,
    },
    {
      state: { ...calls({ flight: { slot: PIECE.mastiffAuto, age: 1, x: 0, z: -40 } }), works: [] },
      name: 'MASTIFF AUTOCANNON',
      phase: 'THROWN',
      left: '0.4 s',
      tone: C.teal,
    },
  ];
  for (const screen of screens)
    for (const input of ['keys', 'pad', 'touch'] as const)
      for (const { state, name, phase, left, tone } of drops) {
        const drawn = show(state, { input, screen });
        const x = 269 + edge.x,
          y = 331 + edge.b;
        const panel = drawn.filter(
          (one) => one.left >= x && one.right <= x + 230 && one.top >= y && one.bottom <= y + 31,
        );
        assert.ok(panel.some((one) => one.top === y && one.right - one.left === 220 && one.colour === C.ink));
        assert.ok(panel.some((one) => one.colour === C.glass && one.right - one.left === 230));
        assert.ok(panel.some((one) => one.top === y + 1 && one.colour === tone));
        assert.equal(
          panel.filter((one) => one.top === y + 24 && one.colour === C.ink && one.right - one.left === 1).length,
          9,
        );
        const title = panel.find((one) => one.word === name);
        const status = panel.find((one) => one.word === phase);
        const counter = panel.find((one) => one.word === left);
        assert.ok(
          title && status && counter,
          panel
            .map((one) => one.word)
            .filter(Boolean)
            .join(' '),
        );
        assert.match(title.font, /Barlow/);
        assert.match(status.font, /Space/);
        assert.match(counter.font, /DM/);
        assert.ok(Math.max(title.right, status.right) < counter.left);
      }
});

test('a recent strike result leaves the active row free for the next equipped piece and its own readiness', () => {
  const slot = PIECE.mastiffAuto;
  for (const ready of [true, false]) {
    const drawn = show({
      ...calls({ selected: slot }),
      brought: [{ slot, ready, id: 'mastiffAuto', wait: ready ? 0 : 75 }],
      works: [over],
    });
    const words = drawn.map((one) => one.word);
    assert.ok(words.includes('2 KILLED'));
    assert.ok(words.includes('MASTIFF AUTOCANNON'));
    assert.ok(words.includes('ARMED'));
    assert.ok(words.includes(ready ? 'READY' : 'WAIT'));
  }
});

test('a kinetic warning stays immediate through a wrist handoff and only the caller sees the strike countdown', () => {
  const flight = { slot: 3, x: 0, z: -1, age: 1 };
  const words = show({ ...calls({ flight }), works: [] }, { open: true }).map((one) => one.word);
  assert.ok(words.includes('GET CLEAR') && words.includes('1.4 s'));
  const other = show({ conquest, works: [{ ...over, age: BOMB.hits - 1, anothers: true }] });
  assert.ok(!other.some((one) => one.word === 'ARTILLERY STRIKE'));
});

test('the longest vehicle call clears equipment, the field prompt and the crouch button on either side of a notch', () => {
  const slot = PIECE.mastiffAuto;
  for (const safe of [
    [8, 50, 35, 22],
    [8, 22, 35, 50],
    [8, 50, 35, 50],
  ] as const) {
    const screen = { width: 768, height: 432, safe };
    const drawn = show(
      {
        ...calls({ selected: slot, crate: { x: 1, z: 1, near: true } }),
        brought: [{ slot, ready: true, id: 'mastiffAuto', wait: 0 }],
        works: [],
      },
      { input: 'touch', screen },
    );
    const title = drawn.find((one) => one.word === 'MASTIFF AUTOCANNON')!;
    const reading = drawn.find((one) => one.word === 'READY')!;
    const low = drawn.find((one) => one.word === 'LOW')!;
    const prompt = drawn.find((one) => one.word === 'Resupply')!;
    const glass = drawn.find(
      (one) =>
        one.colour === C.glass &&
        one.left <= title.left &&
        one.right >= reading.right &&
        one.top >= 331 + edge.b &&
        one.bottom < prompt.top,
    );
    assert.ok(glass);
    assert.ok(glass.left >= 233 + edge.l);
    assert.ok(glass.right <= (low.left + low.right) / 2 - 22);
    assert.ok(title.right < reading.left);
  }
});
