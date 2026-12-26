// The page draws from its own copies of the room's figures; each is read here from the room's Rust, as it stands.
import { callClock } from './ordnance/clock.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { guns } from './arms/guns.ts';
import { SCALE } from './field/meerkatGauge.ts';
import { carapace } from './scene/bulwark.ts';
import { issues, REACH, STRIKE, swing } from './hostiles/soldierIssue.ts';
import { fragClock } from '../platform/itemFacts.ts';
import { bulwarkTime, enemySize, stature, stores } from './scene/shared.ts';
import { orbitalStatus } from './scene/quickOrbitals.ts';
import { strikeRadius } from './scene/supportCue.ts';

const source = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const rust = (file: string) => source(`crates/mission/src/${file}`);

/** The numbers of `const name` in `file`: one, a list, or a struct's fields in order; `17.0 / 20.0` as its quotient. */
function constant(file: string, name: string): number[] {
  const value = new RegExp(`\\bconst ${name}: [^=]+= ([^;]+);`).exec(rust(file))?.[1];
  assert.ok(value, `${name} is in ${file}`);
  return [...value.matchAll(/-?\d+\.?\d*(?: \/ \d+\.?\d*)?/g)].map(([n]) =>
    n
      .split(' / ')
      .map(Number)
      .reduce((a, b) => a / b),
  );
}
const one = (file: string, name: string) => constant(file, name)[0];

/** The body of `fn name` in `file`, to the end of its function. */
function body(file: string, name: string): string {
  const text = rust(file),
    start = text.indexOf(`fn ${name}(`);
  assert.ok(start >= 0, `fn ${name} is in ${file}`);
  return text.slice(start, text.indexOf('\n    }\n', start));
}

test('each kind stands as tall as the room makes it', () => {
  const theirs = [...body('tables.rs', 'size').matchAll(/Self::(\w+) => ([\d.]+)/g)];
  // Fallen is the client-only figure in the wreck. Every combatant needs a size on both sides.
  assert.deepEqual(
    theirs.map(([, kind]) => kind!.toLowerCase()).sort(),
    Object.keys(enemySize)
      .filter((kind) => kind !== 'fallen')
      .sort(),
  );
  for (const [, kind, size] of theirs)
    assert.equal(enemySize[kind!.toLowerCase() as keyof typeof enemySize], Number(size), kind);
});

test("the Bulwark's strike, death cues, shell and health are the room's", () => {
  const names = ['LOCK', 'WINDUP', 'CONTACT', 'RECOVER', 'RUPTURE', 'BRACE', 'SHOULDER', 'SKULL'];
  assert.deepEqual(
    Object.values(bulwarkTime),
    names.map((name) => one('tables.rs', name)),
  );
  assert.equal(carapace, one('foes.rs', 'CARAPACE'));
  // The vault's meters fill from each part's full health: the shoulders', then the core's.
  const [core, shoulder] = /const full = part === 2 \? (\d+) : (\d+)/
    .exec(source('client/src/mission/scene/vault.ts'))!
    .slice(1)
    .map(Number);
  assert.deepEqual(constant('foes.rs', 'BULWARK_HEALTH'), [shoulder, shoulder, core]);
});

test('the Meerkat is drawn as large as the rules make it', () => {
  assert.equal(SCALE, one('vehicle.rs', 'MEERKAT_SCALE'));
});

test("a gate's way and bars, and the Repair Tool's hands and bit, are the room's", () => {
  const drawn = (file: string, name: string) =>
    Number(new RegExp(`\\b${name} = ([\\d.]+)`).exec(source(`client/src/mission/${file}`))?.[1]);
  for (const [file, name, theirs, constant] of [
    ['scene/holdWorld.ts', 'opening', 'hold.rs', 'OPENING'],
    ['scene/holdWorld.ts', 'tall', 'hold.rs', 'BARS'],
    ['arms/repairTool.ts', 'raises', 'repairs.rs', 'RAISES'],
    ['arms/repairTool.ts', 'ramp', 'repairs.rs', 'BRACE'],
  ] as const)
    assert.equal(drawn(file, name), one(theirs, constant), name);
});

