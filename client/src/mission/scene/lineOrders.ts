// The wrist shows an actual assignment, movement to its station and the soldier's current field of view.
// Task labels take the remaining space after objectives. A live sighting never exposes an enemy's coordinates.
import type { FieldFront, PatrolDuty } from '../../rules/operation.ts';
import { sideInk } from '../../platform/postMark.ts';
import { gold, rect, text } from './draw.ts';
import type { fieldLabels } from './fieldLabels.ts';
import { ctx } from './frame.ts';
import type { view } from './shipPlan.ts';

const names: Record<PatrolDuty['order'], string> = {
  sentry: 'SENTRY',
  flank: 'FLANK',
  rear: 'REAR GUARD',
  respond: 'RESPOND',
  search: 'SEARCH',
  rally: 'LOOKOUT',
  guide: 'TO PAD',
  escort: 'ESCORT',
  regroup: 'REGROUP',
  spot: 'SPOTTER',
  cover: 'PAD COVER',
  withdraw: 'FALL BACK',
};

type Position = { readonly x: number; readonly z: number };
type Member = Position & { readonly id: number; readonly hp: number; readonly t: number };

function alive(actor: unknown): actor is Member {
  return (
    !!actor &&
    typeof actor === 'object' &&
    'id' in actor &&
    typeof actor.id === 'number' &&
    'hp' in actor &&
    typeof actor.hp === 'number' &&
    actor.hp > 0 &&
    't' in actor &&
    typeof actor.t === 'number' &&
    actor.t >= 0 &&
    'x' in actor &&
    typeof actor.x === 'number' &&
    'z' in actor &&
    typeof actor.z === 'number'
  );
}

const direction = (yaw: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((4 * yaw) / Math.PI) & 7];

export function nearbyDuty(front: FieldFront<unknown>, at: Position) {
  if (!front.duties?.length) return;
  let best = 12;
  let closest;
  for (const actor of front.friends) {
    if (!alive(actor)) continue;
    const distance = Math.hypot(actor.x - at.x, actor.z - at.z);
    if (distance >= best) continue;
    const duty = front.duties.find((item) => item.id === actor.id);
    if (!duty) continue;
    const moving = duty.moving ?? Math.hypot(actor.x - duty.to[0], actor.z - duty.to[1]) > 2;
    const action = duty.contact ? 'CONTACT' : moving ? 'MOVING' : 'WATCH';
    best = distance;
    closest = {
      label: names[duty.order],
      activity: action + ' · ' + direction(duty.bearing),
      contact: !!duty.contact,
    };
  }
  return closest;
}

export function patrolOrders(
  front: FieldFront,
  project: ReturnType<typeof view>,
  place: ReturnType<typeof fieldLabels>['place'],
) {
  if (project.scale <= 1 || !front.duties?.length) return;
  const { across, down } = project;
  for (const { id, order, bearing, to, moving, contact } of front.duties) {
    const man = front.friends.find((actor) => actor.id === id);
    if (!man || man.hp <= 0 || man.t < 0) continue;
    const x = across(man.x),
      y = down(man.z);
    const ink = contact ? gold : sideInk.ours;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    if (moving !== false && Math.hypot(man.x - to[0], man.z - to[1]) > 2) {
      ctx.beginPath();
      ctx.setLineDash([2, 4]);
      ctx.moveTo(x, y);
      ctx.lineTo(across(to[0]), down(to[1]));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const yaw = bearing - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, contact ? 16 : 11, yaw - 0.44, yaw + 0.44);
    ctx.closePath();
    ctx.globalAlpha = contact ? 0.6 : 0.32;
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.restore();
    const slot = place(x, y, x >= across(project.cx) ? 1 : -1, true);
    if (slot?.middle === undefined) continue;
    const { middle, v } = slot;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(middle, v + 14);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.65;
    ctx.stroke();
    rect(middle - 30, v + 8, 60, 13, '#06121ed9');
    text(names[order], middle, v + 18, 9, ink, 'center', 'Space');
  }
}
