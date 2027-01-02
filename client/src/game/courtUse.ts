import { courtSeats, type Seat } from '../gpu/courtAnnex.ts';
import { terminals } from '../gpu/courtMonument.ts';
import { courtFrustum } from '../gpu/courtFigures.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
import type { City, ResidentFrame } from '../gpu/raumData.ts';
import { canAddress } from './courtResidents.ts';
import type { View } from '../gpu/raumPath.ts';
import { commanderName } from './commanderPlates.ts';
import { isPilotId } from '../platform/pilotGlyph.ts';
import type { CourtPresence } from './homecoming.ts';

type Player = { x: number; z: number; yaw: number };
type Roster = ReturnType<CourtPresence['roster']>;
type Seating = { name: string; kind: 'seat'; seat: Seat } | { name: string; kind: 'stand' };
type Visit = { name: string; kind: 'terminal' } | { name: string; kind: 'inspect'; id: string; ai?: boolean };

function face({ x, z, yaw }: Player, a: number, b: number, range: number, aim: number) {
  const distance = Math.hypot(a - x, b - z);
  return distance < range && (a - x) * Math.sin(yaw) - (b - z) * Math.cos(yaw) > distance * aim;
}

// Use the same sampled poses and wall cuts as the live crowd. A passerby
// crossing the sight line must never claim the counter's interaction.
export function residentInReach(player: Player, people: readonly ResidentFrame[], sight: City['blocks']) {
  let near: ResidentFrame['person'] | undefined;
  let best = Infinity;
  for (const { person, pose } of people) {
    if (!canAddress(person)) continue;
    const x = pose.x - player.x,
      z = pose.z - player.z;
    const distance = Math.hypot(x, z),
      aim = (Math.sin(player.yaw) * x - Math.cos(player.yaw) * z) / Math.max(0.001, distance);
    const score = distance * (1.4 - aim);
    if (distance < 3.9 && aim > 0.72 && score < best && !courtObstructed(sight, player.x, player.z, pose.x, pose.z)) {
      best = score;
      near = person;
    }
  }
  return near;
}

// A seat changes the camera this frame. Check occupancy against the complete
// room roster before building the view, including guests outside the frame.
export function courtSeat(
  player: Player,
  sitting: Seat | undefined,
  others: Roster,
  self: string,
  sight: City['blocks'],
  seats: readonly Seat[] = courtSeats,
): Seating | undefined {
  if (sitting) return { name: 'Stand up', kind: 'stand' };
  const { x, z } = player;
  let seat: Seat | undefined,
    best = 2.3;
  for (const candidate of seats) {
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

// Check the screen plane in the panel's local frame. The player or over-the-shoulder
// lens can aim the entire width. A terminal behind the visitor cannot steal Use.
export function terminalFace({ x, z, yaw }: Player, view?: View) {
  let best;
  let distance = Infinity;
  const lookX = Math.sin(yaw),
    lookZ = -Math.cos(yaw);
  for (const panel of terminals) {
    const { nx, nz, width } = panel;
    const depth = (x - panel.x) * nx + (z - panel.z) * nz;
    const across = (x - panel.x) * nz - (z - panel.z) * nx;
    if (depth < 0.16 || depth >= 3.5 || Math.abs(across) > width / 2 + 0.95) continue;
    const approach = -(lookX * nx + lookZ * nz);
    const hit = (a: number, b: number) => a * nz - b * nx + ((a * nx + b * nz) * (lookX * nz - lookZ * nx)) / approach;
    let offset = hit(x - panel.x, z - panel.z);
    if (view && Math.abs(offset) > width / 2) offset = hit(view.eye[0] - panel.x, view.eye[2] - panel.z);
    const aimed = approach > 0.12 && Math.abs(offset) <= width / 2;
    const range = Math.hypot(across, depth);
    if (best && (best.aimed !== aimed ? best.aimed : range >= distance)) continue;
    // Stay in front of the glass so the opaque sight slice doesn't hit the
    // terminal itself, including when looking across the bevel at arm's length.
    const along = aimed ? Math.max(-1, Math.min(1, offset)) : 0;
    best = { ...panel, x: panel.x + nz * along + nx * 0.045, z: panel.z - nx * along + nz * 0.045, aimed };
    distance = range;
  }
  return best;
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
    const isPilot = !peer.account && peer.id.startsWith('ai:') && isPilotId(peer.id.slice(3));
    const id = peer.account ? '@' + peer.account : isPilot ? peer.id : null;
    if (!id || !face(player, peer.x, peer.z, best, 0.97) || courtObstructed(sight, x, z, peer.x, peer.z)) continue;
    nearest = { name: 'Inspect ' + commanderName(peer.name), kind: 'inspect', id, ...(isPilot && { ai: true }) };
    best = Math.hypot(x - peer.x, z - peer.z);
  }
  if (nearest) return nearest;
  const screen = terminalFace(player, view);
  if (
    screen?.aimed &&
    courtFrustum(view, aspect)(screen.x, screen.y, screen.z, 0, screen.height / 2) &&
    !courtObstructed(sight, view.eye[0], view.eye[2], screen.x, screen.z)
  )
    return { name: 'Sol Memorial terminal', kind: 'terminal' };
  return undefined;
}
