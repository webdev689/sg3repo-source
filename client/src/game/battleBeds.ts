// Constant sources over the battlefield. Four loops at most, independent of unit count.
// HeldTrack fades a source out on leaving its range, on death or on leaving the operation.
import { cruiserAt, pressureOf, screenAt } from '../mission/operations/battleAir.ts';
import { sm } from '../mission/field/kit.ts';
import type { HeldSound } from '../platform/strikeSounds.ts';
import type { MissionState } from '../rules/mission.ts';
import { frontOf, type AirRun } from './airTrack.ts';
import { heardAt } from './strikeTrack.ts';

export function battleBeds(run: AirRun & Pick<MissionState, 'conquest'>): HeldSound[] {
  const { conquest: battle, p: ear } = run;
  if (!battle?.theater || battle.outcome || run.dead) return [];
  const { t, posts, theater, won } = battle;
  const front = run.world ? frontOf(run) : 0;
  const beds: HeldSound[] = [];
  const power = theater.event !== 5;
  const focus = posts[Math.floor(posts.length / 2)];
  if (focus && power && won === null) {
    // Blend the two cruisers into one low rumble. The broadside reaches us after
    // its flash. Under direct attack, keep the space open for the player's ear.
    let level = 0,
      bearing = 0;
    for (const side of [-1, 1]) {
      const ship = cruiserAt(t, side, theater.phase);
      const { far, pan } = heardAt(ear, focus.x + ship.x, focus.z + ship.z);
      const distance = Math.hypot(far, ship.y);
      const age = ship.salvo - distance / 343;
      const roll = sm(age * 8) * sm(1 - age / 2.8);
      const near = (0.43 + roll) / (1 + (distance / 220) ** 2);
      level += near;
      bearing += pan * near;
    }
    const pressure = pressureOf(battle);
    const duck = battle.hunted ? 0.58 : 1;
    beds.push({
      id: 'fleet',
      voice: 'vessel.drive',
      bus: 'ambience',
      gain: Math.min(0.24, level * (0.12 + pressure * 0.08)) * duck,
      rate: 0.74 + pressure * 0.22,
      pan: (0.51 * bearing) / level,
      cut: 510 - 220 * front + level * 155,
    });
    // The lead crosses at 112 m/s. Its pitch dips and its high end rolls away
    // behind the listener. Account for altitude even directly underneath.
    const lead = screenAt(t);
    const x = focus.x + lead.x;
    const { far, pan } = heardAt(ear, x, focus.z + lead.z);
    const range = Math.hypot(far, lead.y);
    if (range < 430) {
      const closing = (lead.side * (ear.x - x)) / range;
      const near = sm((430 - range) / 250) / (1 + (range / 128) ** 2);
      beds.push({
        id: 'escort',
        voice: 'vessel.drive',
        bus: 'ambience',
        gain: near * 0.45 * duck,
        pan: (0.86 * pan * far) / range,
        rate: 1.94 / (1 - 0.31 * closing),
        cut: 790 + near * (4200 - 1400 * front) + 250 * closing,
      });
    }
  }

  // Sum weighted bearings rather than switching hard between nearby wrecks.
  let heat = 0,
    smoke = 0,
    motor = 0,
    hum = 0;
  const add = (x: number, z: number, burning: boolean, amount: number) => {
    const { far, pan } = heardAt(ear, x, z);
    if (far > 76) return;
    const near = (amount * sm((76 - far) / 26)) / (1 + (far / (burning ? 14 : 10)) ** 2);
    const bearing = pan * Math.min(0.82, far / 6);
    if (burning) {
      heat += near;
      smoke += near * bearing;
    } else {
      motor += near;
      hum += near * bearing;
    }
  };
  for (const [i, post] of posts.entries()) {
    const burning = !!(theater.damaged & (1 << i));
    const offline = !power || (theater.event === 8 && theater.roles[i] === 3 && post.holder === 'theirs');
    if (burning || !offline) add(post.x, post.z, burning, burning ? 0.78 : 1);
  }
  for (const asset of battle.combined?.assets ?? [])
    if (asset.kind === 'smoke') add(asset.x, asset.z, true, sm(asset.eta / 3));
  if (theater.event === 2 && t >= theater.started + 10) add(theater.x, theater.z, true, 2);
  if (heat > 0.009)
    beds.push({
      id: 'fieldFire',
      voice: 'fire.ground',
      bus: 'ambience',
      gain: (0.51 * heat) / (1 + heat),
      pan: smoke / heat,
      rate: 0.84,
      cut: 980 + (6900 - 2100 * front) * Math.min(1, heat),
    });
  if (motor > 0.009)
    beds.push({
      id: 'relay',
      voice: 'machine.run',
      bus: 'ambience',
      gain: (0.26 * motor) / (1 + motor),
      pan: hum / motor,
      rate: 0.68,
      cut: 780 + 2200 * Math.min(1, motor),
    });
  return beds;
}
