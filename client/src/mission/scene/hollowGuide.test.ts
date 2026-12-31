import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HollowState } from '../../rules/mission.ts';
import type { Run } from '../run.ts';
import { hollowCaption, hollowGuide, hollowSound } from './hollowGuide.ts';
import { bladeAvailable } from './gear.ts';
import { navigation } from './compass.ts';
import { rescueStep } from './rescueGuide.ts';

const state: HollowState = {
  beat: 0,
  since: 0,
  taken: false,
  pickup: false,
  canCut: false,
  threats: 0,
  cuts: 0,
  target: { x: -0.55, z: 426.5 },
  seals: [{ x: 0, y: 0, z: 417, w: 3.2, broken: -1 }],
};

function room(change: Partial<HollowState> = {}) {
  return {
    step: 'search',
    gun: null,
    action: 'idle',
    walls: [],
    cover: [],
    host: [],
    sites: [],
    p: { x: 0, z: 429, yaw: 0 },
    hollow: { ...state, ...change },
  } as unknown as Run;
}

test('the room offers the blade before any gun, then gives control back to the intake', () => {
  const run = room({ pickup: true });
  const rescue = { phase: 'loss', age: 0.8 } as const;
  assert.equal(rescueStep({ ...room(), rescue }), 'loss');
  assert.equal(rescueStep({ ...run, rescue }), undefined);
  assert.equal(bladeAvailable(run), false);
  assert.equal(hollowGuide(run, false, false)?.field, 'E   Take Honorblade');
  assert.equal(hollowGuide(run, false, true)?.field, 'A   Take Honorblade');
  assert.equal(hollowGuide(run, true, false)?.field, 'Use   Take Honorblade');
  assert.equal(navigation(run).waypoints.length, 1);
  assert.ok(navigation(run).waypoints[0]!.bearing < 0);
  assert.equal(bladeAvailable(room({ taken: true, beat: 8 })), false);
  assert.equal(hollowGuide(room({ taken: true, beat: 8 }), false, false), undefined);
  assert.equal(hollowGuide({ p: run.p }, false, false), undefined);
});

test('facing and range come from the room, including after manually sheathing', () => {
  const taken = room({ taken: true, beat: 1, target: { x: 0, z: 417 } });
  for (const since of [0, 2, 3.99, 4, 9]) {
    const far = { ...taken, hollow: { ...taken.hollow!, since } };
    assert.equal(hollowGuide(far, false, false)?.field, '');
    assert.equal(hollowGuide(far, false, false)?.order, 'Cut through the growth');
  }
  const at = { ...taken, p: { ...taken.p, z: 418 } };
  assert.ok(bladeAvailable(at));
  assert.ok(bladeAvailable({ ...at, rescue: { phase: 'loss', age: 0.8 } }));
  assert.match(hollowGuide(at, false, false)!.field, /face/);
  const cut = { ...at, hollow: { ...at.hollow!, canCut: true } };
  assert.match(hollowGuide(cut, true, false)!.field, /Quick cut/);
  const drawn = {
    ...cut,
    blade: { drawn: true, action: 'idle', p: 0, linkIn: false, linkOut: false, connected: false, ready: true } as const,
  };
  assert.match(hollowGuide(drawn, false, false)!.field, /Click/);
  assert.match(hollowGuide(drawn, true, false)!.field, /Strike/);
  assert.match(hollowGuide(drawn, false, true)!.field, /^B /);
});

test('the wrist and the field teach the selected quick cut for membranes and patients', () => {
  const cut = room({ taken: true, beat: 1, canCut: true });
  const fight = {
    ...room({ taken: true, beat: 4, threats: 1 }),
    host: [{ t: 1, hp: 8 }] as unknown as Run['host'],
  };
  assert.equal(hollowGuide(cut, false, false)?.field, 'V   Cut through the growth');
  for (const [keyPreset, key] of [
    ['standard', 'V'],
    ['close', 'F'],
    ['classic', 'B'],
  ] as const) {
    const prefs = { keyPreset };
    for (const scene of [cut, fight]) {
      const prompt = hollowGuide(scene, false, false, prefs)!;
      assert.ok(prompt.field.startsWith(key + '   '));
      assert.ok(prompt.action.startsWith('Press ' + key + ' '));
      assert.ok(hollowGuide(scene, false, true, prefs)!.action.startsWith('Press B '));
      assert.ok(hollowGuide(scene, true, false, prefs)!.action.startsWith('Tap Quick cut '));
    }
  }
});

test('live threats replace the destination, and visor signals precede sound captions', () => {
  const run = room({ taken: true, beat: 4, threats: 2 });
  const active = { ...run, host: [{ x: 1, z: 428, t: 1, hp: 8 }] as unknown as Run['host'] };
  assert.equal(navigation(active).waypoints[0]!.threat, 'contact');
  assert.equal(hollowGuide(active, true, false)?.order, 'Clear the ward');
  const knock = { ...state, beat: 2, since: 0.6 };
  assert.equal(hollowCaption(knock)?.[1], 'Knocking in the walls');
  assert.deepEqual(hollowCaption({ ...knock, signal: 'Signal lost. No carrier.' }), ['Signal lost', 'No carrier.']);
  assert.equal(hollowCaption({ ...knock, since: 3 }), undefined);
});

test('a pending arrival never gives away its bearing, including the pause between attackers', () => {
  const run = {
    ...room({ taken: true, beat: 6, threats: 1, target: { x: 4, z: 333 } }),
    host: [
      { x: 1.9, z: 337.4, t: 1, hp: 0 },
      { x: 4, z: 333, t: -0.1, hp: 12 },
    ] as unknown as Run['host'],
  };
  assert.ok(hollowGuide(run, false, true)?.waiting);
  assert.equal(navigation(run).waypoints.length, 0);
  const waking = { ...run, host: run.host.map((foe) => ({ ...foe, t: 0 })) };
  assert.equal(hollowGuide(waking, false, true)?.waiting, false);
  assert.equal(navigation(waking).waypoints[0]!.threat, 'contact');
});

test('a suit signal cannot hide the sounds of the breach or duplicate an unoccupied channel', () => {
  const crack = {
    ...state,
    beat: 6,
    since: 0.2,
    signal: 'Incoming image from Hale’s suit. You, facing the glass.',
  };
  assert.equal(hollowCaption(crack)?.[1], 'You, facing the glass.');
  assert.equal(hollowSound(crack), 'Glass breaking overhead');
  assert.equal(hollowSound({ ...crack, since: 3 }), undefined);
  assert.equal(hollowSound({ ...crack, beat: 7, since: 1 }), 'Glass falling to the deck');
  assert.equal(hollowSound({ ...state, beat: 2, since: 0.6 }), undefined);
  assert.equal(hollowSound({ ...crack, beat: 2, since: 0.6 }), 'Knocking in the walls');
});
