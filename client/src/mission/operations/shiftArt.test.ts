import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Camera, FieldG, Picture, Point } from '../render/g.ts';
import { skin, tiles } from '../wreck/skins.ts';
import { deck, gateDepth, gateHeight, opening, planExpedition } from './expeditionPlan.ts';
import { evidenceWall } from './shiftEvidence.ts';
import { amber, enamel, ice, sides } from './shiftKit.ts';
import { drawShift } from './shiftArt.ts';
import { horizon, lookout } from './shiftVistas.ts';
import { elevation } from './shiftStrata.ts';
import { sightlines } from './shiftView.ts';

const gradient = () => ({ addColorStop() {} });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    fillRect() {},
    drawImage() {},
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  });
} as unknown as typeof OffscreenCanvas;
const idle: ExpeditionState = {
  t: 9,
  powered: false,
  recovered: false,
  opened: false,
  shortcut: false,
  charge: null,
  warning: null,
  exit: { x: 0, z: 0, phase: 'locked', clock: 0, span: 0, radius: 6 },
  finds: [],
  use: null,
  outcome: null,
};
const clear = { ...idle, powered: true, recovered: true, shortcut: true, opened: true };
const eye = ({ x, z }: { x: number; z: number }): Camera => ({ x, y: deck + 1.62, z, yaw: 0, pitch: 0 });

test('the long sightline through a straight hall remains open in either direction, and stops at a sealed crossing', () => {
  for (let seed = 0; seed < 37; seed++) {
    const p = planExpedition(seed, 1);
    for (const [id, h] of p.halls.entries()) {
      const sealed = p.doors.some((d) => d.x === h.x && d.z === h.z);
      const mid = sightlines(eye(h), p, clear);
      assert.ok(mid.halls.has(id) && mid.rooms.has(h.a) && mid.rooms.has(h.b));
      for (const [from, to] of [
        [h.a, h.b],
        [h.b, h.a],
      ] as const) {
        const here = p.rooms[from]!;
        const view = sightlines(eye(here), p, idle);
        assert.ok(view.halls.has(id) && view.rooms.has(from));
        assert.equal(view.rooms.has(to), !sealed);
        if (sealed) assert.ok(sightlines(eye(here), p, clear).rooms.has(to));
      }
    }
  }
});

function render() {
  const cache = new Map<string, string>(),
    made: string[] = [];
  let current = '',
    geometry = 0,
    doors = 0;
  const dynamic: number[] = [];
  const lamps: (string | number)[] = [];
  let relayHeight = deck;
  const images: { key: string; texture: Picture; nw: Point; se: Point }[] = [];
  const check = (...args: unknown[]) => {
    geometry++;
    for (const arg of args) {
      if (Array.isArray(arg)) {
        if (!arg.every(Number.isFinite)) assert.fail('nonfinite point in ' + current);
      } else if (typeof arg === 'number' && !Number.isFinite(arg)) assert.fail('nonfinite dimension in ' + current);
    }
  };
  const shot: Pick<FieldG, 'cam' | 'tri' | 'quad' | 'tile' | 'box' | 'rod' | 'glow' | 'light' | 'cache'> = {
    cam: eye({ x: 0, z: 0 }),
    tri: check,
    quad: check,
    tile(texture, nw, ne, se, sw) {
      images.push({ key: current, texture, nw, se });
      check(nw, ne, se, sw);
    },
    rod: check,
    glow(x, y, z, r, col, power) {
      dynamic.push(x, y, z, r, power ?? 1);
      check(x, y, z, r, col, power);
    },
    light: check,
    box(x, y, z, w, h, d, colour) {
      if (!current && Math.abs(y - relayHeight - 1.38) < 0.001 && w === 0.62 && h === 0.29 && d === 0.032)
        lamps.push(colour);
      if (
        current.startsWith('shift/lock/') &&
        h === gateHeight &&
        Math.min(w, d) === gateDepth &&
        Math.max(w, d) === opening
      )
        doors++;
      check(x, y, z, w, h, d);
    },
    cache(key, draw, revision) {
      if (cache.get(key) === revision) return;
      current = key;
      draw();
      made.push(key);
      cache.set(key, revision!);
      current = '';
    },
  };
  return {
    g: shot as FieldG,
    atRelay(plan: ReturnType<typeof planExpedition>) {
      relayHeight = deck + elevation(plan, plan.relay.z);
    },
    made,
    dynamic,
    lamps,
    images,
    consume() {
      const result = { geometry, doors };
      geometry = doors = 0;
      made.length = 0;
      dynamic.length = 0;
      lamps.length = 0;
      images.length = 0;
      return result;
    },
  };
}

