import { courtSeats, departures, type Seat } from '../gpu/courtAnnex.ts';
import { courtFrustum } from '../gpu/courtFigures.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
import type { City } from '../gpu/raumData.ts';
import type { View } from '../gpu/raumPath.ts';
import { commanderName } from './commanderPlates.ts';
import type { CourtPresence } from './homecoming.ts';

type Player = { x: number; z: number; yaw: number };
type Roster = ReturnType<CourtPresence['roster']>;
type Seating = { name: string; kind: 'seat'; seat: Seat } | { name: string; kind: 'stand' };
type Visit = { name: string; kind: 'board' | 'memorial' } | { name: string; kind: 'inspect'; id: string };

function face({ x, z, yaw }: Player, a: number, b: number, range: number, aim: number) {
  const distance = Math.hypot(a - x, b - z);
  return distance < range && (a - x) * Math.sin(yaw) - (b - z) * Math.cos(yaw) > distance * aim;
}

// A seat changes the camera this frame. Check occupancy against the complete
// room roster before building the view, including guests outside the frame.
export function courtSeat(
  player: Player,
  sitting: Seat | undefined,
  others: Roster,
  self: string,
  sight: City['blocks'],
): Seating | undefined {
  if (sitting) return { name: 'Stand up', kind: 'stand' };
  const { x, z } = player;
  let seat: Seat | undefined,
    best = 2.3;
  for (const candidate of courtSeats) {
    const forwardX = Math.sin(candidate.yaw),
      forwardZ = -Math.cos(candidate.yaw);
    const range = Math.hypot(x - candidate.x, z - candidate.z);
    if (range >= best || !face(player, candidate.x - 0.42 * forwardX, candidate.z - 0.42 * forwardZ, 2.85, 0.55))
      continue;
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
  return seat ? { name: 'Sit down', kind: 'seat', seat } : undefined;
}

// Both the compass and Use follow the whole face of the panel, even at
// arm's length. Keep a player beside the end cap on the walking route.
export function departureFace({ x, z, yaw }: Player, view?: View) {
  const half = departures.width / 2;
  const offset = z - departures.z;
  if (Math.abs(x - departures.x) > half + 0.65 || Math.abs(offset) >= 4.5 || Math.abs(offset) < 0.5) return;
  const plane = departures.z + (Math.sign(offset) * departures.depth) / 2;
  // In third person the lens sits over the right shoulder. Either the
  // centre of the view or the commander's heading can point at the board.
  const slope = Math.tan(yaw);
  let hit = x + (z - plane) * slope;
  if (view && Math.abs(hit - departures.x) > half) hit = view.eye[0] + (view.eye[2] - plane) * slope;
  const aimed = offset * Math.cos(yaw) > 0 && Math.abs(hit - departures.x) <= half;
  return { x: aimed ? hit : departures.x, z: plane, aimed };
}

// The same visible rigs own inspections and nameplates. A commander under
// the reticle takes precedence over a fixture behind them.
export function courtUse(
  player: Player,
  visible: Roster,
  sight: City['blocks'],
  view: View,
  aspect: number,
): Visit | undefined {
  const { x, z } = player;
  let nearest: Visit | undefined;
  let best = 3.45;
  for (const peer of visible) {
    if (!peer.account || !face(player, peer.x, peer.z, best, 0.97) || courtObstructed(sight, x, z, peer.x, peer.z))
      continue;
    nearest = { name: 'Inspect ' + commanderName(peer.name), kind: 'inspect', id: '@' + peer.account };
    best = Math.hypot(x - peer.x, z - peer.z);
  }
  if (nearest) return nearest;
  const board = departureFace(player, view);
  if (
    board?.aimed &&
    courtFrustum(view, aspect)(board.x, departures.y, board.z, 0, departures.height / 2) &&
    !courtObstructed(sight, view.eye[0], view.eye[2], board.x, board.z)
  )
    return { name: 'Company departures', kind: 'board' };
  if (face(player, 0, 0, 6.65, 0.8) && courtFrustum(view, aspect)(0, 2.14, 0, 0, 2.14))
    return { name: 'Visit memorial', kind: 'memorial' };
  return undefined;
}
