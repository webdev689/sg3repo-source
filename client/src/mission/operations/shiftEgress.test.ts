import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planExpedition } from './expeditionPlan.ts';
import { ports } from './shiftEgress.ts';
import { unsealed } from './expeditionPath.ts';
import { jamb, passageFace } from './shiftPassage.ts';
import { projectLight } from './shiftDaylight.ts';
import { elevation } from './shiftStrata.ts';
import { deck } from './shiftKit.ts';
import type { G } from '../render/g.ts';

test('paired stop bars agree with every lock and the return signs lead back without loops', () => {
  let trips = 0,
    changed = 0;
  for (let seed = 0; seed < 96; seed++) {
    const p = planExpedition(seed, seed % 5);
    const finish = p.rooms.find((r) => r.role === 'arrival')!;
    const prior = new Map<number, number>();
    for (const shortcut of [false, true]) {
      for (const phase of [0, 1, 2, 3]) {
        const locks = {
          powered: phase >= 1,
          recovered: phase >= 2,
          shortcut,
          exit: {
            ...p.exit,
            radius: 6,
            phase: phase === 3 ? ('arriving' as const) : ('ready' as const),
            span: 45,
            clock: 0,
          },
        };
        for (const r of p.rooms) {
          const ends = ports(p, r, locks);
          assert.deepEqual(ends.map((t) => t.side).sort(), [...r.opens].sort());
          for (const e of ends) {
            const h = p.halls.find((h) => (h.a === r.id && h.b === e.next) || (h.b === r.id && h.a === e.next))!;
            const d = p.doors.find((d) => d.x === h.x && d.z === h.z);
            assert.equal(e.closed, !!d && !unsealed(d, locks));
            assert.ok(!e.closed || !e.home);
          }
          if (!locks.recovered || r === finish) {
            assert.ok(!ends.some((t) => t.home));
            continue;
          }
          let at = r;
          const seen = new Set<number>();
          while (at.id !== finish.id) {
            // At a latch the switch replaces the onward direction until the door opens.
            if (!shortcut && at.role === 'release' && !ports(p, at, locks).some((t) => t.home)) {
              assert.ok(ports(p, at, { ...locks, shortcut: true }).some((t) => t.home && t.next === finish.id));
              break;
            }
            assert.ok(!seen.has(at.id));
            seen.add(at.id);
            const route = ports(p, at, locks).filter((t) => t.home);
            assert.equal(route.length, 1, seed + '/' + at.name);
            at = p.rooms[route[0]!.next]!;
          }
          if (phase === 3) continue;
          const n = ends.find((t) => t.home)?.next ?? -1;
          if (n === -1) assert.equal(r.role, 'release');
          if (shortcut && n !== prior.get(r.id)) changed++;
          prior.set(r.id, n);
          trips++;
        }
      }
    }
  }
  assert.ok(trips > 3000 && changed > 0);
});

test('level passages project through the glazed side only, always on the correct floor', () => {
  let count = 0,
    pockets = 0;
  for (let seed = 1; seed <= 45; seed++) {
    const p = planExpedition(seed, seed % 5);
    for (const [i, h] of p.halls.entries()) {
      const level = elevation(p, p.rooms[h.a]!.z);
      if (level !== elevation(p, p.rooms[h.b]!.z)) continue;
      const f = passageFace(h, p, i);
      if (f.chase) {
        pockets++;
        assert.equal(f.side, 0);
      }
      if (f.seal) assert.equal(f.side, 0);
      if (f.side) {
        const a = projectLight(p, -i - 1, jamb({} as G, h, f.side, level + deck), f.half);
        assert.ok(a.every(Number.isFinite));
        assert.ok(a[3]! > 2 && a[3]! < 5);
        assert.equal(a[1], level + deck);
        assert.ok(Math.abs(a[11]! / a[3]! - 0.55) < 0.001);
        assert.ok(Math.abs((h.z - a[2]!) * a[4]! - (h.x - a[0]!) * a[5]! - 3.17) < 0.001);
        count++;
      }
    }
  }
  assert.ok(count > 20 && pockets > 20);
});
