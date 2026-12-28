// Play the return route through the same mission module used by the game.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missionFrom, type Mission } from '../../rules/mission.ts';
import { survey, groundFor } from './missionAt.ts';

const compiled = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
const sides = { ours: 'Dorset', theirs: 'Crimson', attacks: true, garrison: null } as const;
function deploy(at: string, level: number, x: number, z: number) {
  const made = survey({ at, level, kind: 'open', day: 20_000, won: 1, cause: { front: 0, sides } });
  const { land, orders } = groundFor(made, { x, z });
  const m = missionFrom(compiled);
  m.make(
    { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Dorset' },
    { assist: false, story: false, steady: true },
    1847,
  );
  m.deploy(land, orders);
  m.tick();
  return m;
}

function walk(m: Mission, x: number, z: number) {
  for (let i = 0; i < 300; i++) {
    const { p } = m.state()!;
    if (Math.hypot(x - p.x, z - p.z) < 0.14) return;
    m.tick({ look: [Math.atan2(x - p.x, p.z - z), 0], z: 1 });
  }
  assert.fail(`Could not reach test waypoint (${x}, ${z})`);
}

// Cross the western line and pass the north end of the convoy barricade.
const approach = [-633, -426.6] as const;
function sowerFen() {
  const m = deploy('juniper/sower-fen', 0, -616, -422);
  walk(m, ...approach);
  walk(m, -643, -426.85);
  const { p, returnToArea } = m.state()!;
  assert.ok(returnToArea && returnToArea.left > 4.8 && p.hp === 100);
  // A straight return heads southeast through the rail. The arrow must first steer northeast.
  assert.ok(returnToArea.bearing > 0 && returnToArea.bearing < Math.PI / 2);
  return m;
}

function followBearing(m: Mission) {
  for (let i = 0; i <= 600; i++) {
    const { p, dead, returnToArea } = m.state()!;
    assert.ok(!dead && p.hp > 0, 'The soldier died while sprinting along the return arrow');
    if (!returnToArea) return;
    m.tick({ look: [returnToArea.bearing, 0], z: 1, sprint: true });
  }
  assert.fail('The soldier never returned');
}

test('Sower Fen has a survivable way back when following the return arrow every tick', () => {
  followBearing(sowerFen());
});

test('Backtracking around the obstruction first gets the same soldier back unharmed', () => {
  const m = sowerFen();
  walk(m, ...approach);
  followBearing(m);
  assert.equal(m.state()!.p.hp, 100);
});

test('Lost Harbor allows two seconds of sprint beyond the eastern line on the clear lane', () => {
  const m = deploy('calyx/lost-harbor', 2, 1004, 144);
  let outside = 0;
  for (let i = 0; i < 410; i++) {
    const before = m.state()!.p.x;
    m.tick({ look: [Math.PI / 2, 0], z: 1, sprint: true });
    const { p, returnToArea } = m.state()!;
    if (!returnToArea) continue;
    outside++;
    assert.ok(p.x > before, `Hard stop at x=${p.x.toFixed(2)} with ${returnToArea.left.toFixed(2)}s left`);
    if (outside === 120) return;
  }
  assert.fail('The test route no longer crosses the boundary as expected');
});
