import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import { deck, planExpedition, wall } from './expeditionPlan.ts';
import { structure } from './expeditionGround.ts';
import { directions, walkDistance } from './expeditionPath.ts';
import { ports } from './shiftEgress.ts';
import { watch } from './shiftLookthrough.ts';
import { discovered, serviceChart, serviceWall } from './shiftService.ts';
import { elevation } from './shiftStrata.ts';
import { sightlines } from './shiftView.ts';

const idle: ExpeditionState = {
  t: 0,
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

test('a service cut shortens an existing route only once its mouth is found, with no change to the physical passage', () => {
  let cuts = 0;
  for (let seed = 19; seed < 83; seed++) {
    const p = planExpedition(seed, 1);
    const h = p.halls.find((link) => link.service);
    if (!h) continue;
    cuts++;
    assert.ok(!h.exterior && !p.doors.some((d) => d.x === h.x && d.z === h.z));
    const a = p.rooms[h.a]!,
      b = p.rooms[h.b]!;
    const path = directions(p);
    const distance = () => walkDistance(a, b, path(a, b, idle), true);
    const port = () => ports(p, a, idle).find((e) => e.next === b.id)!;
    const shell = structure(p);
    assert.equal(shell.filter((c) => serviceWall(h, c)).length, 2);
    const chart = serviceChart(h, shell, wall);
    assert.ok(!chart.some((c) => serviceWall(h, c)));
    const before = distance();
    assert.ok(Number.isFinite(before) && port().hidden && !port().home);
    const from = { x: h.x - (h.alongX ? h.w / 2 : 0), z: h.z - (h.alongX ? 0 : h.d / 2) };
    assert.ok(!discovered(h, { x: from.x - (h.alongX ? 6 : 0), z: from.z - (h.alongX ? 0 : 6) }));
    assert.ok(discovered(h, from) && discovered(h));
    assert.ok(!port().hidden && !port().closed);
    assert.equal(distance(), Math.hypot(a.x - b.x, a.z - b.z));
    assert.ok(distance() < before);
    assert.ok(!discovered(planExpedition(seed, 1).halls.find((link) => link.service)!));
    const checkMouth = (x: number, z: number) => {
      const covers = (c: (typeof shell)[number]) => Math.abs(c.x - x) < c.w / 2 && Math.abs(c.z - z) < c.d / 2;
      assert.equal(chart.filter(covers).length, 1);
      assert.ok(!shell.some(covers));
    };
    // The paper chart covers each mouth. The real opening stays clear across all six metres.
    for (const side of [-1, 1]) {
      for (const offset of [-2.95, 0, 2.95]) {
        checkMouth(h.x + (h.alongX ? (side * h.w) / 2 : offset), h.z + (h.alongX ? offset : (side * h.d) / 2));
      }
    }
  }
  assert.ok(cuts > 10);
});

test('a flat or sloped inspection well admits both sightlines but neither walkers nor rounds', () => {
  const sites = new Set<string>();
  let slopes = 0;
  for (const seed of [1, 5, 15, 92, 178, 231, 269]) {
    const p = planExpedition(seed, 1);
    const well = watch(p);
    assert.ok(well);
    sites.add(p.site);
    if (well.rise) slopes++;
    const shell = structure(p);
    for (const s of [-1, 1]) {
      const from = p.rooms[s === -1 ? well.a : well.b]!;
      const to = p.rooms[s === -1 ? well.b : well.a]!;
      const x = well.x + (well.alongX ? (s * well.w) / 2 : 0);
      const z = well.z + (well.alongX ? 0 : (s * well.d) / 2);
      assert.ok(shell.some((c) => c.kind === 'shell' && Math.abs(c.x - x) < c.w / 2 && Math.abs(c.z - z) < c.d / 2));
      assert.ok(!from.opens.includes(s === -1 ? well.near : well.far));
      const y = deck + elevation(p, from.z) + 1.62;
      const visible = sightlines({ x: from.x, y, z: from.z, yaw: 0, pitch: 0 }, p, idle);
      assert.ok(visible.rooms.has(to.id));
    }
  }
  assert.equal(sites.size, 3);
  assert.ok(slopes >= 3);
});

test('wide docks move complete columns with their landings, keep all four piers and leave the deployment lane in place', () => {
  const sites = new Set<string>();
  for (const seed of [30, 65, 70]) {
    const p = planExpedition(seed, 1);
    const dock = p.rooms.find((r) => r.form === 'court')!;
    sites.add(p.site);
    assert.equal(dock.w, 56);
    assert.equal(dock.h, 28);
    assert.equal(dock.cover.filter((c) => c.pier && c.h === dock.h).length, 4);
    for (const room of p.rooms) {
      for (const part of [...room.cover, ...(room.crossing?.pads ?? [])]) {
        assert.ok(Math.abs(part.x - room.x) + part.w / 2 <= room.w / 2);
        assert.ok(Math.abs(part.z - room.z) + part.d / 2 <= room.d / 2);
      }
      for (const other of p.rooms) {
        if (other === room || other.z !== room.z) continue;
        assert.ok(Math.abs(other.x - room.x) >= (room.w + other.w) / 2 + 4);
      }
    }
    const h = p.halls.find((link) => link.exterior)!;
    assert.ok((h.alongX ? h.w : h.d) >= 4);
  }
  assert.equal(sites.size, 3);
});
