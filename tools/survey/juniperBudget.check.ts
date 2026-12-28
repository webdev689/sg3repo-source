// Compare the same hulls at the same moments. Use the original mounts to count repeated
// track shoes, wheels and turrets. These are model triangles before individual part culling,
// not fragment counts, draw calls or an estimate of frame rate.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePanther, type Drawer } from '../../client/src/mission/field/pantherRig.ts';
import { decodeMeerkat, mountMeerkat } from '../../client/src/mission/field/meerkatRig.ts';
import { mountPanther } from '../../client/src/mission/vehicles/pantherMount.ts';
import { distanceRig } from '../../client/src/mission/vehicles/vehicleLod.ts';
import { SCALE } from '../../client/src/mission/field/meerkatGauge.ts';
import { basis, project } from '../../client/src/mission/render/geometry.ts';
import type { Picture, G } from '../../client/src/mission/render/g.ts';
import { battleView } from '../../client/src/mission/scene/conquestEffects.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/surveyRegion.ts';
import { distantHull } from './convoy.ts';
import { skirmish } from './skirmish.ts';
import { patrol } from './skirmishPatrol.ts';
import { fieldStop } from './fieldStops.ts';
import { roadAxes } from './substation.ts';
import type { Assets } from './messages.ts';

test('count the mounted armour in the same 5400 patrol ticks', () => {
  const src = readFileSync(process.env['JUNIPER_HTML'] ?? 'target/juniper.html', 'utf8');
  const a = JSON.parse(src.split('const ASSETS=')[1]!.split(',WORKER=')[0]!) as Assets;
  const unpack = (data: string) => Uint8Array.from(Buffer.from(data, 'base64'));
  const module = new WebAssembly.Module(unpack(a.mission));
  const texture = {} as Picture;
  const panther = decodePanther(unpack(a.panther).buffer, texture);
  const meerkat = decodeMeerkat(unpack(a.meerkat!).buffer, texture);
  function count(low: boolean) {
    let n = 0;
    const g: Drawer = {
      quad() {},
      model(m) {
        n += m.vertices.length / 24;
      },
    };
    const dummy = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, tint: [1, 1, 1] as const };
    mountPanther(
      g,
      low ? distanceRig(panther, 0.14) : panther,
      { ...dummy, sag: 0, loose: false, gunPitch: 0, gunYaw: 0 },
      () => ({ x: 0, z: 0, travel: 0, steer: 0 }),
      () => 0,
    );
    const wheels = n;
    n = 0;
    mountMeerkat(g, low ? distanceRig(meerkat, 0.14 / SCALE) : meerkat, {
      ...dummy,
      left: 0,
      right: 0,
      gun: 0,
      turret: 0,
      kick: 0,
      arms: 'cannon',
    });
    return { panther: wheels, meerkat: n };
  }
  const full = count(false),
    far = count(true);
  assert.ok(far.panther < full.panther && far.meerkat < full.meerkat);
  const region = generateRegion(provinces[7], 7321, 'Timberline', 1024);
  const axes = roadAxes(fieldStop(region, 'junction'), region.height);
  const sim = skirmish(111, axes.ground, module);
  const sum = [0, 0, 0];
  let total = 0,
    near = 0,
    passes = 0;
  const shooting = new Set<string>();
  for (let i = 1; i <= 5400; i++) {
    const p = patrol(sim, 1 / 60);
    sim.step(1 / 60, p);
    const cam = { ...axes.anchor(p.x, p.z), y: p.y, yaw: axes.origin.yaw + p.yaw, pitch: p.pitch, fov: 1.075 };
    const view = battleView({ cam } as G),
      b = basis(cam);
    for (const u of sim.units) {
      if (u.fired >= 0) shooting.add(u.kind + '-' + u.team);
      if (u.kind === 'rifle') continue;
      const pos = axes.point(u.x, u.z);
      if (!view(pos, u.death >= 0 ? 15 : 13, 220)) continue;
      const d = Math.hypot(pos[0] - cam.x, pos[2] - cam.z);
      const scale = project(cam, b, ...pos).k;
      const cost = full[u.kind];
      total += cost;
      passes++;
      if (d <= 18) near++;
      for (const tier of [0, 1, 2] as const) {
        const distant = distantHull(d, scale, tier);
        if (d <= 18) assert.equal(distant, false);
        sum[tier] = sum[tier]! + (distant ? far[u.kind] : cost);
      }
    }
  }
  console.log(
    JSON.stringify({
      full,
      far,
      near,
      passes,
      total,
      sum,
      percent: sum.map((v) => +((1 - v / total) * 100).toFixed(2)),
      shots: sim.fired,
      shooting: [...shooting],
      kills: sim.kills,
      seconds: sim.time,
      grid: sim.power,
      dead: sim.dead,
    }),
  );
  assert.ok(total > 0 && near > 0 && sum[0]! <= sum[1]! && sum[1]! <= sum[2]! && sum[1]! < total);
  assert.ok(Math.abs(sim.time - 90) < 0.001);
});
