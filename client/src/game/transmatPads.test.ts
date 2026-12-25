import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import { BRIDGE_Z } from '../platform/vessel.ts';
import { atTable } from './galaxyTable.ts';
import { stationButton } from './deckStation.ts';
import type { MissionRoute } from './missionRoute.ts';
import { fileOf, key, padOf, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';
import { nearestPad, onPad, type PadUse, TransmatPads } from './transmatPads.ts';

const open: PadUse = { act: 'READY', label: 'TRANSMAT PAD', detail: 'HIGH KITE, KESTREL' },
  shut: PadUse = { act: '', label: 'PADS CLOSED', detail: 'NO MISSION' };
const pad = nearestPad({ x: 3, z: BRIDGE_Z - 4 });
const player = { ...runAt('orbit').p, ...pad, y: 1.61 };

interface Fixture {
  use?: PadUse;
  state?: MissionRoute['state'];
  stood?: typeof player;
}

function deck({ use = open, state = 'ready', stood = player }: Fixture = {}) {
  const { shell } = shellAt('orbit', { profile: fileOf({ cleared: true, save: 'orbit', planet: 'Raum' }), p: stood });
  const platform = { view: VIEW, pad: null as Pad | null };
  const asked: string[] = [],
    now = { use };
  const trip: { state: MissionRoute['state']; prepare: () => Promise<void> } = {
    state,
    prepare: () => {
      asked.push('prepare');
      return Promise.resolve();
    },
  };
  const pads = new TransmatPads(
    platform,
    { glyphs: {} },
    () => now.use,
    trip,
    () => asked.push('press'),
  );
  const words: string[] = [];
  const noop = () => undefined;
  const ctx = {
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    fillRect: noop,
    drawImage: noop,
    fillText: (value: string) => words.push(value),
  } as unknown as OffscreenCanvasRenderingContext2D;
  return {
    shell,
    platform,
    pads,
    trip,
    asked,
    now,
    step: (...events: InputEvent[]) => pads.step(shell, REF_SCREEN, events),
    prompt: () => {
      words.length = 0;
      pads.deckPrompt(ctx, REF_SCREEN, shell);
      return words;
    },
  };
}

test('all four pads are used from standing on them, clear of the table and of each other', () => {
  const found = new Set<string>();
  for (const x of [-4.5, -2.8, 2.8, 4.5]) {
    const near = nearestPad({ x, z: BRIDGE_Z - (Math.abs(x) > 4 ? 1.5 : 3.8) });
    found.add(near.x.toFixed(2));
    assert.ok(onPad({ ...player, ...near }));
    assert.ok(!atTable({ ...player, ...near }));
    assert.ok(!onPad({ ...player, x: near.x * 0.7, z: BRIDGE_Z + (near.z - BRIDGE_Z) * 0.7 }));
  }
  assert.equal(found.size, 4);
  const motion = { kind: 'jump', low: false } as unknown as NonNullable<typeof player.motion>;
  assert.ok(!onPad({ ...player, motion }));
});

test('E, the pad and a tap all ready the player on an open pad, and another place does not', () => {
  const box = stationButton(REF_SCREEN, VIEW);
  const x = ((box.x + box.w / 2) * VIEW.width) / REF_SCREEN.width / VIEW.ratio;
  const y = ((box.y + box.h / 2) * VIEW.height) / REF_SCREEN.height / VIEW.ratio;
  const ways: ((deckOf: ReturnType<typeof deck>) => void)[] = [
    ({ step }) => step(key('E')),
    ({ step, platform }) => {
      platform.pad = padOf([0]);
      step();
    },
    ({ step }) => step(pointer('down', 'touch', x, y), pointer('up', 'touch', x, y)),
  ];
  for (const way of ways) {
    const near = deck();
    way(near);
    assert.deepEqual(near.asked, ['press']);
    const off = deck({ stood: { ...player, z: 0 } });
    way(off);
    assert.deepEqual(off.asked, []);
    assert.deepEqual(off.prompt(), []);
  }
});

test('until a mission is locked in the pads are closed, say so, and leave every press to the deck', () => {
  const { step, asked, prompt, pads, now } = deck({ use: shut, state: 'none' });
  const press = key('E');
  assert.deepEqual(step(press), [press]);
  assert.deepEqual(asked, [], 'nothing is loaded for them either');
  assert.ok(prompt().includes('PADS CLOSED'));
  assert.deepEqual([pads.plate.detail, pads.plate.action], ['NO MISSION', '']);
  now.use = open;
  step(key('E'));
  assert.deepEqual(asked, ['prepare']);
});

test('one who is ready stops it with the same press', () => {
  const { step, asked, pads, now } = deck();
  now.use = { act: 'STOP', label: 'READY', detail: 'TRANSMAT IN 3' };
  assert.deepEqual([pads.plate.label, pads.plate.detail, pads.plate.action], ['READY', 'TRANSMAT IN 3', 'STOP']);
  step(key('E'));
  assert.deepEqual(asked, ['press']);
});

test('a mission is loaded once one is locked in, waited for, and asked for again where it failed', () => {
  const { step, asked, prompt, trip, shell, pads } = deck({ state: 'none', stood: { ...player, z: 0 } });
  step();
  assert.deepEqual(asked, ['prepare'], 'from anywhere on the deck');
  shell.run = { ...shell.run!, p: player };
  trip.state = 'loading';
  assert.deepEqual(step(key('E')), []);
  assert.equal(pads.plate.detail, 'PREPARING');
  assert.deepEqual(asked, ['prepare']);
  trip.state = 'failed';
  assert.equal(pads.plate.action, 'RETRY');
  step(key('E'));
  assert.deepEqual(asked, ['prepare', 'prepare']);
  trip.state = 'ready';
  assert.deepEqual([pads.plate.detail, pads.plate.action], ['HIGH KITE, KESTREL', 'READY']);
  assert.ok(prompt().includes('TRANSMAT PAD'));
  trip.state = 'crossing';
  assert.deepEqual(prompt(), []);
});
