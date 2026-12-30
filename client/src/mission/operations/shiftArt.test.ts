import { remnant } from './shiftRelics.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { records } from '../../platform/lastShiftRecords.ts';
import type { ExpeditionState } from '../../rules/operation.ts';
import { bone } from '../wreck/insignia.ts';
import type { Camera, FieldG, Picture, Point } from '../render/g.ts';
import { skin, tiles } from '../wreck/skins.ts';
import { deck, gateDepth, gateHeight, opening, planExpedition } from './expeditionPlan.ts';
import { evidenceWall } from './shiftEvidence.ts';
import { firsts } from './provinces.ts';
import { drift, driftSpeed, glazing, frozen } from './shiftReveal.ts';
import { random } from './land.ts';
import { alarm, amber, enamel, ice, sides, shale, wallKit } from './shiftKit.ts';
import { brine } from './shiftLake.ts';
import { contractOf } from './shiftContract.ts';
import { drawShift } from './shiftArt.ts';
import { burst } from './shiftBreach.ts';
import { breachRadius } from './shiftLimits.ts';
import { onDeck } from './shiftGrades.ts';
import { horizon, lookout, weather } from './shiftVistas.ts';
import { locality, elevation } from './shiftStrata.ts';
import { sightlines } from './shiftView.ts';
import { watch } from './shiftLookthrough.ts';
import { landmark, transit } from './shiftLandmark.ts';
import { outsideWalk, perimeter } from './shiftSpan.ts';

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
  const submissions = new Map<string, string>();
  const panoramas: { key: string; depth: number; texture: Picture; nw: Point; se: Point }[] = [];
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
    tile(texture, nw, ne, se, sw, uv, depth) {
      if (depth !== undefined) {
        assert.ok(uv && uv.every(Number.isFinite) && depth > 0);
        assert.equal(nw[1], ne[1]);
        assert.equal(sw[1], se[1]);
        assert.ok(Math.abs(uv[2] - uv[0] - Math.hypot(nw[0] - ne[0], nw[2] - ne[2])) < 1e-5);
        assert.ok(Math.abs(uv[3] - uv[1] - nw[1] + sw[1]) < 1e-5);
        panoramas.push({ key: current, depth, texture, nw, se });
      }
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
    cache(key, draw, revision, usage) {
      submissions.set(key, usage ?? 'both');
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
    submissions,
    panoramas,
    dynamic,
    lamps,
    images,
    consume() {
      const result = { geometry, doors };
      geometry = doors = 0;
      made.length = 0;
      submissions.clear();
      panoramas.length = 0;
      dynamic.length = 0;
      lamps.length = 0;
      images.length = 0;
      return result;
    },
  };
}

