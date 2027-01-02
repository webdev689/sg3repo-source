// What a commander can see of the game while they talk: the war as it stands, and the mission they are on or about to
// fly, both in the names the galaxy map gives them.
import { challenges } from '../../../shared/commanders.ts';
import { modes } from '../../../shared/rooms/departures.ts';
import { type MissionKind, siteAt } from '../../../shared/rooms/rally.ts';
import { type Holder, PLANETS } from '../../../shared/war/galaxy.ts';
import { type Front, holderOf, type War } from '../../../shared/war/war.ts';
import type { MissionView } from '../commandMission.ts';
import type { Scene } from './types.ts';

const HOUR = 3_600_000;
/** How much of the news a commander has in mind. */
const NEWS = 12;
/** Who fights for a region that all four factions may take back, and who has one that nobody holds. */
export const ANYONE = 'the factions';
export const NOBODY = 'nobody';

/** Something that happened in the war, the latest first. A planet has no region: the Axis comes to all of it. */
export interface Told {
  readonly hours: number;
  readonly what: War['news'][number]['what'];
  readonly planet: string;
  readonly region?: string;
  readonly by: string;
  readonly from: string;
}

/** A scene with what the war keeps besides who holds how much: a question of who won what needs it. */
export interface WarScene extends Scene {
  readonly fronts: readonly (Scene['fronts'][number] & {
    /** Hours until whoever is ahead has it, where it has an end. */
    readonly left?: number;
  })[];
  /** Who holds each region, by the map's own name for it: `tern/cold-harbor`. */
  readonly regions: Readonly<Record<string, string>>;
  readonly news: readonly Told[];
  readonly axis?: { readonly planet: string; readonly left: number; readonly took: number };
}

const kinds: Readonly<Record<MissionKind, string>> = {
  open: modes[0],
  hold: modes[1],
  expedition: modes[2],
  conquest: modes[3],
};

/** "tern/cold-harbor" as the map reads: its planet, and its region where it has one. */
export function placeOf(spot: string): { readonly planet: string; readonly region?: string } {
  const { world, site } = siteAt(spot);
  return { planet: world, ...(site && { region: site }) };
}

const who = (holder: Holder) => holder ?? NOBODY;

/** How near a fight is to its end, 0 to 1. One to take a region back ends only when the region is free. */
const settled = ({ bar, attacker }: Front) => (attacker === null ? bar : Math.max(bar, 1 - bar));

function planetsOf(war: War): Scene['planets'] {
  return [...PLANETS.values()].map(({ id, regions }) => {
    const held: Record<string, number> = {};
    for (const region of regions) {
      const holder = holderOf(war, region);
      if (holder) held[holder] = (held[holder] ?? 0) + 1;
    }
    return { name: placeOf(id).planet, held };
  });
}

const frontsOf = (war: War): WarScene['fronts'] =>
  war.fronts
    .toSorted((a, b) => settled(b) - settled(a))
    .map((front) => {
      const { planet, region = planet } = placeOf(front.region);
      return {
        planet,
        region,
        attacker: front.attacker ?? ANYONE,
        defender: who(front.defender),
        bar: front.bar,
        ...(front.ends !== null && { left: Math.max(0, front.ends - war.hour) }),
      };
    });

/** What an assignment or a deployed squad tells of the mission. Without orders there is none to speak of. */
function missionOf(view: MissionView | undefined): Scene['mission'] {
  const order = view?.assignment;
  if (!order || order.stage === 'refused') return undefined;
  const begun = view.deployed === true || order.stage === 'active';
  return { ...placeOf(order.at), kind: kinds[order.kind], level: challenges[order.level]!, begun };
}

export function sceneOf(war: War, view: MissionView | undefined, now: number): WarScene {
  const mission = missionOf(view);
  const { axis } = war;
  return {
    now,
    ...(mission && { mission }),
    planets: planetsOf(war),
    fronts: frontsOf(war),
    regions: Object.fromEntries(
      [...PLANETS.values()].flatMap(({ regions }) => regions.map((region) => [region, who(holderOf(war, region))])),
    ),
    news: war.news.slice(0, NEWS).map(({ at, what, place, by, from }) => ({
      ...{ hours: Math.floor(now / HOUR) - at, what, by: who(by), from: who(from) },
      ...placeOf(place),
    })),
    ...(axis && {
      axis: { planet: placeOf(axis.planet).planet, left: Math.max(0, axis.until - war.hour), took: axis.took },
    }),
  };
}
