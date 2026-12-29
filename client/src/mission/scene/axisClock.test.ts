import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { reels } from '../../platform/introStage.ts';
import type { PursuitState, VehicleState } from '../../rules/vehicles.ts';
import { CHANGE, MARK, SHORT, SPARED, skyAt, STRIKE, WAKES, walkOf, ways, type Who } from './axisClock.ts';
import { shotAt } from './axisShots.ts';
import { axisSound } from './axisSound.ts';
import { groundOf, parked, passed, stanceOf, waveAt } from './axisStage.ts';
import { type Frame, setFrame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// How the change climbs is a matter of the clock alone. Whose pictures are drawn is only declared here.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts' || specifier === './yard.ts'
      ? {
          url: 'data:text/javascript,export const Hostiles={foot:{}},Crew={},Keel={},recruit=()=>{}',
          shortCircuit: true,
        }
      : next(specifier, context),
});

const chase = {
  ride: 1,
  road: { bends: [[34, 210, 0.4]], hills: [[7, 160, 1.1]], base: 80, half: 5.2 },
} as unknown as PursuitState;
const turret = { yaw: 0, pitch: 0, heat: 0, locked: false, wait: 0, fired: null };
const ride = { id: 1, frame: 'panther', x: 4, y: 90, z: -2660, speed: 9.2, turret } as unknown as VehicleState;
const ground = groundOf(chase, ride);
const everyone = Object.keys(ways) as Who[];
const lost = Object.keys(CHANGE) as (keyof typeof CHANGE)[];
const frames = [...Array(reels['axis']! * 30).keys()].map((frame) => frame / 30);

test('the film runs its marks in order, to the end of its reel', () => {
  const marks = Object.values(MARK);
  assert.deepEqual(
    marks,
    [...marks].sort((a, b) => a - b),
  );
  assert.equal(MARK.ends, reels['axis']);
});

test('the Panther stops short of the ring, clear of the way to it', () => {
  const at = parked(chase, ride, ground, 20);
  assert.equal(at.speed, 0);
  assert.ok(Math.abs(at.z - ground.ring[2] - SHORT) < 0.01);
  assert.equal(parked(chase, ride, ground, 0).z, ride.z);
});

test('a bend never puts the Axis farther away than the distance the sound and the wave travel', () => {
  for (const distance of [320, 670, 930, 1260, 1840, 2310, 2950]) {
    const site = groundOf(chase, { ...ride, z: -1400 - distance });
    const [x, , z] = site.at(0, STRIKE);
    assert.ok(Math.abs(Math.hypot(x - site.ring[0], z - site.ring[2]) - STRIKE) < 1e-6);
    const front = waveAt(site, MARK.struck)!;
    assert.deepEqual([front.x, front.z], [x, z]);
    assert.ok(Math.abs(passed(front, site.ring[0], site.ring[2])) < 1 / 30);
  }
});

test('the ring takes the player the moment they are on it, before the wave; the wave takes the others as they run', () => {
  const reach = (who: Who, u: number) => {
    const { across, ahead } = walkOf(who, u)!;
    return Math.hypot(across, ahead);
  };
  const on = frames.find((u) => u > 20 && reach('You', u) < 0.1)!;
  assert.ok(MARK.takes - on < 0.2 && MARK.takes >= on, `on the ring at ${on}`);
  const over = (u: number, x: number, z: number) => passed(waveAt(ground, u), x, z) >= 0;
  assert.ok(!over(MARK.takes + 0.5, ground.ring[0], ground.ring[2]));
  for (const who of lost) {
    const taken = frames.find((u) => {
      const stance = stanceOf(who, ground, u);
      return stance && over(u, stance.x, stance.z);
    })!;
    assert.ok(Math.abs(taken - MARK.struck) < 0.3, `${who} at ${taken}`);
    assert.ok(reach(who, taken) > SPARED && reach(who, 60) > SPARED, who);
  }
});

test('nobody moves faster than a soldier runs, or jumps from one place to another', () => {
  for (const who of everyone)
    for (const u of frames) {
      const [a, b] = [walkOf(who, u), walkOf(who, u + 1 / 30)];
      if (a && b) assert.ok(Math.hypot(b.across - a.across, b.ahead - a.ahead) * 30 < 9, `${who} at ${u}`);
    }
});

