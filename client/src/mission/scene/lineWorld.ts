// What a garrison shares with the conquest painter. Marks are sprites tested against scene depth, so a wall
// obscures a casualty as it does the soldier. Only the radio and the wrist know about distant sections.
import { sideInk } from '../../platform/postMark.ts';
import type { FieldFront } from '../../rules/operation.ts';
import { airframe } from '../field/strike.ts';
import { wisp } from '../field/paint.ts';
import { heading } from '../ordnance/kit.ts';
import { placed } from '../ordnance/jet.ts';
import { shining } from '../operations/siteKit.ts';
import { drawCrossfire } from '../hostiles/crossfire.ts';
import { battleView } from './conquestEffects.ts';
import { perimeter } from './conquestFire.ts';
import { allies, marked } from './conquestWorld.ts';
import { coverRadius, distressAt, reported } from './lineHud.ts';
import { gold, red, white } from './draw.ts';
import { g, near, prefs, run } from './frame.ts';
import { boots, relief } from './level.ts';
import { groundRing } from './missionParts.ts';
import { clamp, sin } from './shared.ts';
import { floorStamp } from './smoke.ts';

export const waiting = (front: FieldFront<unknown>, id: number) =>
  front.sites.some((site) => site.state === 'open' && site.kind === 'rescue' && site.actor === id);

function signal(aid: boolean) {
  return floorStamp(aid ? 'field-aid' : 'field-data', 17, 17, (pen) => {
    pen.fillStyle = '#071522';
    pen.fillRect(0, 0, 17, 17);
    pen.fillStyle = gold;
    pen.fillRect(1, 1, 15, 15);
    pen.fillStyle = '#071522';
    pen.fillRect(2, 2, 13, 13);
    pen.fillStyle = white;
    if (aid) {
      pen.fillRect(7, 3, 3, 11);
      pen.fillRect(3, 7, 11, 3);
    } else {
      for (let n = 0; n < 3; n++) pen.fillRect(4, 5 + 3 * n, n === 2 ? 6 : 9, 2);
    }
  });
}

function recorder(x: number, y: number, z: number, t: number) {
  g.box(x, y, z, 0.68, 0.4, 0.45, '#c2653d');
  for (const side of [-1, 1]) g.box(x + side * 0.24, y, z, 0.07, 0.44, 0.48, '#343b3d');
  g.box(x, y + 0.22, z, 0.21, 0.06, 0.13, shining(0xffd67c));
  g.glow(x, y + 0.24, z, 0.67, gold, prefs.steady ? 0.48 : 0.55 + 0.18 * sin(t * 6));
}

export function drawLine(front: FieldFront) {
  const { strike, sites, friends } = front;
  allies(front, (id) => waiting(front, id));
  drawCrossfire(g, run, prefs.steady);
  const see = battleView(g);
  if (front.flight) {
    const { x, y, z, yaw, broken } = front.flight;
    if (see([x, y, z], 22, 510)) {
      if (broken) recorder(x, y, z, front.t);
      else {
        const p = placed({
          at: [x, y, z],
          axes: heading([sin(yaw), -0.08, -Math.cos(yaw)], prefs.steady ? 0.16 : 0.3 + 0.14 * sin(front.t * 3)),
        });
        airframe(g, p);
        g.glow(...p(2.51, 0.16, -5.7), 3.1, '#f38240', prefs.steady ? 0.65 : 1.15);
        for (let i = 0; i < 7; i++)
          g.sprite(wisp(4), ...p(2.51, 0.18 + i * 0.25, -6.1 - i * 2.5), 2.4 + i * 0.88, 2.4 + i * 0.7);
      }
    }
  }
  if (strike && see([strike.x, relief(strike.x, strike.z), strike.z], strike.radius + 8)) {
    perimeter(g, { ...strike, side: 'ours', progress: clamp(1 - strike.left / 4.5) }, relief, prefs.steady);
  }
  for (const car of run.vehicles ?? []) {
    if (car.side !== front.ours || car.wrecked !== null || run.ride?.id === car.id || !see([car.x, car.y, car.z], 7))
      continue;
    const high = car.frame === 'mastiff' ? 5.8 : car.frame === 'meerkat' ? 5.2 : 3.4;
    marked(car.x, car.y + high, car.z, 1.6);
  }
  if (front.phase === 'evac') return;
  for (const site of sites) {
    if (!reported(site)) continue;
    const { x, z, kind, state, actor, alarm, contested } = site;
    const radius = coverRadius(site);
    const call = distressAt(front.distress, site);
    if (call && near(x, z) < 52) {
      const urgent = call.left < 10,
        y = relief(x, z) + 0.28,
        pulse = prefs.steady ? 0.45 : 0.5 + 0.2 * sin(front.t * (urgent ? 6 : 3));
      if (see([x, y, z], 5)) {
        g.glow(x, y, z, 2.2, urgent ? red : gold, pulse);
        if (radius) groundRing(x, z, radius + 0.4, urgent ? red : gold, true, 0.055);
      }
    }
    if (radius && state === 'open' && near(x, z) <= radius + 6) {
      // A stalled vehicle can roll down a grade. Draw its current perimeter without caching old positions.
      groundRing(x, z, radius, contested ? red : alarm ? gold : sideInk.ours, true);
    }
    if (state === 'moving') {
      const pad = (run.sortie ?? run.hold)?.exit;
      if (pad?.phase === 'locked' && near(pad.x, pad.z) < 48) groundRing(pad.x, pad.z, 7, sideInk.ours, true);
    }
    if (state !== 'open' || (kind !== 'rescue' && kind !== 'intel')) continue;
    const body = friends.find(({ id }) => id === actor),
      y = (body ? boots(body) : relief(x, z)) + 1.03;
    if (!see([x, y, z], 1, 54)) continue;
    if (site.recorder) recorder(x, relief(x, z) + 0.22, z, front.t);
    const size = clamp(near(x, z) * 0.031, 0.18, 1.42);
    g.sprite(signal(kind === 'rescue'), x, y, z, size, size);
    const pulse = prefs.steady ? 0.3 : 0.44 + 0.21 * sin(front.t * 3);
    g.glow(x, y - 0.61, z, 0.74, gold, pulse);
  }
}
