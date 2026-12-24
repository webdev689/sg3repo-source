import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AllyState, VehicleState } from '../rules/vehicles.ts';
import { hullGap, landing, mendable, yardGuide } from './repairs.ts';

const panther = (fields: Partial<VehicleState> = {}) =>
  ({ id: 1, frame: 'panther', x: 20, z: -96, yaw: 0, hp: 40, full: 200, wrecked: null, ...fields }) as VehicleState;
const yard = (fields: object = {}) => ({ p: { x: 0, z: -90 }, wave: 1, vehicles: [panther()], ...fields });

test('a hull is measured from its sides, however it is turned', () => {
  assert.equal(hullGap(panther(), { x: 20, z: -96 }), 0);
  assert.ok(Math.abs(hullGap(panther(), { x: 23.3, z: -96 }) - 2) < 1e-9);
  assert.ok(Math.abs(hullGap(panther({ yaw: Math.PI / 2 }), { x: 24.52, z: -96 }) - 2) < 1e-9);
});

test('only a damaged hull within reach, with the tool in hand, can be mended', () => {
  const near = { p: { x: 22, z: -96 }, tool: true as const };
  assert.equal(mendable(yard(near))?.id, 1);
  assert.equal(mendable(yard({ p: near.p })), undefined);
  assert.equal(mendable(yard({ ...near, p: { x: 30, z: -96 } })), undefined);
  assert.equal(mendable(yard({ ...near, vehicles: [panther({ hp: 200 })] })), undefined);
  assert.equal(mendable(yard({ ...near, vehicles: [panther({ wrecked: 3 })] })), undefined);
});

test('the yard leads from the ring to the tool, the Panther and its turret, with the keys in use', () => {
  const order = (fields: object, touch = false, pad = false) => yardGuide(yard(fields), touch, pad);
  assert.equal(order({ wave: 0 }).order, 'Hold the yard');
  const tool = order({ p: { x: 0, z: -100 } });
  assert.deepEqual(
    [tool.order, tool.stop.x, tool.stop.z, tool.prompt],
    ['Take the Repair Tool', 0, landing.z, 'E   Take the Repair Tool'],
  );
  const held = { tool: true, wave: 3, p: { x: 22, z: -96 } };
  const mending = order(held, false, true);
  assert.deepEqual([mending.order, mending.stop.x, mending.reading], ['Repair the Panther', 20, '20%']);
  assert.match(mending.prompt!, /^Hold A/);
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