test('the renderer reuses the wreck, shows a distinct time clock per site and draws all compartments without bad vertices', () => {
  for (const [i, story] of ['CLOCK IN', 'RESTRAINTS', 'LAMP RETURN'].entries()) {
    const p = planExpedition(i, 2),
      view = render();
    for (const r of p.rooms) {
      view.g.cam = eye(r);
      drawShift(view.g, view.g.cam, p, clear, false);
    }
    assert.ok(tiles.has('shift/' + story + '/' + (i === 0 ? '#8cf9ef' : '#d9ceb0')));
    assert.equal(view.made.filter((k) => k.startsWith('shift/room/')).length, p.rooms.length);
    assert.equal(view.made.filter((k) => k.startsWith('shift/passage/')).length, p.halls.length);
    assert.equal(skin('deck', 0), tiles.get('deck0'));
    assert.ok(view.consume().geometry > 1000);
  }
});

test('a real release removes the matching solid without rebuilding the approach, and steady mode holds the lights', () => {
  const plan = planExpedition(7, 3);
  for (const d of plan.doors) {
    const view = render(),
      g = view.g;
    g.cam = eye(d);
    drawShift(g, g.cam, plan, idle, true);
    const lights = view.dynamic.slice(),
      before = view.consume();
    assert.ok(before.doors > 0);
    drawShift(g, g.cam, plan, { ...idle, t: 12 }, true);
    assert.deepEqual(lights, view.dynamic);
    assert.equal(view.made.length, 0);
    view.consume();
    drawShift(g, g.cam, plan, clear, true);
    assert.ok(view.made.includes('shift/lock/' + d.kind));
    assert.equal(view.consume().doors, 0);
  }
  const { g, made } = render();
  g.cam = eye(plan.relay);
  drawShift(g, g.cam, plan, { ...idle, charge: 5, warning: { ...plan.relay, clock: 2 } }, false);
  assert.ok(made.includes('shift/charge'));
});

test('a cold archive faces the arriving squad and the timer uses the same enamel as the docking bay', () => {
  const approaches = new Set<string>();
  for (let i = 0; i < 240; i += 3) {
    const plan = planExpedition(i, 2);
    const room = plan.rooms.find((r) => r.role === 'box')!;
    const door = room.opens[0]!;
    assert.equal(evidenceWall(room), sides[(sides.indexOf(door) + 2) % 4]);
    if (approaches.has(door)) continue;
    approaches.add(door);
    const view = render();
    const entry = plan.halls.find((h) => h.a === room.id || h.b === room.id)!;
    view.g.cam = eye(entry);
    drawShift(view.g, view.g.cam, plan, clear, true);
    for (const texture of [enamel('04.10', amber), enamel('DEFROST', ice)]) {
      const image = view.images.find((o) => o.key === 'shift/room/' + room.id && o.texture === texture);
      assert.ok(image);
      const x = (image.nw[0] + image.se[0]) / 2,
        z = (image.nw[2] + image.se[2]) / 2;
      assert.ok((x - room.x) * (entry.x - room.x) + (z - room.z) * (entry.z - room.z) < 0);
    }
  }
  assert.deepEqual(approaches, new Set(['W', 'E', 'S']));
});

