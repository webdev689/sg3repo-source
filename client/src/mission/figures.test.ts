// The figures the page, and the code it shares with the server, keep by hand: each is read here from the room's Rust,
// as it stands. What the soldiers, guns and stores are made of is in tables.test.ts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults, options, type Field } from '../../../shared/crew/look.ts';
import { body, constant, given, one, rust } from '../../../shared/rustForTests.ts';
import { PERKS } from '../../../shared/war/perks.ts';
import { ceiling } from '../platform/fieldSoldier.ts';
import { finishes, interiors } from '../platform/interiors.ts';
import { liveries, patterns } from '../platform/liveries.ts';
import { passSpan, siegeSpan } from '../platform/panthers.ts';
import { raises, ramp } from './arms/repairTool.ts';
import { postRadius } from './operations/conquestPlan.ts';
import { FUEL } from './ordnance/stream.ts';
import { delivered, landing, REACH } from './repairs.ts';
import { weight } from './scene/conquestTasks.ts';
import { DRIVE } from './scene/departClock.ts';
import { LOB } from './scene/heavySight.ts';
import { lock } from './vehicles/vehicle.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => new Proxy({}, { get: () => () => undefined, set: () => true });
} as unknown as typeof OffscreenCanvas;
const { ROUND } = await import('./scene/calledVehicles.ts');
const { opening, tall } = await import('./scene/holdWorld.ts');
const { called, near } = await import('./scene/lineHud.ts');
const { core } = await import('./scene/missionParts.ts');
const { loadSeconds } = await import('./mount.ts');
const { LIES } = await import('./scene/strikeScene.ts');

/** The seconds the script gives a step before it enters `next`. */
const until = (next: string) =>
  Number(new RegExp(`if t >= ([\\d.]+) \\{\\s*self\\.enter\\(Step::${next}\\)`).exec(rust('script.rs'))?.[1]);

test("the siege, the strafe, the Repair Tool's landing and the drive out keep the room's time and place", () => {
  assert.deepEqual([siegeSpan, passSpan], [until('Strafe'), until('Repair')]);
  assert.deepEqual([landing.x, landing.z], constant('finale.rs', 'TOOL'));
  assert.equal(delivered, one('finale.rs', 'DELIVERED'));
  assert.equal(DRIVE.road, one('finale.rs', 'ON_THE_ROAD'));
});

test("the Repair Tool reaches as far, comes up and spins up as fast as the room's", () => {
  assert.deepEqual(
    [REACH, raises, ramp],
    [one('repairs.rs', 'REACH'), one('repairs.rs', 'RAISES'), one('repairs.rs', 'BRACE')],
  );
});

test("a grenade and the Flamethrower's fuel are thrown as the room throws them", () => {
  const { hip, aimed, ...lob } = LOB;
  assert.deepEqual(lob, {
    speed: one('ordnance/lobber.rs', 'SPEED'),
    gravity: one('ordnance/lobber.rs', 'FALL'),
    meet: one('ordnance/lobber.rs', 'MEET'),
  });
  for (const [muzzle, name] of [
    [hip, 'HIP'],
    [aimed, 'AIMED'],
  ] as const)
    assert.deepEqual([-muzzle.under, muzzle.ahead], constant('ordnance/lobber.rs', name).slice(1), name);
  assert.deepEqual(FUEL, {
    speed: one('ordnance/flamer.rs', 'SPEED'),
    fall: one('ordnance/fire.rs', 'FALL'),
    over: one('ordnance/flamer.rs', 'SENT_UP'),
    meet: one('ordnance/flamer.rs', 'MEET'),
  });
});

test("the garrison's jobs reach as far as the room's, and its strike is counted down from the room's call", () => {
  const metres = Object.keys(near).map((name) => one('front/action.rs', name.toUpperCase()));
  assert.deepEqual(Object.values(near), metres);
  assert.equal(called, one('front/infantry.rs', 'CALLED'));
});

test("a vehicle's wheels turn, its rounds drop and its cannon loads as the room's do", () => {
  const [, most, eases] = /steer \* \(([\d.]+) \/ \(1\. \+ ([\d.]+) \* pace/.exec(body('vehicle/drive.rs', 'lock'))!;
  for (const speed of [0, 8, 20])
    assert.equal(lock({ steer: 1, speed }), Number(most) / (1 + Number(eases) * speed * speed));
  const field = (text: string, name: string) => Number(new RegExp(`\\b${name}: ([\\d.]+)`).exec(text)![1]);
  const gun = (arms: string) => body('vehicle/arms.rs', 'gun').split(`Self::${arms} => Gun {`)[1]!;
  const drops = [ROUND.machine, ROUND.auto, ROUND.cannon, ROUND.launcher].map(([, , drop]) => drop);
  assert.deepEqual(
    drops,
    ['Machine', 'Autocannon', 'Cannon', 'Launcher'].map((arms) => field(gun(arms), 'drop')),
  );
  const turret = body('vehicle.rs', 'mount').split('Self::Meerkat => Mount {')[1]!;
  assert.equal(loadSeconds('siege'), field(gun('Siege'), 'gap'));
  assert.equal(ROUND.repeater[2], field(gun('Autocannon'), 'drop'));
  assert.equal(ROUND.siege[2], field(gun('Cannon'), 'drop'));
  assert.equal(ROUND.salvo[2], field(gun('Launcher'), 'drop'));
  assert.deepEqual([loadSeconds('cannon'), loadSeconds('cannon')], [field(gun('Cannon'), 'gap'), field(turret, 'gap')]);
});

test("a post, a gate, a machine and a burnt body are the room's", () => {
  assert.deepEqual([postRadius, weight], [one('conquest/post.rs', 'CIRCLE'), one('conquest/post.rs', 'SQUAD')]);
  assert.deepEqual([opening, tall], [one('hold.rs', 'OPENING'), one('hold.rs', 'BARS')]);
  assert.deepEqual([core, core], [one('hold.rs', 'CORE'), one('sortie.rs', 'CORE')]);
  assert.equal(LIES, one('operation.rs', 'ASH'));
  assert.equal(ceiling, one('second_wind.rs', 'CEILING'));
});

test("a commander's look, their vessel's paint and its coat count as many choices as the room takes", () => {
  const parts = [...given('tables.rs', 'LOOK_OPTIONS').matchAll(/"(\w+)", (\d+)/g)].map(
    ([, part, count]) => [part as Field, Number(count)] as const,
  );
  assert.deepEqual(
    Object.fromEntries(parts),
    Object.fromEntries(Object.entries(options).map(([part, choices]) => [part, choices.length])),
  );
  assert.deepEqual(
    parts.map(([part]) => defaults[part]),
    constant('tables.rs', 'LOOK_DEFAULTS'),
  );
  // Each is `colours * finishes - 1`, as the code of the last is one less than how many there are.
  assert.deepEqual([liveries.length, patterns.length, 1], constant('profile.rs', 'MAX_LIVERY'));
  assert.deepEqual([interiors.length, finishes.length, 1], constant('profile.rs', 'MAX_INTERIOR'));
});

test('the room knows every kind of planet whose land sends something, and no other', () => {
  const theirs = [...given('worlds.rs', 'WORLDS').matchAll(/"(\w+)"/g)].map(([, name]) => name);
  assert.deepEqual([...PERKS].sort(), theirs.sort());
});
