import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { BriefDrop, BriefingMenu, BriefMap } from '../platform/briefing.ts';
import { hears, onMap, sees, shifted } from './briefingMap.ts';
import {
  briefStage,
  footWords,
  jobWords,
  landingRead,
  ordersPanel,
  readAloud,
  readPanel,
  squadPanel,
} from './briefingPanel.ts';

const map: BriefMap = {
  ...{ kind: 'open', level: 2, picture: {} as ImageBitmap, west: -400, north: -400, metres: 800 },
  ...{ middle: { x: 0, z: 0 }, reach: 394, gates: [], exit: { x: 0, z: 200 }, arrival: 60 },
  camps: [
    { x: 100, z: 0, size: 'heavy', reach: 22 },
    { x: -100, z: 0, size: 'post', reach: 8 },
  ],
  jobs: [
    { task: 'machine', name: 'Old <mill>', x: 0, z: -300 },
    { task: 'nest', name: 'Roadside', x: 100, z: 0, nests: 3, size: 'heavy' },
    { task: 'carry', name: 'Convoy', x: 50, z: 90, to: { name: 'City plaza', x: 0, z: 90 } },
  ],
};
const dropAt = (x: number, z = 0, more: Partial<BriefDrop> = {}): BriefDrop => {
  const far = map.camps.map((camp) => Math.hypot(camp.x - x, camp.z - z)),
    near = Math.min(...far);
  return { x, z, asked: { x, z }, moved: 0, camp: far.indexOf(near), near, ...more };
};

test('the landing is read by the very ranges the rules give a guard', () => {
  const rules = readFileSync(new URL('../../../crates/mission/src/sortie/bands.rs', import.meta.url), 'utf8');
  const rule = (name: string) => Number(new RegExp(`const ${name}: f64 = (\\d+)\\.;`).exec(rules)![1]);
  assert.deepEqual([sees, hears], [rule('SEES'), rule('SHOT')]);
  // From the edge of the camp, not from its middle.
  const tone = (x: number) => landingRead(map, dropAt(x)).tone;
  assert.deepEqual([100 + 22 + sees, 100 + 22 + sees + 1].map(tone), ['seen', 'heard']);
  assert.deepEqual([100 + 22 + hears, 100 + 22 + hears + 1].map(tone), ['heard', 'clear']);
});

test('a landing that was moved says why and how far, and one put a step aside does not', () => {
  const moved = dropAt(0, 0, { why: 'Mountainside', moved: 31.6 });
  assert.equal(landingRead(map, moved).moved, 'Mountainside. Moved 32 m.');
  assert.equal(shifted({ ...moved, moved: 4 }), false);
  assert.equal(landingRead(map, { ...moved, moved: 4 }).moved, '');
  assert.equal(
    readAloud(landingRead(map, moved)),
    'Mountainside. Moved 32 m. No guards near. Large camp 100 m, Job 2 100 m, Way out 200 m.',
  );
  // The danger is written, and not told by its color alone.
  assert.match(readPanel(landingRead(map, dropAt(80))), /data-tone="seen".*Guards see you land/s);
});

test('the orders number the jobs as the map does, count every place held, and take no markup from a name', () => {
  const orders = ordersPanel('open', 2, map);
  assert.deepEqual(
    [...orders.matchAll(/data-do="job:(\d)"/g)].map(([, n]) => n),
    ['0', '1', '2'],
  );
  assert.match(orders, /Old &lt;mill&gt;/);
  assert.match(orders, /Camps<\/dt><dd>1<.*Guard posts<\/dt><dd>1<.*Transmat in<\/dt><dd>60 s</s);
  assert.match(orders, /data-do="level:2" aria-pressed="true"/);
  assert.match(orders, /Patrols are not/);
  assert.deepEqual(
    map.jobs.map((job) => jobWords(job)[0]),
    ['Start the machine and stay by it', 'Break 3 nests', 'Carry the cell to its cradle'],
  );
  assert.doesNotMatch(ordersPanel('open', 2, undefined), /data-do="job/, 'none until the map is there');
  const hold: BriefMap = { ...map, kind: 'hold', camps: [], jobs: [{ task: 'hold', name: '', x: 0, z: 0 }] };
  assert.doesNotMatch(ordersPanel('hold', 0, hold), /data-do="job/, 'the landing by the machine is not picked');
  assert.match(briefStage({ world: '<b>', site: 'Fen' }), /&lt;b&gt;/);
});

test('the first pad is the player’s own soldier, ready or not, and the others are plainly empty', () => {
  const menu: BriefingMenu = {
    ...{
      world: 'Kestrel',
      site: 'High Kite',
      kind: 'open',
      level: 1,
      frags: 2,
      patches: 3,
      steady: false,
      touch: false,
    },
    soldier: { name: 'Bram <Li>', call: 'Slip', record: null },
    gun: { name: 'Crimson', icon: 2 },
  };
  const waiting = squadPanel(menu, false);
  assert.match(waiting, /Slip.*Bram &lt;Li&gt;.*Not ready/s);
  assert.match(waiting, /Crimson.*--row:12\.5%/s);
  assert.equal(waiting.match(/brEmpty/g)!.length, 3);
  assert.match(squadPanel(menu, true), /data-ready.*>Ready</s);
});

test('the last button says what it does at each step, and counts down', () => {
  assert.deepEqual(footWords(0, undefined, false), ['Squad', '']);
  assert.deepEqual(footWords(0, undefined, true)[1], 'Pick a point on the map to land there.');
  assert.deepEqual(footWords(0, undefined, true, true)[1], '');
  assert.equal(footWords(1, undefined, true)[0], 'Ready up');
  assert.deepEqual(footWords(1, 2, true), ['Cancel', 'Transmat in 2']);
});

test('a point of the map is the same point of the ground both ways', () => {
  const { across, down, ground } = onMap({ middle: { x: 40, z: -10 }, reach: 394 }, 500);
  const back = ground(across(123), down(-77));
  assert.ok(Math.hypot(back.x - 123, back.z + 77) < 1e-9);
  assert.deepEqual([across(40), down(-10)], [250, 250]);
});
