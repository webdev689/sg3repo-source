import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AllyState, RoamState, RideState, VehicleState } from '../rules/vehicles.ts';
import { repairIdle } from './arms/repairToolForTests.ts';
import { hullGap, landing, mendable, toolUp } from './repairs.ts';
import { toolPrompt, yardGuide } from './repairPrompts.ts';

const panther = (fields: Partial<VehicleState> = {}) =>
  ({ id: 1, frame: 'panther', x: 20, z: -96, yaw: 0, hp: 40, full: 200, wrecked: null, ...fields }) as VehicleState;
const yard = (fields: object = {}) => ({ p: { x: 0, z: -90 }, wave: 1, vehicles: [panther()], ...fields });
const slot = (held: boolean) => ({
  tool: true as const,
  utility: { held, stock: 1, item: { kind: 'repairTool' as const, ...repairIdle(1) } },
});

test('a hull is measured from its sides, however it is turned', () => {
  assert.equal(hullGap(panther(), { x: 20, z: -96 }), 0);
  assert.ok(Math.abs(hullGap(panther(), { x: 23.3, z: -96 }) - 2) < 1e-9);
  assert.ok(Math.abs(hullGap(panther({ yaw: Math.PI / 2 }), { x: 24.52, z: -96 }) - 2) < 1e-9);
});

test('the Repair Tool reaches the Mastiff by the depth of its own hull', () => {
  const vehicles = [panther({ frame: 'mastiff' })];
  const at = (ahead: number) => toolPrompt({ ...slot(true), vehicles, p: { x: 20, z: -96 - ahead } }, false, false);
  assert.equal(at(3.24)?.prompt, 'Hold Click   Repair the Mastiff');
  assert.equal(at(3.26)?.prompt, 'Stand beside a damaged vehicle');
});

test('only a damaged hull of their own side, within reach of whoever carries the tool, can be mended', () => {
  const near = { p: { x: 22, z: -96 }, tool: true as const };
  assert.equal(mendable(yard(near))?.id, 1);
  assert.equal(mendable(yard({ p: near.p })), undefined);
  assert.equal(mendable(yard({ ...near, p: { x: 30, z: -96 } })), undefined);
  assert.equal(mendable(yard({ ...near, vehicles: [panther({ hp: 200 })] })), undefined);
  assert.equal(mendable(yard({ ...near, vehicles: [panther({ wrecked: 3 })] })), undefined);
  assert.equal(mendable(yard({ ...near, vehicles: [panther({ hostile: true })] })), undefined);
});

test('the tool names its key by a damaged hull, and the trigger once it is in the hand', () => {
  const beside = { p: { x: 22, z: -96 } };
  const says = (fields: object, touch = false, pad = false) => toolPrompt(yard(fields), touch, pad)?.prompt;
  assert.equal(says(beside), undefined, 'nobody without one');
  assert.equal(says({ ...beside, ...slot(false) }), 'F   Repair Tool');
  assert.equal(says({ ...beside, tool: true }), undefined, 'the slot hands over a Medpatch first');
  assert.equal(says({ ...beside, ...slot(true) }), 'Hold Click   Repair the Panther');
  assert.equal(says({ ...beside, ...slot(true) }, false, true), 'Hold RT   Repair the Panther');
  assert.equal(says({ ...beside, ...slot(true) }, true), 'Hold REPAIR   Repair the Panther');
  assert.equal(says(slot(false)), undefined);
  assert.equal(says(slot(true)), 'Stand beside a damaged vehicle');
  assert.ok(toolUp(slot(true)) && !toolUp(slot(false)));
});

test('the yard guide and field prompt share the current utility key', () => {
  const beside = yard({ ...slot(false), p: { x: 22, z: -96 } });
  const close = { keyPreset: 'close' } as const;
  assert.equal(toolPrompt(beside, false, false, close)?.prompt, '4   Repair Tool');
  const guide = yardGuide(beside, false, false, close);
  assert.equal(guide.prompt, '4   Repair Tool');
  const held = yardGuide({ ...beside, ...slot(true) }, false, false, close);
  assert.equal(held.action, 'Hold Click beside the hull.');
  assert.equal(held.prompt, 'Hold Click   Repair the Panther');
  const patch = yard({
    ...beside,
    soldier: { low: true, bionicArm: false },
    utility: { held: false, stock: 1, item: { kind: 'medkit' } },
  });
  const heal = yardGuide(patch, false, false, close);
  assert.equal(heal.prompt, '4   Use Medpatch');
  assert.equal(heal.action, 'Use a Medpatch with 4 first.');
  assert.equal(guide.action, 'Take out the Repair Tool with 4.');
  assert.equal(yardGuide(beside, false, true, close).prompt, 'D-pad ←   Repair Tool');
  assert.equal(yardGuide(beside, true, false, close).prompt, 'Utility   Repair Tool');
});

