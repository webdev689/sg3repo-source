import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { beginFieldMotion, fieldMotion } from '../hudMotion.ts';
import { landing } from '../repairs.ts';
import { rifleZ } from './guidance.ts';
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
const { drawFieldArms } = await import('./fieldArms.ts');
const { weaponState } = await import('./weapon.ts');
const { touchHud, touchButtons } = await import('./touch.ts');

const support = {
  ...{ selected: 0, available: [true, true, true, true], cooldown: [0, 0, 0, 0], strikes: 1, flight: null },
  ...{ target: null, crate: null, impact: null },
};
/** The Panther in the yard, whole but for its hull, and where a soldier stands. */
const parked = { id: 1, frame: 'panther', x: 40, y: 0, z: -90, yaw: 0, hp: 20, full: 100 };
const at = (x: number, z: number) => ({
  ...{ x, y: 0, z, yaw: 0, pitch: 0, hp: 80, lag: 80, stam: 70 },
  motion: { kind: 'ground', height: 0 },
});
const site = { x: 0, z: 0, radius: 3, linked: false, progress: 0 };
/** An open mission with nothing of its own in reach, beside a job of its garrison's. */
const garrison = (does: 'rescue' | 'intel' | 'escort') => ({
  sortie: {
    ...{ t: 10, level: 0, jobs: [], camps: [], caches: [], finds: [], hunted: false, use: null, outcome: null },
    exit: { x: 80, z: 80, radius: 8, phase: 'locked', clock: 0, span: 20 },
  },
  front: {
    ...{ t: 10, ours: 'Crimson', phase: 'contact', sites: [], friends: [], crews: [], strike: null, radio: null },
    use: { does, held: 0, seconds: 2 },
  },
});

/** Whether the prompt says to press Use, and the color of the USE button, or null where it does not show. */
function read(step: string, fields: object) {
  let says = false,
    disc: unknown = null;
  const state: Record<string, unknown> = { globalAlpha: 1, font: '' };
  const ctx = new Proxy(state, {
    get(_, name) {
      if (name in state) return state[String(name)];
      if (name === 'measureText') return (word: string) => ({ width: 6 * word.length });
      if (String(name).startsWith('create')) return () => ({ addColorStop() {} });
      if (name === 'fill') return () => (state['disc'] = state['fillStyle']);
      if (name === 'fillText')
        return (word: string) => {
          // The prompt's raised key and the button have the same word, so each half of the frame is read alone.
          if (word === 'USE' && !buttons) says = true;
          if (word === 'USE' && buttons) disc = state['disc'];
        };
      return () => undefined;
    },
  });
  const run = {
    ...{ t: 65, step, age: 65, wave: 0, dead: 0, hurt: 0, act: 1, action: 'idle', aim: 0, walk: 0, recoil: 0 },
    p: at(0, 0),
    ...{ host: [], brood: [], fx: [], marks: [], craters: [], ramps: [], walls: [], cover: [], sites: [], hits: [] },
    ...{ gun: 'Crimson', ammo: { Crimson: 9 }, frags: 0, frag: null, thrown: null, trace: null, ordnance: 'locked' },
    ...{ support, scoutAge: 9, furthestZ: 0, ...fields },
  };
  setFrame({
    ...{ run, ctx, prefs: { steady: true }, profile: { look: {}, starter: 'Crimson' }, screen: REF_SCREEN },
    ...{ touchMode: true, touches: new Map(), playable: () => true },
    field: { height: () => 0, solids: [], stands: () => true },
    g: { cam: { x: 0, y: 2, z: 0, yaw: 0, pitch: 0 }, project: () => ({ x: 384, y: 216, depth: -1, k: 8 }) },
  } as unknown as Frame);
  let buttons = false;
  hud();
  buttons = true;
  touchHud();
  return { says, disc };
}

const lit = '#124347de',
  unlit = 'rgba(7,17,26,.6)';

for (const [where, step, fields] of [
  ['by a squadmate’s Boost pack', 'operation', { landed: [{ slot: 4, x: 0, z: 0, born: 1, near: true }] }],
  ['beside a supply crate', 'operation', { support: { ...support, crate: { x: 0, z: 0, near: true } } }],
  ['at a recorder that has been copied', 'survivors', { sites: [{ ...site, linked: true, progress: 1 }] }],
  ['behind a vehicle with supplies', 'operation', { tail: { left: 3 } }],
  ['beside a weapon that came down', 'operation', { landed: [{ slot: 7, x: 0, z: 0, near: true }] }],
  ['at the first weapon', 'search', { p: at(0, rifleZ) }],
  ['at the weapon that was thrown down', 'heavy', { thrown: { x: 0, z: 0 } }],
  ['at a breaker', 'breach', { sites: [site] }],
  ['at a ground relay', 'pad', { sites: [site] }],
  ['in the ring', 'pad', { sites: [{ ...site, linked: true }], p: at(0, -101) }],
  ['at the Repair Tool', 'repair', { wave: 1, vehicles: [parked], p: at(landing.x, landing.z) }],
  ['beside a wounded soldier of the garrison', 'operation', garrison('rescue')],
  ["beside a fallen patrol's intel", 'operation', garrison('intel')],
  ['beside a soldier who waits for an escort', 'operation', garrison('escort')],
] as const)
  test(`${where} the prompt says Use and the USE button is lit`, () => {
    assert.deepEqual(read(step, fields), { says: true, disc: lit });
  });

