import { courtSeats, departures, type Seat } from '../gpu/courtAnnex.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
import type { City } from '../gpu/raumData.ts';
import type { CourtPresence } from './homecoming.ts';

type Use =
  | { name: string; kind: 'seat'; seat: Seat }
  | { name: string; kind: 'board' | 'memorial' | 'stand' }
  | { name: string; kind: 'inspect'; id: string };
type Player = { x: number; z: number; yaw: number };
export function courtUse(
  player: Player,
  sitting: Seat | undefined,
  others: ReturnType<CourtPresence['roster']>,
  self: string,
  sight: City['blocks'],
): Use | undefined {
  if (sitting) return { name: 'Stand up', kind: 'stand' };
  const { x, z, yaw } = player;
  const face = (a: number, b: number, range: number, aim: number) => {
    const distance = Math.hypot(a - x, b - z);
    return distance < range && (a - x) * Math.sin(yaw) - (b - z) * Math.cos(yaw) > distance * aim;
  };
  if (face(0, 0, 6.65, 0.8)) return { name: 'Visit memorial', kind: 'memorial' };
  // Up close a player facing either end may have the centre outside the view.
  const across = Math.abs(x - departures.x);
  if (
    across < departures.width / 2 + 0.65 &&
    (z - departures.z) * Math.cos(yaw) > 0 &&
    (face(departures.x, departures.z, 4.5, 0.84) ||
      (across <= departures.width / 2 && face(x, departures.z, 4.5, 0.84)))
  )
    return { name: 'Company departures', kind: 'board' };
  let seat: Seat | undefined,
    best = 2.3;
  for (const candidate of courtSeats) {
    const forwardX = Math.sin(candidate.yaw),
      forwardZ = -Math.cos(candidate.yaw);
    const range = Math.hypot(x - candidate.x, z - candidate.z);
    if (range >= best || !face(candidate.x - 0.42 * forwardX, candidate.z - 0.42 * forwardZ, 2.85, 0.55)) continue;
    if (
      (x - candidate.x) * forwardX + (z - candidate.z) * forwardZ < -0.15 ||
      courtObstructed(sight, x, z, candidate.x, candidate.z)
    )
      continue;
    if (others.some((peer) => peer.id !== self && Math.hypot(candidate.x - peer.x, candidate.z - peer.z) < 0.72))
      continue;
    seat = candidate;
    best = range;
  }
  if (seat) return { name: 'Sit down', kind: 'seat', seat };
  let nearest: Use | undefined;
  best = 3.45;
  for (const peer of others) {
    const { id, account } = peer;
    if (id === self || !account || !face(peer.x, peer.z, best, 0.97) || courtObstructed(sight, x, z, peer.x, peer.z))
      continue;
    nearest = { name: 'Inspect ' + peer.name, kind: 'inspect', id: '@' + account };
    best = Math.hypot(x - peer.x, z - peer.z);
  }
  return nearest;
}