test('the yard leads from the ring to the tool, the Panther and its turret, with the keys in use', () => {
  const order = (fields: object, touch = false, pad = false) => yardGuide(yard(fields), touch, pad);
  assert.equal(order({ wave: 0 }).order, 'Hold the yard');
  const tool = order({ p: { x: 0, z: -100 } });
  assert.deepEqual(
    [tool.order, tool.stop.x, tool.stop.z, tool.prompt],
    ['Take the Repair Tool', 0, landing.z, 'E   Take the Repair Tool'],
  );
  const held = { ...slot(true), wave: 3, p: { x: 22, z: -96 } };
  const mending = order(held, false, true);
  assert.deepEqual([mending.order, mending.stop.x, mending.reading], ['Repair the Panther', 20, '20%']);
  assert.match(mending.prompt!, /^Hold RT/);
  assert.match(order({ ...held, ...slot(false) }).action, /with F\.$/);
  assert.equal(order({ ...held, p: { x: 0, z: -90 } }).prompt, undefined);
  const crew = (aboard: boolean) => ({
    ...held,
    wave: 6,
    vehicles: [panther({ hp: 200, running: true })],
    allies: [{ aboard: true }, { aboard }] as AllyState[],
  });
  assert.equal(order({ ...crew(false), wave: 5 }).order, 'Clear the north fence');
  assert.equal(order(crew(false)).prompt, 'Wait for the crew');
  assert.equal(order({ ...crew(true), action: 'throw' }).prompt, 'Wait for your orbital');
  assert.equal(order({ ...crew(true), support: { flight: { slot: 1 } } }).prompt, 'Wait for your orbital');
  assert.equal(order(crew(true), true).prompt, 'Use   Take the gun');
});

test('the room chooses a reachable hull and panel damage counts even when HP is full', () => {
  const p = { x: 22, z: -96 };
  const bent = panther({ id: 2, hp: 200, roam: { sides: [0.8, 0, 0, 0] } as unknown as RoamState });
  const seen = (near: number | null) => {
    const { tool, utility } = slot(true);
    return { p, vehicles: [panther(), bent], tool, utility: { ...utility, item: { ...utility.item, near } } };
  };
  assert.equal(mendable(seen(null)), undefined, 'a blocked hull is not offered');
  assert.equal(mendable(seen(2))?.id, 2);
  assert.equal(toolPrompt(seen(2), false, false)?.reading, '80%');
  assert.equal(mendable({ ...seen(2), ride: { id: 2, chair: 'wheel' } as RideState }), undefined);
  assert.equal(mendable({ ...slot(true), p, vehicles: [panther({ hp: 0 })] }), undefined);
  assert.equal(mendable({ ...slot(true), p, vehicles: [panther({ x: 19 }), bent] })?.id, 2);
});

test('the yard only offers the drill once the utility key will actually draw it', () => {
  const utility = { held: false, stock: 1, item: { kind: 'medkit', grade: 1, phase: 'idle', ms: 0 } };
  const recruit = { ...slot(false), p: { x: 22, z: -96 }, utility, soldier: { low: true, bionicArm: false } };
  const hurt = yardGuide(yard(recruit), false, true);
  assert.equal(hurt.prompt, 'D-pad ←   Use Medpatch');
  assert.match(hurt.action, /Medpatch/);
  const far = yardGuide(yard({ tool: true, utility }), false, false);
  assert.equal(far.prompt, undefined);
  assert.equal(far.action, 'Stand beside the Panther.');
  const healed = yardGuide(yard({ ...recruit, ...slot(false) }), false, true);
  assert.equal(healed.prompt, 'D-pad ←   Repair Tool');
});

test('swapping interact and utility keeps pickup and repair prompts distinct', () => {
  const prefs = { customKeys: { standard: { interact: 'F', utility: 'E' } } };
  const beside = yard({ ...slot(false), p: { x: 22, z: -96 } });
  const pickup = yardGuide(yard({ p: { x: 0, z: -100 } }), false, false, prefs);
  assert.equal(pickup.prompt, 'F   Take the Repair Tool');
  assert.equal(yardGuide(beside, false, false, prefs).action, 'Take out the Repair Tool with E.');
  assert.equal(yardGuide(beside, false, false, prefs).prompt, 'E   Repair Tool');
  assert.equal(toolPrompt(beside, false, false, prefs)?.prompt, 'E   Repair Tool');
  assert.equal(toolPrompt(beside, false, true, prefs)?.prompt, 'D-pad ←   Repair Tool');
});
