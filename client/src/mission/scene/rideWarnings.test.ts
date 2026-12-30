import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { PIECE } from '../ordnance/clock.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// The real HUD without the art of the arms and the actors.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === '../arms/sheets.ts'
      ? { url: 'data:text/javascript,export const ARMORY={glyphs:{}},iconAtlas={}', shortCircuit: true }
      : specifier === './elsewhere.ts'
        ? {
            url: 'data:text/javascript,export const Arms={draw(){},guns:{}},Hostiles={},Raum={},Keel={},Crew={portrait(){}},Wreck={}',
            shortCircuit: true,
          }
        : next(specifier, context),
});
const { hud } = await import('./hud.ts');

const car = {
  ...{ id: 7, frame: 'panther', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, slip: 0, left: 0, right: 0 },
  ...{ full: 100, hp: 100, braking: 0, gear: 1, rpm: 0.3, wear: [0, 0, 0, 0] },
  turret: { yaw: 0, pitch: 0, heat: 0, wait: 0, locked: false },
};
const roam = {
  ...{ arms: 'roof', sides: [0, 0, 0, 0], springs: [0, 0, 0, 0], contact: 4, dirt: 0, shows: 0, side: 0 },
  ...{ service: 0, tipped: false, tumbles: 0 },
};
const army = { strength: 100, full: 110, sweep: 0 };
const conquest = {
  ...{ t: 60, level: 1, ours: 'Crimson', theirs: 'Dorset', attacks: true, armies: [army, army], friends: [] },
  ...{ medics: [], finds: [], posts: [], won: null, hunted: false, use: null, outcome: null },
  exit: { x: 0, z: 90, radius: 4, phase: 'locked', clock: 0, span: 0 },
  armour: { pool: null, crews: [], falls: [], shells: [] },
};
/** Another commander's guns, on their way down to where the player is. */
const works = [{ slot: PIECE.artillery, x: 0, z: -1, yaw: 0, age: 1.6, anothers: true }];
const mate = (state: 'down' | null) => ({
  ...{ slot: 1, order: 'follow', action: 'idle', act: 1, gun: 'Crimson', armory: { weapon: 'Claret' } },
  p: { x: 20, y: 0, z: -9, yaw: 0, hp: 40, most: 100, motion: { kind: 'ground', height: 0 } },
  fall: state && { state, by: null, age: 1 },
});
const hold = {
  ...{ phase: 'held', t: 65, span: 60, clock: 30, use: null, outcome: null, gates: [], finds: [] },
  core: { x: 40, z: -30, hp: 900, full: 1000, struck: null },
  exit: { x: 90, z: 0, radius: 4, phase: 'locked', clock: 0, span: 8 },
  wave: { n: 2, of: 5, left: 12 },
};

/** The words on the HUD of whoever sits in a vehicle, and how many crosses its compass has. */
function read(ride: object, mission: object, now: { works?: typeof works; down?: boolean }) {
  const words: string[] = [];
  let crosses = 0;
  const state: Record<string, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy(state, {
    get: (_, name) => {
      if (name in state) return state[String(name)];
      if (name === 'fillText') return (word: string) => words.push(word);
      if (name === 'measureText') return (word: string) => ({ width: 6 * word.length });
      if (String(name).startsWith('create')) return () => ({ addColorStop() {} });
      // The red of the cross on a fallen soldier's pin (`compassPin.ts`).
      if (name === 'fillRect') return () => (crosses += Number(state['fillStyle'] === '#b3372c'));
      return () => undefined;
    },
  });
  const run = {
    ...{ t: 65, step: 'operation', age: 65, dead: 0, hurt: 0, act: 1, action: 'idle', aim: 0, walk: 0, gun: 'Crimson' },
    p: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, hp: 80, lag: 80, stam: 70, motion: { kind: 'ground', height: 0 } },
    ...{ host: [], fx: [], marks: [], craters: [], ramps: [], walls: [], sites: [], ammo: {}, incoming: [], hits: [] },
    ...{ ride, vehicles: [{ ...car, ...('chair' in ride && { roam }) }], works: now.works ?? [], ...mission },
    squad: {
      me: 0,
      fall: null,
      order: 'follow',
      pointed: null,
      charges: 3,
      aid: null,
      mates: [mate(now.down ? 'down' : null)],
    },
  };
  setFrame({
    ...{ run, ctx, prefs: { steady: true }, profile: { look: {} }, screen: REF_SCREEN },
    field: { height: () => 0, solids: [], stands: () => true },
    g: {
      cam: { x: 0, y: 2, z: 0, yaw: 0, pitch: 0 },
      project: (x: number, y: number) => ({ x: 384 + 8 * x, y: 216 - 8 * y, depth: 10, k: 8 }),
    },
  } as unknown as Frame);
  hud();
  return { words, crosses };
}

for (const [who, ride, mission] of [
  ['a called vehicle', { id: 7, chair: 'left', stuck: 0 }, { hold }],
  ['a gun in a fight for posts', { id: 7, boom: 0, marked: null, target: [0, 1, -60] }, { conquest }],
] as const) {
  test(`in ${who} a strike on the way says to get clear, as it does on foot`, () => {
    assert.ok(read(ride, mission, { works }).words.includes('GET CLEAR'));
    assert.ok(!read(ride, mission, {}).words.includes('GET CLEAR'));
  });
  test(`in ${who} the return timer clears on re-entry and leaves the strike warning visible`, () => {
    const state = { ...mission, returnToArea: { left: 2.14, span: 10, bearing: 1.5 } };
    const { words } = read(ride, state, { works });
    assert.equal(words.filter((word) => word === 'Return to mission area').length, 1);
    assert.ok(words.includes('2.2 s') && words.includes('GET CLEAR'));
    assert.ok(!read(ride, mission, {}).words.includes('Return to mission area'));
  });
  test(`in ${who} the compass shows a squadmate who is down`, () => {
    assert.equal(read(ride, mission, {}).crosses, 0);
    assert.equal(read(ride, mission, { down: true }).crosses, 2);
  });
}

test('a damaged vehicle directs the driver to the drill on foot and has no seated repair prompt', () => {
  const ride = { id: 7, chair: 'wheel', stuck: 0 };
  const vehicles = [{ ...car, roam: { ...roam, sides: [0.6, 0, 0, 0] } }];
  for (const tool of [false, true]) {
    const shown = read(ride, { hold, vehicles, tool }, {}).words.join(' ');
    assert.match(shown, tool ? /Use Repair Tool on foot/i : /Repair Tool required/i);
    assert.doesNotMatch(shown, /Hold X|Repairing/i);
  }
});
