// Bearings and prompts use the same glass and reach as the live stations.
import { BRIDGE_MOUTH, BRIDGE_Z, CHART_GLASS } from '../platform/vessel.ts';
import { deckSection } from '../mission/keel/sections.ts';
import { consoleWall } from './crewConsole.ts';
import type { Commander } from './deckStation.ts';
import { atTable } from './galaxyTable.ts';
import { operationsWall } from './operations.ts';
import { atWall } from './wallStation.ts';
import { nearestPad, onPad } from './transmatPads.ts';

export type WatchStation = 'crew' | 'operations' | 'table';
export type DeckGuide = WatchStation | 'glass' | 'pads' | null;

export function deckBearing(actor: Commander, guide: NonNullable<DeckGuide>) {
  const mark = (name: string, ready: boolean, target: { x: number; z: number }, to = target) => ({
    name,
    ready,
    to,
    distance: Math.hypot(actor.x - target.x, actor.z - target.z),
  });
  if (guide === 'pads') return mark('TRANSMAT', onPad(actor), nearestPad(actor));
  const glass = { x: 0, z: BRIDGE_Z };
  if (guide === 'glass') return mark('GALAXY MAP', atTable(actor), glass);
  const bay = deckSection(actor.z);
  const table = guide === 'table';
  const wall = guide === 'crew' ? consoleWall : operationsWall;
  const ready = table ? atTable(actor) : atWall(wall, actor);
  const name = table ? 'GALAXY MAP' : guide === 'crew' ? 'CREW' : 'OPERATIONS';
  const target = table ? glass : wall.station;
  let to = target;
  // Walk the shorter arc around the circular plinth before aiming at the table or passage.
  // The commander's collision radius keeps their centre at least 1.91 m from the axis.
  const depth = actor.z - BRIDGE_Z;
  if (bay === 'Command bay' && (depth < CHART_GLASS.halfDepth || Math.abs(actor.x) > CHART_GLASS.halfWidth)) {
    const angle = Math.atan2(actor.x, depth);
    const ahead = Math.sign(angle) * Math.max(0, Math.abs(angle) - 0.5);
    to = { x: Math.sin(ahead) * 2.55, z: BRIDGE_Z + Math.cos(ahead) * 2.55 };
  } else if (bay === 'Command bay' && !table) to = { x: 0, z: BRIDGE_MOUTH + 2 };
  else if (guide !== 'operations' && (bay === 'Operations' || bay === 'Hangar overlook')) to = { x: 0, z: 4 };
  else if (guide === 'operations' && bay === 'Passage') to = { x: 0, z: 7 };
  else if (!table && !ready && Math.hypot(actor.x - target.x, actor.z - target.z) <= wall.station.reach)
    to = { x: wall.x, z: Math.min(wall.aft, Math.max(wall.fore, actor.z)) };
  return mark(name, ready, target, to);
}

export function stationHint(guide: WatchStation, touch: boolean, pad: boolean, actor?: Commander) {
  if (actor && !deckBearing(actor, guide).ready) {
    if (actor.motion && (actor.motion.kind !== 'ground' || actor.motion.low)) return 'Stand upright to use the screen.';
    if (guide === 'crew') return 'Find the Crew screen in the passage.';
    if (guide === 'operations') return 'Face the large screen by the hangar.';
    return 'Face the map from the passage side.';
  }
  if (touch) return guide === 'table' ? 'Tap the map on the bridge.' : 'Tap the screen or its prompt.';
  const key = pad ? 'A.' : 'E.';
  return (guide === 'table' ? 'Face the map and press ' : 'Face the screen and press ') + key;
}
