import type { Formation, Directory } from '../../../shared/union/types.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { liveries, liveryCode } from '../platform/liveries.ts';
import type { Neighbour } from '../mission/keel/hullPictures.ts';
import { UNION_PLACES } from '../mission/keel/neighbours.ts';

export interface UnionContact extends Neighbour {
  label: string;
  ai?: boolean;
  tag?: string;
  level: number;
}
const livery = factions.map((faction) =>
  liveryCode(
    liveries.findIndex((entry) => entry.palette === faction.toLowerCase()),
    1,
  ),
);
const watch = 45000;

/** Keep full formations in sight together. At busy planets successive flights
 * pass the bridge every watch. A union's own station is always foremost. */
export function unionFlight(
  fleets: readonly Formation[],
  planet: string,
  tag: string,
  now: number,
  steady: boolean,
  directory: readonly Directory[] = [],
): UnionContact[] {
  const here = fleets.filter((formation) => formation.planet === planet.trim().toLowerCase());
  const own = here.find((formation) => formation.tag === tag);
  const others = here.filter((formation) => formation !== own);
  const crowded = here.length > 4 || here.reduce((count, group) => count + 1 + group.aboard.length, 0) > UNION_PLACES;
  const rotation = crowded && others.length ? Math.floor(now / watch) % others.length : 0;
  const order = [...(own ? [own] : []), ...others.slice(rotation), ...others.slice(0, rotation)];
  const visible: UnionContact[] = [];
  for (const [slot, formation] of order.entries()) {
    if (slot >= 4) break;
    const spare = UNION_PLACES - visible.length;
    if (spare < 1 || (slot >= 2 && 1 + formation.aboard.length > spare)) continue;
    const sway = steady ? 0 : Math.sin(now / 24000 + slot);
    const side = slot % 2 === 0 ? -1 : 1;
    const bearing = side * (slot < 2 ? 0.39 : 0.84) + 0.015 * sway;
    const height = (slot < 2 ? 0.095 : 0.215) + 0.009 * sway;
    const pose = (angle: number, up: number, range: number) => {
      const level = Math.cos(up) * range;
      return {
        at: [Math.sin(angle) * level, Math.sin(up) * range, -Math.cos(angle) * level] as const,
        heading: angle - side * 1.28,
      };
    };
    const id = 'union:' + formation.tag;
    visible.push({
      id,
      capital: formation.foundry,
      vessel: formation.foundry + ' frigate',
      pledge: formation.foundry,
      paint: formation.paint,
      unionSigil: formation.sigil,
      modules: 0,
      livery: 0,
      label: formation.name,
      tag: formation.tag,
      level: formation.level,
      ...pose(bearing, height, 81 + slot * 10 - formation.level * 3),
    });
    // Visitors can make two houses larger than the entire bridge budget.
    // Divide that watch fairly, cycling escorts without hiding a whole house.
    const reserve = !slot && order[1] ? Math.min(UNION_PLACES / 2, 1 + order[1].aboard.length) : 0;
    const seats = UNION_PLACES - visible.length - reserve;
    const start = formation.aboard.length > seats ? (Math.floor(now / watch) * seats) % formation.aboard.length : 0;
    for (let i = 0; i < Math.min(formation.aboard.length, seats); i++) {
      const member = formation.aboard[(start + i) % formation.aboard.length]!;
      const wing = i % 2 === 0 ? 1 : -1;
      const row = Math.floor(i / 2);
      const offset = ((row % 4) - 1.5) * 0.105;
      const tier = Math.floor(row / 4);
      visible.push({
        id: id + ':' + member.id,
        label: member.name,
        ai: member.ai,
        tag: member.tag,
        level: member.level ?? 1,
        unionSigil: member.equipped?.includes('insignia')
          ? (directory.find((house) => house.tag === member.tag)?.sigil ??
            (member.tag === formation.tag ? formation.sigil : undefined))
          : undefined,
        vessel: member.vessel ?? member.name,
        livery: member.livery ?? livery[factions.indexOf(member.foundry)]!,
        pledge: member.foundry,
        modules: member.modules ?? 0,
        ...pose(bearing + offset, height + wing * (0.092 + tier * 0.066), 143 + tier * 26 + slot * 9),
      });
    }
  }
  return visible;
}
