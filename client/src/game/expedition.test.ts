import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TRANSFER } from '../gpu/passage.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { Platform } from '../platform/platform.ts';
import type { Deployment } from './deployment.ts';
import { KIT, runAt, shellAt } from './shellForTests.ts';

// The arms' art makes canvases as it is read; nothing here is painted on one.
const pen: unknown = new Proxy({}, { get: (_pen, name) => (name === 'data' ? [] : () => pen), set: () => true });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => pen;
} as unknown as typeof OffscreenCanvas;
const { Expedition } = await import('./expedition.ts');

/** A player on a room's mission with `names`, which has come to `outcome`, on their way back from it. */
function back(outcome: 'out' | null, names: readonly string[], lost = false) {
  const { shell } = shellAt('orbit', { ...runAt('orbit'), hold: { outcome } as never });
  const seen = { paid: false, asked: 0, aboard: false, home: 0, told: 0, left: 0, turns: 0 };
  const squad = {
    ...{ line: null, frame: () => undefined, returns: () => void seen.told++, leave: () => void seen.left++ },
    ...{ state: lost ? 'over' : 'joined', tick: () => void seen.turns++ },
    get paid() {
      return seen.paid;
    },
  };
  const missions = new Expedition({
    platform: { menus: () => undefined, sound: { score: () => undefined }, view: {} } as unknown as Platform,
    ...{ shell, guns: KIT.guns, squad: squad as unknown as SquadLink, load: () => Promise.reject(new Error('unused')) },
    ...{ file: () => null, options: () => ({ assist: false, story: false, steady: false }) },
    ...{ landing: () => undefined, gathered: () => names.length > 1, line: () => undefined, landed: () => undefined },
    ...{ left: () => void seen.home++, rejoin: () => void seen.asked++, aboard: () => seen.aboard },
  });
  const play = { company: { seat: 0, names, owners: names.map((_name, seat) => seat), level: 1 } };
  missions.route.mission = { play, tick: () => undefined } as unknown as Deployment;
  const pass = (seconds: number) => {
    missions.frame();
    missions.route.step(seconds);
  };
  missions.tick({});
  missions.tick({});
  // The room ends one that is over by itself, once it has the last of the player's turns.
  assert.deepEqual([seen.told, seen.turns], outcome ? [0, 1] : [1, 0]);
  return { seen, pass, missions };
}

test('the way back from a mission is held until what it paid is in the player’s file', () => {
  const { seen, pass, missions } = back('out', ['Harrow', 'Quill']);
  pass(TRANSFER.cover + 1);
  assert.deepEqual([seen.home, seen.asked], [0, 0]);
  seen.paid = true;
  pass(0.1);
  pass(0.1);
  assert.deepEqual([seen.home, seen.asked], [0, 1], 'their file is read again, once');
  missions.renewed();
  pass(0.1);
  assert.equal(seen.home, 0, 'the deck is not there until the campaign plays on from the title');
  seen.aboard = true;
  pass(0.1);
  assert.deepEqual([seen.home, seen.left, missions.mission, missions.briefing.won], [1, 1, undefined, 1]);
});

test('one alone who leaves theirs is held for what they found, and one who leaves a Company down there is not', () => {
  const alone = back(null, ['Harrow']);
  alone.pass(TRANSFER.cover + 1);
  assert.equal(alone.seen.home, 0);
  const together = back(null, ['Harrow', 'Quill']);
  together.pass(TRANSFER.cover);
  assert.equal(together.seen.home, 1);
});

test('nobody is held for good: a room that is gone, or slow to say, lets them go', () => {
  const slow = back('out', ['Harrow']);
  slow.pass(5);
  assert.equal(slow.seen.home, 0);
  slow.pass(2);
  assert.equal(slow.seen.home, 1);
  const gone = back(null, ['Harrow'], true);
  gone.pass(TRANSFER.cover);
  assert.equal(gone.seen.home, 1);
});