test('each of the three is changed in turn, from the ground up and never back, before any of them wakes', async () => {
  const { climbed } = await import('./axisChange.ts');
  for (const who of lost) {
    const [from, to] = CHANGE[who];
    assert.ok(from > MARK.struck && to < WAKES);
    const levels = frames.filter((u) => u >= MARK.struck).map((u) => climbed(who, u - MARK.struck, u));
    for (const [i, level] of levels.entries()) assert.ok(!i || level >= levels[i - 1]! - 1e-9, `${who} ${i}`);
    assert.ok(climbed(who, 60, from) < 0.4 && climbed(who, 60, to) > 2.6, who);
  }
});

test('each of them, woken, shows the side the eye sees, and the same one as it looks about', async () => {
  const { drawChange } = await import('./axisChange.ts');
  const { Hostiles } = await import('./elsewhere.ts');
  let side = -1,
    at: number[] = [];
  Object.assign(Hostiles, { frame: (...[, , , , dir]: number[]) => void (side = dir!) });
  for (const who of lost) {
    const show = (u: number, cam: object) => {
      const known = { cam, sprite: (_picture: unknown, x: number, _y: number, z: number) => void (at = [x, z]) };
      const g = new Proxy(known, { get: (own, name) => own[name as keyof typeof own] ?? (() => undefined) });
      setFrame({ g, run: { t: u }, screen: REF_SCREEN } as unknown as Frame);
      drawChange(who, stanceOf(who, ground, MARK.struck)!, ground, 20, u, true);
      return at as [x: number, z: number];
    };
    const [[a, b], [x, z]] = [WAKES + 4, WAKES + 5].map((u) => show(u, { yaw: 0 })) as [number[], [number, number]];
    // From ahead of them as they walk, and from behind.
    for (const [far, seen] of [
      [9, 0],
      [-9, 4],
    ] as const)
      for (const yaw of [-0.8, 0, 0.8]) {
        show(WAKES + 5, { x: x + far * (x - a!), z: z + far * (z - b!), yaw });
        assert.equal(side, seen, `${who}, the lens at ${yaw}`);
      }
  }
});

test('every moment has a shot from over the ground, and reduced motion holds each one still', () => {
  const held = new Set<string>();
  for (const u of frames) {
    for (const steady of [false, true]) {
      const lens = shotAt(ground, u, steady);
      assert.ok(Object.values(lens).every(Number.isFinite), `${u}`);
      if (steady) held.add(JSON.stringify(lens));
    }
  }
  assert.ok(held.size <= 20, `${held.size} held views`);
});

test('the blow is heard after its flash, the ring as it takes the player, and feet only while they walk', () => {
  const at = (name: string) => axisSound.moments.filter(([, voice]) => voice === name).map(([second]) => second);
  const [strike, ...more] = at('axis.strike');
  assert.equal(more.length, 0);
  assert.ok(strike! > MARK.strikes + STRIKE / 400 && strike! < MARK.struck);
  assert.deepEqual(at('transmat'), [MARK.takes]);
  assert.equal(at('foe.huskHurt').length, lost.length);
  const steps = (from: number, to: number) =>
    frames.filter((u) => u >= from && u < to && axisSound.steps!(u - 1 / 30, u).length).length;
  assert.ok(steps(5.2, 8.8) > 4);
  assert.equal(steps(18, 28), 0);
  assert.equal(steps(MARK.takes, MARK.ends), 0, 'the player is gone');
});

test('the Panther shudders before the sky darkens, the deep voice follows, and the wave crests over the ring', () => {
  const level = (u: number, id: string) => axisSound.held!(u).find((sound) => sound.id === id)?.gain ?? 0;
  assert.equal(level(MARK.shows, 'deep'), 0);
  assert.ok(level(MARK.dims - 0.4, 'ribs') > 0.25);
  assert.equal(level(11, 'ribs'), 0, 'a breath when the engine cuts out');
  assert.ok(level(28, 'deep') > 0.9 && level(42, 'deep') < 0.3);
  assert.ok(level(MARK.takes, 'ring') > 0.9 && level(MARK.struck + 0.6, 'ring') < 0.05);
  const loudest = frames.reduce((best, u) => (level(u, 'wave') > level(best, 'wave') ? u : best), 0);
  assert.ok(Math.abs(loudest - MARK.struck) < 0.1, `${loudest}`);
  assert.deepEqual(axisSound.held!(MARK.ends), []);
  assert.equal(skyAt(MARK.dims).dark, 0);
});