test("the stores stand where the room's do", () => {
  const theirs = [...rust('tables.rs').matchAll(/store\(([-\d.]+), ([-\d.]+), (\d+), (true|false)\)/g)].map(
    ([, x, z, id, cell]) => ({ x: Number(x), z: Number(z), id: Number(id), type: cell === 'true' ? 'cell' : 'aid' }),
  );
  assert.equal(theirs.length, 11);
  assert.deepEqual(
    stores.map(({ x, z, id, type }) => ({ x, z, id, type })),
    theirs,
  );
});

test("a frag's clock is the room's", () => {
  assert.deepEqual(Object.values(fragClock), [
    one('tables.rs', 'FRAG_RELEASE_AT'),
    one('tables.rs', 'FRAG_RECOVER'),
    one('tables.rs', 'FRAG_FUSE'),
    one('tables.rs', 'FRAG_END'),
  ]);
});

test("each gun's magazine, rate, reload, commit and sound are the room's", () => {
  const theirs = [
    ...body('tables.rs', 'arms').matchAll(
      /Self::(\w+) => (?:\{\s*)?Arms \{\s*mag: ([\w:]+),\s*interval: ([\w:.]+),\s*reload: ([\d.]+),\s*commit: ([\d.]+),\s*fx: "(\w+)"/g,
    ),
  ];
  assert.deepEqual(
    theirs.map(([, key]) => key),
    Object.keys(guns),
  );
  for (const [, key, mag, interval, reload, commit, fx] of theirs) {
    const { mag: m, interval: i, reload: r, commit: c, fx: f } = guns[key!]!;
    const holds = mag!.endsWith('::TANK') ? one('ordnance/flamer.rs', 'TANK') : Number(mag);
    const every = interval === 'f64::INFINITY' ? Infinity : Number(interval);
    assert.deepEqual([m, i, r, c, f], [holds, every, Number(reload), Number(commit), fx], key);
  }
});

test("an orbital's call, strike and cooldowns are the room's", () => {
  assert.deepEqual(Object.values(callClock), [
    one('support.rs', 'RELEASE_AT'),
    one('support.rs', 'LOCK_AT'),
    one('support.rs', 'IMPACT_AT'),
  ]);
  assert.equal(strikeRadius, one('support.rs', 'STRIKE_RADIUS'));
  // Quick calls display the live room countdown, with no duplicate client timing table.
  const cooldown = [0, constant('refit.rs', 'SUPPLY_WAIT')[0]!, one('support.rs', 'STRIKE_WAIT')!, 0];
  const run = {
    step: 'pad' as const,
    profile: { boostPack: false },
    support: {
      available: [false, false, false, false],
      selected: 0 as const,
      flight: null,
      target: null,
      impact: null,
      crate: null,
      strikes: 2,
      cooldown,
    },
  };
  assert.deepEqual([orbitalStatus(run, 2), orbitalStatus(run, 3)], [`${cooldown[1]! / 60}:00`, `${cooldown[2]}S`]);
});

test("each class's weapon and the Honorblade keep the room's timing and reach", () => {
  const field = (text: string, name: string, base = '') =>
    Number((new RegExp(`\\b${name}: ([\\d.]+)`).exec(text) ?? new RegExp(`\\b${name}: ([\\d.]+)`).exec(base))![1]);
  const ranks = rust('rank.rs');
  const carbine = ranks.slice(ranks.indexOf('const CARBINE'), ranks.indexOf('};'));
  const own = (kind: string) => ranks.slice(ranks.indexOf(`Self::${kind} => Issue {`)).split('}')[0]!;
  const theirs = { light: carbine, heavy: own('Heavy'), scout: own('Scout') };
  for (const [kind, text] of Object.entries(theirs))
    for (const name of ['ready', 'interval', 'burst', 'reload', 'spread'] as const)
      assert.equal(issues[kind as keyof typeof issues][name], field(text, name, carbine), `${kind} ${name}`);
  assert.deepEqual([STRIKE, REACH], [one('faction/swing.rs', 'STRIKE'), one('faction/swing.rs', 'REACH')]);
  const total = (ms: readonly number[]) => ms.reduce((sum, each) => sum + each, 0) / 1000;
  assert.equal(total(swing.slice(0, 8)), STRIKE);
  assert.equal(total(swing), one('faction/swing.rs', 'END'));
  assert.equal(stature({ rank: 'miniboss' }), Number(/Self::Miniboss\) \{ ([\d.]+) \}/.exec(ranks)![1]));
});
