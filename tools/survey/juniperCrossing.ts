import { fieldStop } from './fieldStops.ts';
import { skirmish, type Player } from './skirmish.ts';
import { clearRoute } from './skirmishContact.ts';
import { patrol } from './skirmishPatrol.ts';
import { drawConvoy } from './convoy.ts';
import { afterFire } from './afterFire.ts';
import { roadAxes, substation, canopy } from './substation.ts';
import { operationScene } from '../../client/src/mission/operations/scene.ts';
import { surfacePass } from '../../client/src/mission/render/roadFilm.ts';
import type { FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';
import type { Deployment } from '../../client/src/mission/operations/deployments.ts';
import type { Camera, FieldG } from '../../client/src/mission/render/g.ts';
import type { Draw } from './messages.ts';
import type { fieldRifle } from './fieldRifle.ts';

export interface Control {
  tick: number;
  manual: boolean;
  dx: number;
  dz: number;
  yaw: number;
  pitch: number;
  fire: boolean;
}
const clip = (v: number, l = 0, h = 1) => Math.max(l, Math.min(v, h));
export function crossingWeather(t: number) {
  const k = clip((t - 32) / 32);
  return 0.84 - 0.835 * k * k * (3 - 2 * k);
}

export function crossing(
  site: Deployment,
  damage: FieldDamage,
  mission: WebAssembly.Module,
  planting: Parameters<typeof operationScene>[1],
) {
  const start = fieldStop(site, 'junction');
  const a = roadAxes(start, damage.grade);
  const sim = skirmish(111, a.ground, mission);
  const paint = operationScene(site, planting, damage, [a.anchor(12, 25)], { woodland: 218, overhead: canopy(a) });
  const fx = afterFire(a, damage);
  const dt = 1 / 60;
  let player: Player = { x: 0, z: 0, y: a.ground(0, 0) + 1.61, yaw: 0, pitch: -0.044, fire: false };
  let count = 0,
    traveled = 0,
    lastFire = -1,
    stride = 0;
  function move(input: Control): Player {
    const { yaw, pitch, dx, dz } = input;
    const k = (4.3 * dt) / Math.max(1, Math.hypot(dx, dz));
    const { x, z } = clearRoute(
      {
        x: player.x + k * (dx * Math.cos(yaw) + dz * Math.sin(yaw)),
        z: player.z + k * (dz * Math.cos(yaw) - dx * Math.sin(yaw)),
      },
      sim.units,
    );
    return { x, z, y: a.ground(x, z) + 1.61, yaw, pitch: clip(pitch, -1.2, 1.2), fire: input.fire };
  }
  function render(
    input: Control,
    ask: Draw,
    pen: FieldG,
    rifle: Awaited<ReturnType<typeof fieldRifle>>,
    tier: 0 | 1 | 2,
  ) {
    let shot = false;
    while (count < input.tick && !sim.dead) {
      const prev = player;
      player = input.manual ? move(input) : patrol(sim, dt);
      const before = sim.fired;
      sim.step(dt, player);
      count++;
      if (sim.fired > before) {
        lastFire = count * dt;
        shot = true;
      }
      const gap = Math.hypot(player.x - prev.x, player.z - prev.z);
      traveled += Math.min(gap, 0.16);
      stride += (clip((gap * 60) / 3.6) - stride) * 0.14;
      fx.advance(sim, player, count * dt);
    }
    const t = count * dt,
      rain = crossingWeather(t),
      wet = Math.max(rain, pen.cam?.atmosphere?.weather?.residue ?? 0);
    const { x, z, y, yaw, pitch } = player;
    const bob = traveled * 4.42;
    const eye: Camera = {
      ...a.anchor(x, z),
      y: y + (ask.steady ? 0 : Math.sin(2 * bob) * 0.018 * stride),
      yaw: start.yaw + yaw,
      pitch,
      roll: ask.steady ? 0 : Math.sin(bob) * 0.0026 * stride,
      fov: 1.075,
    };
    const pose = {
      ...ask,
      gun: sim.down <= 0,
      walk: true,
      fieldTime: t,
      hour: 17.67,
      hit: shot ? { kind: 'shot' as const, aim: [0.5, 0.5] as [number, number] } : undefined,
      magazine: { ammo: sim.ammo, reload: sim.reload, age: t - lastFire },
    };
    const sight = {
      ...rifle.frame(pose, eye, {
        driving: false,
        bob,
        walk: stride,
        sprint: false,
        travel: {
          kind: 'ground',
          height: y - 1.61,
          tick: count,
          armed: true,
          impact: 0,
          crouch: 0,
          low: false,
          ledge: 0,
          charge: 0,
        },
      }),
      visualTier: tier,
    };
    const enabled = surfacePass;
    paint(
      pen,
      sight,
      t + 20,
      rain,
      -1,
      false,
      t,
      ask.steady,
      (g) => {
        substation(g, a, sim.power, fx.elapsed(t), t, ask.steady);
        drawConvoy(g, sim, start, damage.grade, ask.steady, wet, enabled);
        fx.draw(g, sim, t, rain, ask.steady, enabled);
        if (t - lastFire < 0.088 && !ask.steady) {
          const p = a.point(x + Math.sin(yaw) * 0.85, z + Math.cos(yaw) * 0.85, y - 0.19);
          g.light(...p, 0xffbd62, 1.08 * (1 - (t - lastFire) / 0.088), 5.6, 'player');
        }
      },
      false,
    );
    rifle.paint(pen, pose);
    const sound: [number, 'blast' | 'rifle' | 'panther' | 'meerkat', number, number][] = [];
    for (const event of sim.impacts) {
      if (event.age <= 0.13 && (event.kind === 'blast' || event.kind === 'wreck'))
        sound.push([sim.time - event.age, 'blast', event.x, event.z]);
    }
    for (const u of sim.units)
      if (u.kind !== 'rifle' && sim.time - u.fired < 0.13) sound.push([u.fired, u.kind, u.x, u.z]);
    for (const u of sim.units)
      if (u.kind === 'rifle' && sim.time - u.fired < 0.13) sound.push([u.fired, u.kind, u.x, u.z]);
    return {
      sound,
      cam: eye,
      time: t,
      x,
      z,
      yaw,
      pitch,
      ammo: sim.ammo,
      down: sim.down,
      dead: sim.dead,
      hp: sim.hp,
      injury: sim.hurt < 0 ? 3 : t - sim.hurt,
      reload: sim.reload,
      shots: sim.fired,
      kills: sim.kills,
      hits: sim.hits,
      power: sim.power,
      rain,
      units: sim.units.length,
      explosions: sim.impacts.filter((h) => h.kind === 'blast' || h.kind === 'wreck').length,
      wrecks: sim.units.filter((h) => h.hp <= 0 && h.kind !== 'rifle').length,
      armour: sim.units.filter((h) => h.kind !== 'rifle').length,
      vehicles: sim.units
        .filter((h) => h.kind !== 'rifle')
        .map((h) => [h.kind, h.team, h.x, h.z, h.hp, h.speed] as const),
      firing: sim.units.filter((h) => h.flash > 0).length,
    };
  }
  return render;
}
export type Contact = ReturnType<ReturnType<typeof crossing>>;