test('the renderer reuses the wreck, shows a distinct time clock per site and draws all compartments without bad vertices', () => {
  for (const [i, story] of ['CLOCK IN', 'STRETCHERS', 'LAMP RETURN'].entries()) {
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
    for (const texture of [enamel('04.10', amber), enamel('COLD STORE', ice)]) {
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
    const room = plan.rooms.find((r) => ['Stretcher intake', 'Cross tunnel', 'Night dispatch'].includes(r.name))!;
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

test('the entry truss and both flanks of the first door always face the interior', () => {
  for (let seed = 1; seed <= 18; seed++) {
    const p = planExpedition(seed, 1),
      r = p.rooms[0]!;
    const view = render();
    view.g.cam = eye(r);
    drawShift(view.g, view.g.cam, p, clear, true);
    const windows = view.panoramas.filter((m) => m.key === 'shift/room/0');
    assert.equal(windows.length, Number(!!lookout(r, p)));
    for (const pane of windows) assert.equal(pane.nw[0], pane.se[0]);
  }
});

test('changing the destination keeps the course but replaces the scene, glazing, plates and bounce light', () => {
  const worlds = firsts;
  const view = render(),
    textures = new Set(),
    plates = new Set(),
    lights = new Set();
  const original = planExpedition(1, 1);
  for (const world of worlds) {
    const plan = planExpedition(1, 1, world);
    assert.deepEqual(plan.rooms, original.rooms);
    assert.deepEqual(plan.doors, original.doors);
    assert.equal(frozen(plan), world.climate === 'snow');
    const room = plan.rooms.find((r) => lookout(r, plan))!;
    view.consume();
    view.g.cam = eye(room);
    drawShift(view.g, view.g.cam, plan, clear, true);
    const key = 'shift/room/' + room.id;
    assert.ok(view.made.includes(key));
    const panels = view.images.filter((m) => m.key === key).map((m) => m.texture);
    const horizonImage = horizon(plan, lookout(room, plan)!);
    assert.ok(panels.includes(horizonImage));
    assert.ok(panels.includes(glazing(plan)));
    assert.ok(panels.includes(enamel(world.name.toUpperCase(), ice)));
    assert.ok(panels.includes(enamel(locality(plan).toUpperCase(), weather(plan)[0])));
    textures.add(horizonImage);
    plates.add(locality(plan));
    lights.add(weather(plan)[1]);
  }
  assert.deepEqual([textures.size, plates.size, lights.size], [7, 7, 7]);
});

test('the nine views share the texture cache and every site has real window bays', () => {
  const skies = new Set<Picture>();
  for (let seed = 1; seed <= 9; seed++) {
    const p = planExpedition(seed, 1);
    const window = p.rooms.find((r) => lookout(r, p));
    assert.ok(window);
    const side = lookout(window, p)!;
    const sky = horizon(p, side);
    assert.equal(sky, horizon(planExpedition(seed, 4), side));
    skies.add(sky);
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

test('the six service detours cache distinct evidence on the local deck between the rails', () => {
  const displays = new Set<string>();
  for (const [seed, name] of [
    [4, 'Sterilizer'],
    [5, 'Blasting shelter'],
    [8, 'Fan house'],
    [9, 'Air plant'],
    [15, 'Customs'],
    [46, 'Scrub room'],
  ] as const) {
    const plan = planExpedition(seed, 1);
    const room = plan.rooms.find((r) => r.name === name)!;
    const floor = deck + elevation(plan, room.z);
    const view = render();
    view.g.cam = { ...eye(room), y: floor + 1.62 };
    const box = view.g.box.bind(view.g);
    const pieces: number[][] = [];
    view.g.box = (x, y, z, w, h, d, ...rest) => {
      if (Math.abs(x - room.x) < 1.6 && Math.abs(z - room.z + 1.4) < 0.8 && y > floor && y < floor + 0.25) {
        assert.ok(y - h / 2 >= floor && y + h / 2 < floor + 0.25);
        assert.ok(Math.abs(x - room.x) + w / 2 < 2);
        pieces.push([w, h, d]);
      }
      box(x, y, z, w, h, d, ...rest);
    };
    drawShift(view.g, view.g.cam, plan, clear, true);
    assert.ok(pieces.length > 2, name);
    displays.add(JSON.stringify(pieces));
    pieces.length = 0;
    drawShift(view.g, view.g.cam, plan, clear, true);
    assert.equal(pieces.length, 0);
  }
  assert.equal(displays.size, 6);
});

test('the hold boundary stops at each kind of seal and changes shape only on confirmation from the room', () => {
  for (const d of [1, 2, 3].flatMap((seed) => {
    const plan = planExpedition(seed, 1);
    return plan.doors.map((door) => ({ door, plan }));
  })) {
    const { door, plan } = d;
    const axis = door.acrossX ? 'z' : 'x';
    const offset = (n: number) => ({ ...door, [axis]: door[axis] + n });
    const at = offset(-1.25);
    const { g } = render();
    g.cam = eye(offset(1.25));
    let reaches = false,
      segments = 0;
    for (const [state, guard, lit] of [
      [idle, null, false],
      [clear, null, true],
      [clear, 'self', true],
      [clear, 'mate', true],
      [idle, null, false],
    ] as const) {
      segments = 0;
      reaches = false;
      g.quad = (a, b, c, d, col) => {
        if (Math.hypot(a[0] - at.x, a[2] - at.z) < breachRadius - 0.3) return; // central filaments
        segments++;
        assert.equal(col, guard ? ice : alarm);
        for (const [x, y, z] of [a, b, c, d]) {
          if ((axis === 'z' ? z : x) > door[axis]) reaches = true;
          assert.ok(Math.hypot(x - at.x, z - at.z) <= breachRadius + 1e-6);
          assert.ok(Math.abs(y - (deck + elevation(plan, z) + 0.054)) < 1e-6);
        }
      };
      assert.equal(burst(onDeck(g, plan), plan, { ...state, warning: { ...at, clock: 2, guard } }, true), lit);
      assert.equal(reaches, lit);
      assert.ok(segments > 0);
    }
  }
});

test('an unguarded breach shows a single broken ring and a held one a double ring, even in steady mode', () => {
  const p = planExpedition(2, 3),
    at = p.relay;
  const { g } = render();
  g.cam = eye(at);
  for (const guard of [null, 'self', 'mate'] as const) {
    let outer = 0,
      inner = 0;
    g.quad = (a) => {
      const d = Math.hypot(a[0] - at.x, a[2] - at.z);
      if (d < breachRadius - 0.3) return;
      if (Math.abs(d - breachRadius) < 1e-6) outer++;
      else inner++;
    };
    burst(g, p, { ...idle, warning: { ...at, clock: 1, guard } }, true);
    assert.equal(outer, 48);
    assert.equal(inner, guard ? 48 : 0);
  }
});

test('the sill carries the district below the overhang and the cave ramps reuse the local rock', () => {
  const rock = new Set<Picture>();
  for (let seed = 1; seed <= 9; seed++) {
    const plan = planExpedition(seed, 1);
    const window = plan.rooms.find((r) => lookout(r, plan))!;
    const { g, images } = render();
    g.cam = eye(window);
    drawShift(g, g.cam, plan, clear, true);
    const label = enamel(locality(plan).toUpperCase(), weather(plan)[0]);
    const sign = images.find((m) => m.key === 'shift/room/' + window.id && m.texture === label);
    assert.ok(sign);
    assert.ok(sign.nw[1] < deck + elevation(plan, window.z) + 1.12);
    if (plan.site !== 'cave') continue;
    const index = plan.halls.findIndex(
      (h) => elevation(plan, plan.rooms[h.a]!.z) !== elevation(plan, plan.rooms[h.b]!.z),
    );
    g.cam = eye(plan.halls[index]!);
    drawShift(g, g.cam, plan, clear, true);
    const mineral = shale(0, plan.variant);
    rock.add(mineral);
    assert.ok(images.some((m) => m.key === 'shift/passage/' + index && m.texture === mineral));
  }
  assert.equal(rock.size, 3);
});

test('the sealed chamber is prepared without a draw or a second build on release', () => {
  const plan = planExpedition(1, 1);
  const view = render();
  view.g.cam = eye(plan.exit);
  const room = plan.rooms.find((r) => r.x === plan.release.x && r.z === plan.release.z)!;
  const key = 'shift/room/' + room.id;
  drawShift(view.g, view.g.cam, plan, idle, false);
  assert.ok(view.made.includes(key));
  assert.equal(view.submissions.get(key), 'unseen');
  view.consume();
  drawShift(view.g, view.g.cam, plan, { ...idle, shortcut: true, t: idle.t + 0.02 }, false);
  assert.equal(view.submissions.get(key), 'visible');
  assert.ok(!view.made.includes(key));
});

test('the distant scene stays square to the local deck when a bay overhangs the next grade', () => {
  const depths = new Map<string, number>();
  const directions = new Set<string>();
  for (let seed = 1; seed <= 18; seed++) {
    const plan = planExpedition(seed, 1);
    for (const r of plan.rooms) {
      const side = lookout(r, plan);
      if (!side || (directions.has(side) && depths.has(plan.site))) continue;
      const v = render();
      v.g.cam = eye(r);
      drawShift(v.g, v.g.cam, plan, clear, false);
      const passage = 'shift/room/' + r.id;
      const bay = v.panoramas.find((m) => m.key === passage && m.nw[1] - m.se[1] > 7);
      assert.ok(bay);
      assert.equal(bay.texture, horizon(plan, side));
      assert.ok(Math.abs((bay.nw[1] + bay.se[1]) / 2 - deck - elevation(plan, r.z) - 3.345) < 1e-6);
      depths.set(plan.site, bay.depth);
      directions.add(side);
      v.consume();
      v.g.cam.x += 0.39;
      drawShift(v.g, v.g.cam, plan, { ...clear, t: clear.t + 0.06 }, false);
      assert.ok(!v.made.includes(passage));
    }
  }
  assert.ok(depths.get('derelict')! > depths.get('wreck')! && depths.get('wreck')! > depths.get('cave')!);
  assert.deepEqual(directions, new Set(sides));
});

test('wrapping a mote at the edge of the pane leaves its neighbours on their own paths', () => {
  for (const seed of [1, 2, 3, 5, 6, 9]) {
    const plan = planExpedition(seed, 1);
    const g = render().g;
    const k = wallKit(g, 0, 0);
    const r = random(1807 + seed * 17);
    const z = -0.48 - r() * 1.88;
    const speed = ((0.57 + r() * 0.5) / (1 - z)) * driftSpeed(plan);
    const wrap = (1 - r()) / speed;
    function centres(t: number) {
      const points: number[] = [];
      g.box = (x, y, z, w) => {
        if (w > 0.003) points.push(x, y, z);
      };
      drift(k, plan, 6.8, 0, t);
      return points;
    }
    const before = centres(wrap - 0.00025 / speed),
      after = centres(wrap);
    assert.ok(before.length >= 9);
    assert.equal(before.length, after.length);
    before.forEach((v, i) => assert.ok(Math.abs(v - after[i]!) < 0.02));
  }
});

test('orbital panoramas wrap below and above the span, while grounded spans have a physical ceiling', () => {
  for (let seed = 0; seed < 18; seed++) {
    const plan = planExpedition(seed, 1);
    const hall = plan.halls.find((h) => h.exterior)!;
    const { g, panoramas, images } = render();
    const k = perimeter(g, hall, plan);
    outsideWalk(g, plan, hall, plan.halls.indexOf(hall));
    assert.equal(panoramas.length, plan.site === 'derelict' ? 3 : 1);
    const depth = plan.site === 'derelict' ? 94 : plan.site === 'wreck' ? 29 : 11;
    for (const part of panoramas) {
      assert.equal(part.texture, horizon(plan, k.side));
      assert.equal(part.depth, depth);
    }
    if (plan.site === 'cave') {
      const surface = deck + elevation(plan, hall.z) - 1.84;
      const tile = images.find(({ nw, se }) => nw[1] === surface && se[1] === surface);
      assert.ok(tile);
      const half = (hall.alongX ? hall.w : hall.d) / 2;
      assert.deepEqual(tile.nw, k.p(-half, -1.84, -12.82));
      assert.deepEqual(tile.se, k.p(half, -1.84, 0.26));
    }
  }
});

test('the wreck alarm reaches the room on its own deck and water rises around the dry register', () => {
  const plan = planExpedition(1, 0),
    view = render(),
    { g } = view;
  const { x, z } = plan.roll,
    level = deck + elevation(plan, z);
  g.cam = { ...eye(plan.roll), y: level + 1.62 };
  const bulbs: unknown[] = [];
  g.light = (...args) => bulbs.push(args);
  for (const age of [0, 2.5, 5, 12]) {
    view.consume();
    const incident = { age, job: 0 as const, isolated: false, intake: age < 12, spent: age >= 12 };
    drawShift(g, g.cam, plan, { ...clear, incident, t: age }, true);
    const water = view.images.filter((i) => i.texture === brine(3));
    assert.equal(water.length, 4);
    for (const { nw, se } of water) {
      assert.ok(Math.abs(nw[1] - level - 0.062 - 0.3 * Math.min(age / 5, 1)) < 1e-6);
      assert.ok(nw[0] >= x + 3 || se[0] <= x - 3 || nw[2] >= z + 3 || se[2] <= z - 3);
    }
    assert.equal(bulbs.length, 1);
    const [px, py, pz, col] = bulbs.pop() as [number, number, number, string];
    assert.ok(Math.hypot(px - x, py - level - 4.62, pz - z) < 1e-5);
    assert.equal(col, alarm);
  }
});

test('each place keeps one object of its own, on its mount', () => {
  const samples = new Set<string>();
  for (const site of ['wreck', 'cave', 'derelict'] as const) {
    const parts: unknown[][] = [];
    const check = (x: number, y: number, z: number) => {
      assert.ok(Math.abs(x) < 0.39 && y >= 0.56 && y < 2.5 && z >= 0 && z < 0.48);
    };
    const kit: Pick<FieldG, 'box' | 'rod' | 'tile'> = {
      box(x, y, z, w, h, d, col) {
        check(x, y, z);
        assert.ok(w > 0 && h > 0 && d > 0);
        parts.push([x, y, z, w, h, d, col]);
      },
      rod(a, b, r, col) {
        check(...a);
        check(...b);
        assert.ok(r > 0);
        parts.push([a, b, r, col]);
      },
      tile(_picture, a, b, c, d) {
        check(...a);
        check(...b);
        check(...c);
        check(...d);
        parts.push([a, b, c, d]);
      },
    };
    remnant(wallKit(kit as FieldG, 0, 0, 'N', 0), site);
    samples.add(JSON.stringify(parts));
  }
  assert.equal(samples.size, 3);
});

test('the roll room hangs every name of the crew, the one who stayed apart from the rest', () => {
  for (const seed of [2, 3]) {
    const plan = planExpedition(seed, 1);
    const names = records[plan.site].names;
    const view = render();
    const room = plan.rooms.find((r) => r.role === 'roll')!;
    view.g.cam = eye(room);
    drawShift(view.g, view.g.cam, plan, clear, true);
    const shown = view.images.filter((o) => o.key === 'shift/room/' + room.id).map((o) => o.texture);
    for (const [i, name] of names.entries())
      assert.ok(shown.includes(enamel(name.toUpperCase(), i === names.length - 1 ? amber : bone)), name);
  }
});

test('a shared well draws from either window and retains one mesh between the two rooms', () => {
  for (const seed of [1, 5, 15, 92]) {
    const p = planExpedition(seed, 1);
    const well = watch(p)!;
    const view = render();
    for (const id of [well.b, well.a]) {
      const room = p.rooms[id]!;
      view.g.cam = eye(room);
      view.g.cam.y += elevation(p, room.z);
      drawShift(view.g, view.g.cam, p, clear, false);
      assert.equal(view.submissions.get('shift/well'), 'visible');
      assert.equal(view.made.includes('shift/well'), id === well.b);
      if (id === well.b) {
        for (const end of [well.a, well.b]) {
          const pane = view.images.find((i) => i.key === 'shift/room/' + end && i.texture === glazing(p));
          assert.ok(pane);
        }
      }
      view.consume();
    }
  }
});

test('the load above each landing stays above the upper passage and the same evacuation tag appears in each district', () => {
  const sites = new Set<string>();
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 30, 65, 70]) {
    const p = planExpedition(seed, 1);
    const court = p.rooms.find((room) => room.form === 'court')!;
    const hall = p.halls.find((h) => h.exterior)!;
    const view = render();
    outsideWalk(view.g, p, hall, p.halls.indexOf(hall));
    const tags = view.images.filter((i) => i.texture === enamel('S-417', amber));
    assert.equal(tags.length, 1);
    sites.add(p.district);
    const ys: number[] = [];
    const kit: Pick<FieldG, 'rod' | 'box' | 'tri' | 'quad' | 'tile'> = {
      box: (_, y, __, ___, h) => ys.push(y - h / 2, y + h / 2),
      rod: (a, b) => ys.push(a[1], b[1]),
      tile: (_, a, b, c, d) => ys.push(a[1], b[1], c[1], d[1]),
      tri: (a, b, c) => ys.push(a[1], b[1], c[1]),
      quad: (a, b, c, d) => ys.push(a[1], b[1], c[1], d[1]),
    };
    landmark(wallKit(kit as FieldG, court.x, court.z), court, p);
    if (p.site === 'derelict') transit(kit as FieldG, court, 8);
    assert.ok(ys.length > 45 && Math.min(...ys) > deck + 11 && Math.max(...ys) <= deck + court.h);
  }
  assert.equal(sites.size, 9);
});

test('the new work floors reuse one dry shell while the live mechanisms and orders advance', () => {
  for (const seed of [109, 110, 111, 112, 115, 117, 119, 120]) {
    const plan = planExpedition(seed, 3);
    const room = plan.rooms.find((r) => r.landmark)!;
    const view = render();
    const { g } = view;
    g.cam = eye(room);
    g.cam.y += elevation(plan, room.z);
    const state: ExpeditionState = {
      ...clear,
      contract: {
        kind: contractOf(seed),
        phase: 1,
        completed: false,
        objective: room,
        action: 1,
        alternative: 0,
        offered: 0,
        progress: 0.5,
        mask: 0,
        survivor: false,
        power: 1,
        clock: 12,
        flood: 0.4,
        loss: 0,
        depth: 1,
      },
    };
    drawShift(g, g.cam, plan, state, false);
    const key = 'shift/room/' + room.id;
    assert.equal(view.submissions.get(key), 'visible');
    assert.ok(view.made.includes(key));
    const first = view.consume().geometry;
    drawShift(g, g.cam, plan, { ...state, t: 29 }, false);
    assert.ok(!view.made.includes(key));
    const second = view.consume().geometry;
    assert.ok(second > 0 && second < first / 2, JSON.stringify({ seed, first, second }));
  }
});
