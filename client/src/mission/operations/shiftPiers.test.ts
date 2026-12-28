import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Picture, Point } from '../render/g.ts';
import { box, FLOATS, rod, roundly } from '../render/geometry.ts';
import { toolShadows, wardCross } from '../wreck/walkStamps.ts';
import { deck, planExpedition, type Cover } from './expeditionPlan.ts';
import { stone } from './shiftCave.ts';
import { pier, spans } from './shiftPiers.ts';
import { stores } from './shiftStores.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => {
    return { fillRect() {}, drawImage() {}, createRadialGradient: () => ({ addColorStop() {} }) };
  };
} as unknown as typeof OffscreenCanvas;

// Exercise the actual packed box corners and tube cross sections, including sidelong cases.
function survey() {
  const scratch: number[] = [];
  const surface = new Set<Picture>();
  const ore = new Set<string>();
  let count = 0,
    min = Infinity,
    max = -Infinity,
    reach = 0,
    cover: Cover | undefined;
  function point(x: number, y: number, z: number) {
    min = Math.min(min, y - deck);
    max = Math.max(max, y - deck);
    if (cover) reach = Math.max(reach, Math.abs(x - cover.x) - cover.w / 2, Math.abs(z - cover.z) - cover.d / 2);
  }
  function flat(...points: Point[]) {
    for (const p of points) point(...p);
    count += points.length - 2;
  }
  function packed() {
    for (let i = 0; i < scratch.length; i += FLOATS) point(scratch[i]!, scratch[i + 1]!, scratch[i + 2]!);
    count += scratch.length / (3 * FLOATS);
    scratch.length = 0;
  }
  const view: Pick<G, 'tile' | 'box' | 'quad' | 'tri' | 'rod'> = {
    box(...args) {
      box(scratch, ...args);
      packed();
    },
    rod(a, b, r, c, n) {
      rod(scratch, a, b, r, c, roundly(r, n));
      packed();
    },
    tile(pic, a, b, c, d) {
      surface.add(pic);
      // Floor decals have no thickness and may extend beyond the casualty litter.
      if (a[1] > deck + 0.023) flat(a, b, c, d);
      else count += 2;
    },
    quad(a, b, c, d, col) {
      flat(a, b, c, d);
      if (typeof col === 'string') ore.add(col);
    },
    tri(a, b, c) {
      flat(a, b, c);
    },
  };
  return {
    g: view as G,
    surface,
    ore,
    start(item?: Cover) {
      cover = item;
      count = reach = 0;
      min = Infinity;
      max = -Infinity;
    },
    bounds: () => ({ min, max, reach, count }),
  };
}

test('the working faces fit their colliders and the suspended gear clears all lanes', () => {
  const s = survey(),
    seen = new Set<string>();
  for (let seed = 1; seed <= 18; seed++) {
    const plan = planExpedition(seed, 1);
    for (const room of plan.rooms) {
      s.start();
      spans(s.g, room, plan);
      const rig = s.bounds();
      assert.ok(!rig.count || (rig.min > 4 && rig.max < room.h));
      let triangles = rig.count;
      for (const [i, item] of room.cover.entries()) {
        s.start(item);
        if (item.pier) {
          pier(s.g, item, room, plan, i);
          seen.add(plan.site + '/' + room.form);
        } else stores(s.g, item, room, plan.site, seed + i + room.id * 47, plan.variant);
        const { min, max, reach, count } = s.bounds();
        const edge = item.kind === 'table' ? 0.29 : 0.061;
        assert.ok(
          min > -0.04 && max <= item.h + edge && reach < 0.135,
          JSON.stringify({ seed, role: room.role, item, min, max, reach }),
        );
        triangles += count;
      }
      assert.ok(triangles < 5500, String(triangles));
    }
  }
  assert.equal(seen.size, 18);
});

test('the same partition carries the local equipment or its own mineral seam', () => {
  const plan = planExpedition(1, 1);
  const room = plan.rooms.find((r) => r.form === 'arcade')!;
  const column = room.cover[0]!;
  const draw = (role: 'drill' | 'ward') => {
    const s = survey();
    pier(s.g, column, { ...room, role }, plan, 0);
    return s.surface;
  };
  const medical = draw('ward'),
    tools = draw('drill');
  assert.ok(medical.has(wardCross()) && !medical.has(toolShadows()));
  assert.ok(tools.has(toolShadows()) && !tools.has(wardCross()));
  for (const seed of [2, 5, 8]) {
    const mine = planExpedition(seed, 1),
      s = survey();
    pier(s.g, column, room, mine, 0);
    assert.ok(s.ore.has(stone(mine.variant).vein));
  }
});
