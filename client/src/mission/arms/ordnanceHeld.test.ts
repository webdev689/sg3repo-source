import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rotaryFlash } from './ignition.ts';
import { drawDrum } from './lobber.ts';
import { Board, type OrdnanceArt, type Port } from './ordnanceArt.ts';
import { Gauges, stand } from './ordnanceHeld.ts';
import { cycle, rotaryIndex } from './pose.ts';

test('the rotor and its sparks come round together on every ninth round', () => {
  for (let n = 0; n < 72; n++) {
    const ammo = 71 - n;
    assert.equal(rotaryIndex(ammo), n % 9);
    assert.equal(cycle({ gun: 'Gatling', ammo }, 0), 0.24 + 0.12 * (n % 9));
  }
});

test('the rotary flash has two exposures and then goes dark', () => {
  const size = (grade: number) => {
    let area = 0;
    const pen = { fillRect: (_x: number, _y: number, w: number, h: number) => (area += w * h) };
    rotaryFlash(pen as unknown as OffscreenCanvasRenderingContext2D, 107, 64, 4, grade);
    return area;
  };
  assert.ok(size(2) > size(1) && size(1) > 0);
  assert.equal(size(0), 0);
});

const port: Port = { mouth: [96, 85], deep: 1, rim: 8, roll: 0, glass: [100, 75], hub: [95, 112], ladder: [85, 107] };
const weapon = { ms: [1800], full: 1, cels: { skin: {}, steel: {} }, ports: { ready: port, aim: port, load0: port } };
const art = {
  guns: { Gatling: weapon, Flamethrower: weapon, Lobber: weapon },
  ramp: Array.from({ length: 11 }, () => Array.from({ length: 16 }, () => [60, 60, 60])),
} as unknown as OrdnanceArt;

test('the ladder kicks under the impact bead, which needs a round, a settled aim and somewhere to land', () => {
  const bead = (ammo: number, far: number, since: number, aim = 1) => {
    const board = new Board();
    board.lay = () => {};
    const sight = { far, rungs: [{ far: 10, y: 54 }], mark: 54, armed: true };
    const heavy = { press: 0, lit: 0, lean: 0, sight };
    const at = { ...stand(art, { gun: 'Lobber', action: 'fire', age: since, aim }, 'ADS', 0), since };
    drawDrum(board, art, at, { gun: 'Lobber', action: 'fire', age: since, aim, ammo, heavy }, new Gauges());
    const i = (54 * 192 + 96) * 4;
    return [...board.out.slice(i, i + 4)];
  };
  const white = [255, 255, 255, 255];
  assert.deepEqual(bead(4, 10, 1), white);
  assert.deepEqual(bead(4, 10, 0.12), white);
  for (const hidden of [bead(0, 10, 1), bead(4, Infinity, 1), bead(4, 10, 1, 0.6)]) assert.notDeepEqual(hidden, white);
});

test('nothing shakes a change of tank, or a picture that the player keeps still', () => {
  const heavy = { press: 1, lit: 0, lean: 0 };
  const held = (action: string, steady: boolean) => {
    const { dx, dy } = stand(
      art,
      { gun: 'Flamethrower', action, aim: 1, time: 1.3, heavy, steady },
      action === 'reload' ? 'Reload' : 'ADS',
      0,
    );
    return [dx, dy];
  };
  assert.deepEqual(held('reload', false), [0, 0]);
  assert.deepEqual(held('idle', true), [0, 0]);
});

test('a paused frame cannot heat the nozzle twice, nor a rewind keep it hot, and the needle starts at the fuel left', () => {
  const gauges = new Gauges();
  const heavy = { press: 1, lit: 0, lean: 0 };
  const gun = { gun: 'Flamethrower', action: 'idle', aim: 0, ammo: 352, heavy };
  const step = (time: number) => gauges.step({ ...gun, time });
  step(10);
  step(10.1);
  const { heat } = gauges;
  assert.ok(heat > 0);
  step(10.1);
  assert.equal(gauges.heat, heat);
  step(0);
  assert.deepEqual([gauges.heat, gauges.needle], [0, 1]);
  const load = (time: number, age: number) => gauges.step({ ...gun, action: 'reload', time, age });
  load(2, 1);
  assert.deepEqual([gauges.needle, gauges.heat], [0, 0]);
  load(3, 2.6);
  assert.equal(gauges.needle, 1);
});
