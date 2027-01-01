// A Union's service dress on a mission: the crest worn standing is worn carried, lying wounded and in a vehicle's seat.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { style } from '../../../../shared/crew/look.ts';
import type { Starfarer } from '../../../../shared/crew/starfarer.ts';
import { memberIdentity } from '../../platform/uniformIdentity.ts';
import { unionCoat } from '../../platform/unionCoat.ts';
import type { G } from '../render/g.ts';
import { garmentOf } from './attire.ts';
import { Paper, standIn } from './figuresForTests.ts';
import type { Rig } from './native.ts';
import { fieldWear } from './rescueFit.ts';

/** The crest each figure was cut with, as its tailor is asked for it. */
const cut: unknown[] = [];
Object.assign(globalThis, { cut, OffscreenCanvas: Paper });
const tailors: Record<string, string> = {
  uniform: 'export const character=(_rig,_kit,mark)=>(cut.push(mark),()=>new Uint32Array(96*80))',
  rescueFit: `export const fieldWear=(_rig,_kit,mark)=>(cut.push(mark),{}),
    dressRescue=()=>{},rescueFit=()=>new Uint32Array(0)`,
  benchPose: 'export const benchPose=()=>({sh:[0,0],neck:[0,0],hp:[0,0],limbs:[]})',
};
registerHooks({
  resolve: (specifier, context, next) => {
    const source = tailors[/^\.\.?\/(?:crew\/)?(\w+)\.ts$/.exec(specifier)?.[1] ?? ''];
    if (source) return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true };
    return standIn(specifier, context.parentURL) ?? next(specifier, context);
  },
});
const { drawPair, loadRescueCarry, pronePose } = await import('./rescueCarry.ts');
const { seatedSoldier } = await import('../vehicles/seatedSoldier.ts');
await loadRescueCarry();

const sigil = { base: 1, mark: 5, tint: 2 } as const;
const told = (seed: number, more: Partial<Starfarer> = {}) =>
  ({ name: 'Ash', call: 'Ash', faction: 'Jovian', seed, ...more }) as Starfarer;
const coat = memberIdentity(told(1, { uniform: { outfit: true, headgear: 0, sigil } })).look;
const plain = memberIdentity(told(2)).look;
const g = { cam: { yaw: 0 }, dirty() {}, contact() {}, cast() {}, sprite() {}, tile() {} } as unknown as G;
const asked = (draw: () => void) => {
  cut.length = 0;
  draw();
  return [...cut];
};

test('the crest stays on a soldier who is carried, who lies wounded and who sits in a vehicle', () => {
  const pose = { x: 0, z: 0, cell: 128, grounded: 0 };
  assert.deepEqual(
    asked(() => drawPair(g, 1, pose, plain, 0, 0, coat)),
    [undefined, sigil],
    'in the arms of one without',
  );
  const lying = pronePose({ x: 0, z: 0 }, 0);
  assert.deepEqual(
    asked(() => drawPair(g, 2, lying, coat, 0, 0, coat)),
    [sigil],
  );
  assert.deepEqual(
    asked(() => seatedSoldier(g, 18, 1, coat, 0, 0)),
    [sigil],
  );
  const other = { ...sigil, mark: 2 };
  const next = memberIdentity(told(1, { uniform: { outfit: true, headgear: 0, sigil: other } })).look;
  assert.deepEqual(
    asked(() => seatedSoldier(g, 18, 1, next, 0, 0)),
    [other],
    'the next in the same seat wears their own',
  );
});

test('a carried soldier wears the coat cut for the crest, and one without it their own', () => {
  const rig = { skin: [[[1, 2, 3]]], ramps: { rubber: ['#08090A'] } } as unknown as Rig;
  const kit = { ...style(coat), tone: 0 } as unknown as Parameters<typeof fieldWear>[1];
  assert.deepEqual(fieldWear(rig, kit).garment, garmentOf(7));
  assert.equal(
    fieldWear(rig, kit, sigil).garment.jacket(0, 51, true, 0, 0),
    unionCoat(sigil).jacket(0, 51, true, 0, 0),
  );
});