test('on the way to a place that waits for it, the USE button shows unlit', () => {
  for (const [step, fields] of [
    ['search', {}],
    ['heavy', { thrown: { x: 0, z: 30 } }],
    ['breach', { sites: [{ ...site, z: 30 }] }],
    ['pad', { sites: [{ ...site, linked: true }] }],
    ['repair', { wave: 1, vehicles: [parked] }],
  ] as const)
    assert.deepEqual(read(step, fields), { says: false, disc: unlit }, step);
  assert.equal(read('operation', {}).disc, null);
  const { sortie, front } = garrison('rescue');
  assert.equal(read('operation', { sortie, front: { ...front, use: null } }).disc, null);
});

test('the boost gauge can take the expired buff row without a stale timer on top', () => {
  const run = {
    t: 1,
    step: 'pad',
    gun: 'Crimson',
    p: at(0, 0),
    ammo: { Crimson: 9 },
    fx: [],
    action: 'idle',
  };
  const frame = {
    run,
    profile: { look: {}, starter: 'Crimson', boostPack: true },
    screen: REF_SCREEN,
    prefs: { steady: false },
    touchMode: true,
    ctx: { globalAlpha: 1, save() {}, restore() {}, translate() {} },
  } as unknown as Frame;
  setFrame(frame);
  // The arm sheet is stubbed above. Stand in for its previous effect row here.
  let paints = 0;
  beginFieldMotion(frame);
  fieldMotion.draw(frame.ctx, 'buffs', () => {
    paints++;
  });
  fieldMotion.end();
  run.t += 0.02;
  beginFieldMotion(frame);
  drawFieldArms(weaponState());
  fieldMotion.end();
  assert.equal(paints, 1);
});

test('a grip keeps one Jump disc available through a rescue or carry and releases it for the right soldier', () => {
  const grip = { victim: 2, held: true };
  const body = at(0, 0);
  const run = {
    step: 'operation',
    p: { ...body, motion: { ...body.motion, ledge: 1 } },
    host: [{ hp: 3, t: 1, assault: grip }],
    squad: { me: 2, mates: [{ fall: { by: 2 } }] },
    ammo: {},
    support,
    sites: [],
    gun: 'Crimson',
  };
  const jumps = (fields: object) => {
    setFrame({ run: { ...run, ...fields }, profile: {}, screen: REF_SCREEN } as unknown as Frame);
    return touchButtons().filter((button) => button[4] === ' ');
  };
  const jump = [['JUMP', 609, 302, 25, ' ']];
  assert.deepEqual(jumps({}), jump);
  assert.deepEqual(jumps({ step: 'search', rescue: { phase: 'lift' } }), jump);
  assert.deepEqual(jumps({ squad: { me: 2, mates: [] } }), jump);
  assert.deepEqual(jumps({ paused: true }), []);
  grip.victim = 1;
  assert.deepEqual(jumps({}), []);
  grip.victim = 2;
  grip.held = false;
  assert.deepEqual(jumps({}), []);
  assert.deepEqual(jumps({ squad: { me: 2, mates: [] } }), [['CLIMB', 609, 302, 25, ' ']]);
});

test('a damaged cockpit offers no touch repair, while a tipped vehicle still offers recovery', () => {
  for (const tipped of [false, true]) {
    const ride = { id: 1, chair: 'wheel', stuck: 0 };
    const vehicles = [{ ...parked, roam: { tipped, sides: [0.8, 0, 0, 0] } }];
    setFrame({
      run: { step: 'operation', ride, vehicles, p: at(0, 0), host: [], tool: true },
      touchMode: true,
      playable: () => true,
      screen: REF_SCREEN,
      profile: {},
    } as unknown as Frame);
    const buttons = touchButtons().map(([label]) => label);
    assert.ok(buttons.includes('OUT'));
    assert.equal(buttons.includes('STUCK'), tipped);
    assert.ok(!buttons.includes('FIX') && !buttons.includes('REPAIR'));
  }
});

test('a second personal weapon offers SWAP without a support drop', () => {
  const swap = () => touchButtons().find(([label]) => label === 'SWAP')?.[4];
  read('operation', {});
  assert.equal(swap(), undefined);
  const pair = { armory: { foundry: 'Crimson' }, otherArmory: { foundry: 'Dorset' } };
  read('operation', pair);
  assert.equal(swap(), 'x');
  read('operation', { ...pair, blade: { drawn: true, action: 'idle' } });
  assert.equal(swap(), undefined);
});
