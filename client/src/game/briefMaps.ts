// The map of the ground a mission is flown on, as its planning shows it, and where on it a squad lands that asks for a
// point.
import { arrivals } from '../platform/difficulty.ts';
import { siteAt, type Planned } from '../../../shared/rooms/rally.ts';
import { groundChart, type GroundChart } from '../mission/operations/groundChart.ts';
import { landsBy } from '../mission/operations/conquestPlan.ts';
import { boundsOf, interior } from '../mission/operations/expeditionGround.ts';
import { floors, tier } from '../mission/operations/shiftStrata.ts';
import { siteNames, siteTypes } from '../mission/operations/expeditionPlan.ts';
import { holdWithin } from '../mission/operations/holdGround.ts';
import type { XZ } from '../mission/operations/land.ts';
import type { Surveyed } from '../mission/operations/missionAt.ts';
import { campRadius, dropAt, edge, firstDrop } from '../mission/operations/sortiePlan.ts';
import type { BriefDrop, BriefMap } from '../platform/briefing.ts';
import { letters } from '../platform/postMark.ts';
import { missionNames } from '../platform/warWords.ts';

type Mapped = Omit<BriefMap, 'picture'>;

/** How far round a walled place its map shows, metres past the mission's edge. */
const rim = 14;

function openMap({ plan, level }: Extract<Surveyed, { kind: 'open' }>): [Mapped, GroundChart] {
  const { ground, parts, centre, camps, jobs, exit } = plan,
    chart = groundChart(ground, ground.within, parts),
    places = jobs.flatMap((job) => (job.task === 'nest' ? [] : job.task === 'carry' ? [job, job.to] : [job])),
    holds = ({ x, z }: XZ) => places.some((place) => place.x === x && place.z === z);
  return [
    {
      ...{ kind: 'open', level, field: plan.field, west: chart.west, north: chart.north, metres: chart.metres },
      ...{ middle: centre, reach: edge, gates: [], posts: [], exit, arrival: arrivals[level]! },
      camps: camps.map(({ x, z, size }) => ({ x, z, size: holds({ x, z }) ? 'job' : size, reach: campRadius[size] })),
      jobs: jobs.map((job) => {
        if (job.task !== 'nest') return job;
        const { nests, size } = camps[job.camp]!,
          { task, x, z } = job;
        return { task, x, z, nests: nests.length, size };
      }),
    },
    chart,
  ];
}

function conquestMap({ plan, level }: Extract<Surveyed, { kind: 'conquest' }>): [Mapped, GroundChart] {
  const { ground, parts, centre, posts, exit } = plan,
    chart = groundChart(ground, ground.within, parts);
  return [
    {
      ...{ kind: 'conquest', level, west: chart.west, north: chart.north, metres: chart.metres },
      sides: { ours: plan.sides.ours, theirs: plan.sides.theirs },
      ...(plan.sides.fleet && { fleet: plan.sides.fleet }),
      ...(plan.sides.blockade && { blockade: plan.sides.blockade }),
      ...{ middle: centre, reach: edge, gates: [], camps: [], jobs: [], exit, arrival: arrivals[level]! },
      ...(plan.sides.supply && { supply: siteAt(plan.sides.supply).site }),
      ...(plan.flank && { flank: plan.flank }),
      posts: posts.map(({ x, z, name, holder }, n) => ({ x, z, name, holder, letter: letters[n]! })),
    },
    chart,
  ];
}

function holdMap({ ground, level }: Extract<Surveyed, { kind: 'hold' }>): [Mapped, GroundChart] {
  const { samples, parts, hold, place } = ground,
    chart = groundChart(samples, holdWithin(hold), parts);
  return [
    {
      ...{ kind: 'hold', level, field: ground.field, west: chart.west, north: chart.north, metres: chart.metres },
      ...{ middle: { x: place.x, z: place.z }, camps: [], gates: hold.gates, posts: [], exit: hold.exit },
      reach: Math.max(...hold.gates.map(({ x, z }) => Math.hypot(x - place.x, z - place.z))) + rim,
      jobs: [{ task: 'hold', name: missionNames.hold, ...hold.core }],
      arrival: arrivals[level]!,
    },
    chart,
  ];
}

function shiftMap({ ground, level }: Extract<Surveyed, { kind: 'expedition' }>): [Mapped, GroundChart] {
  const { samples, parts, shift } = ground;
  const chart = groundChart(samples, interior(shift), parts),
    { x, z, w, d } = boundsOf(shift);
  const label = ({ x, z }: XZ) => {
    const room = shift.rooms.find((room) => room.x === x && room.z === z)!;
    return `${room.name} · Floor\u00a0${tier(shift, z)}`;
  };
  return [
    {
      kind: 'expedition',
      level,
      west: chart.west,
      north: chart.north,
      metres: chart.metres,
      interior: {
        name: siteNames[shift.site],
        site: siteTypes[shift.site],
        rooms: shift.rooms.length,
        district: shift.district,
        floors: floors(shift),
      },
      middle: { x, z },
      reach: Math.max(w, d) / 2 + rim,
      exit: shift.exit,
      arrival: arrivals[level]!,
      camps: [],
      posts: [],
      gates: [],
      jobs: [
        { ...shift.relay, task: 'relay', name: label(shift.relay) },
        { ...shift.roll, task: 'roll', name: label(shift.roll) },
        { ...shift.box, task: 'recorder', name: label(shift.box) },
      ],
    },
    chart,
  ];
}

/** The map of the ground `made`, and its picture. */
export const mapOf = (made: Surveyed) =>
  made.kind === 'expedition'
    ? shiftMap(made)
    : made.kind === 'open'
      ? openMap(made)
      : made.kind === 'hold'
        ? holdMap(made)
        : conquestMap(made);

/** Where a squad lands that asked for a point, or for none. A walled place has a landing of its own, by its machine,
 *  and in a fight for posts they land by one their side has. */
export function landsAt(made: Surveyed, asked: Planned['drop']): BriefDrop {
  if (made.kind === 'open') return asked ? dropAt(made.plan, asked) : firstDrop(made.plan);
  if ('ground' in made) {
    const { x, z } = made.kind === 'hold' ? made.ground.hold.landing : made.ground.shift.landing;
    return { x, z, asked: { x, z }, moved: 0, fixed: true };
  }
  const chosen = landsBy(made.plan, asked),
    { x, z, post } = chosen,
    moved = asked ? Math.hypot(asked.x - x, asked.z - z) : 0;
  if (chosen === made.plan.flank && asked)
    return { x, z, post, asked, moved, flank: true, why: 'The flank uses a surveyed landing' };
  return { x, z, post, asked: asked ?? { x, z }, moved, why: 'You land by a post your side holds' };
}