test('the Nine Bell hoist follows the guards’ actual charge and no other site consumes the lamps', () => {
  for (const i of [2, 1, 0]) {
    const plan = planExpedition(i, 1);
    const view = render();
    view.atRelay(plan);
    view.g.cam = { ...eye(plan.relay), y: deck + elevation(plan, plan.relay.z) + 1.62 };
    for (const [state, lit] of [
      [idle, 0],
      [{ ...idle, charge: 12 }, 0],
      [{ ...idle, charge: 6 }, 4],
      [{ ...idle, charge: 6, t: 90 }, 4],
      [{ ...idle, charge: 0.01 }, 8],
      [clear, 9],
    ] as const) {
      drawShift(view.g, view.g.cam, plan, state, false);
      if (i === 2) {
        assert.equal(view.lamps.length, 9);
        assert.equal(view.lamps.filter((light) => light === ice).length, lit);
        assert.equal(view.lamps.filter((light) => light === amber).length, state.charge === null ? 0 : 1);
      } else assert.equal(view.lamps.length, 0);
      view.consume();
    }
  }
});

test('the floor names the side approached, then extinguishes at the centre and while charging', () => {
  const plan = planExpedition(2, 1),
    view = render(),
    { x, z } = plan.relay;
  for (const [offset, state] of [
    [4, idle],
    [-4, idle],
    [0, idle],
    [4, { ...idle, charge: 8 }],
  ] as const) {
    view.g.cam = eye({ x, z: z + offset });
    drawShift(view.g, view.g.cam, plan, state, false);
    const mats = view.images.filter((o) => o.texture === enamel('RELAY', amber) && o.nw[1] === o.se[1]);
    assert.equal(mats.length, offset && state.charge === null ? 1 : 0);
    if (mats.length) assert.ok((mats[0]!.se[2] - mats[0]!.nw[2]) * offset > 0);
    view.consume();
  }
});

test('service rooms draw from both approaches and reuse their static geometry', () => {
  for (const seed of [4, 5, 6]) {
    const plan = planExpedition(seed, 1);
    const room = plan.rooms.find((r) => ['Litter intake', 'Crosscut', 'Night dispatch'].includes(r.name))!;
    const view = render();
    view.g.cam = eye(room);
    drawShift(view.g, view.g.cam, plan, clear, true);
    assert.ok(view.made.includes('shift/room/' + room.id));
    if (seed === 5) assert.ok(view.images.some((i) => i.texture === enamel('M SAYE', amber)));
    view.consume();
    drawShift(view.g, view.g.cam, plan, clear, true);
    assert.equal(view.made.length, 0);
    for (const hall of plan.halls.filter((h) => h.a === room.id || h.b === room.id))
      assert.ok(sightlines(eye(hall), plan, clear).rooms.has(room.id));
  }
});

test('the nine views share the texture cache and every site has real window bays', () => {
  const skies = new Set<Picture>();
  for (let seed = 1; seed <= 9; seed++) {
    const p = planExpedition(seed, 1);
    const sky = horizon(p);
    assert.equal(sky, horizon(planExpedition(seed, 4)));
    skies.add(sky);
    const window = p.rooms.find((r) => lookout(r, p));
    assert.ok(window);
    const view = render();
    view.g.cam = { ...eye(window), y: deck + elevation(p, window.z) + 1.62 };
    drawShift(view.g, view.g.cam, p, clear, true);
    assert.ok(view.images.some((m) => m.key === 'shift/room/' + window.id && m.texture === sky));
  }
  assert.equal(skies.size, 9);
});

test('inclined hall tiles meet the same floor as the simulation at every seam', () => {
  for (const seed of [1, 2, 3, 8, 9]) {
    const p = planExpedition(seed, 1);
    for (const [i, hall] of p.halls.entries()) {
      const at = (z: number) => deck + elevation(p, z);
      if (at(p.rooms[hall.a]!.z) === at(p.rooms[hall.b]!.z)) continue;
      const view = render();
      view.g.cam = { ...eye(hall), y: at(hall.z) + 1.62 };
      drawShift(view.g, view.g.cam, p, clear, true);
      const floor = view.images.filter((m) => m.key === 'shift/passage/' + i && m.nw[1] === at(m.nw[2]));
      assert.ok(floor.length);
      assert.ok(floor.some((m) => m.nw[1] !== m.se[1]));
      for (const m of floor) assert.equal(m.se[1], at(m.se[2]));
    }
  }
});
