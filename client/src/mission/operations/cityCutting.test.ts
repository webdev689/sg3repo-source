// The floors of a city's rail cutting as the rules stand a body on them, on the ground of a real landing place.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuttingSolids } from './cityCutting.ts';
import { cityGround } from './cityPlan.ts';
import { deckOver } from './decks.ts';
import { sample, step } from './land.ts';
import { landing } from './landings.ts';
import { partsWithin, pitch, Samples } from './missionGround.ts';
import { generateRegion } from './regions.ts';

const { province, seed, shape } = landing('thorn/needle-field')!,
  region = generateRegion(province, seed, shape),
  at = region.landmarks.find((place) => place.city)!,
  city = at.city!,
  { cut, inner } = city.plan,
  ground = new Samples(region, at, 300, true),
  parts = partsWithin(region, at, 400, () => true),
  { west, north, side } = ground,
  heights = Float32Array.from(ground.heights),
  half = ((side - 1) * step) / 2,
  // `sample` has its grid about the middle, a sample each `step`.
  bedAt = (x: number, z: number) =>
    sample(heights, ((x - west) * step) / pitch - half, ((z - north) * step) / pitch - half, side),
  deck = deckOver(parts.filter(({ kind }) => kind === 'deck'));

/** How far the floor under feet at `from` is from where it is drawn, at its worst over a stretch of the plan. */
function worst([x0, x1]: number[], [z0, z1]: number[], drawn: (x: number, z: number) => number, from = Infinity) {
  let most = 0;
  for (let x = x0! + 0.05; x < x1!; x += 0.4)
    for (let z = z0! + 0.05; z < z1!; z += 0.4) {
      const p = city.world({ x, z }),
        [bed, top] = [bedAt(p.x, p.z), deck(p.x, p.z)],
        floor = top === undefined || top > at.y + from ? bed : Math.max(top, bed);
      most = Math.max(most, Math.abs(floor - at.y - drawn(x, z)));
    }
  return most;
}
/** A hand: less than anybody trips on. */
const hand = 0.05,
  street = () => 0,
  bed = () => -cut.depth;

test('a bridge over the cutting is level to its edges, and so is the street along it', () => {
  for (const { z0, z1 } of cut.bridges) assert.ok(worst([cut.x0, cut.x1], [z0, z1], street) < hand);
  for (const side of [
    [cut.x0 - 14, cut.x0],
    [cut.x1, cut.x1 + 14],
  ])
    assert.ok(worst(side, [-inner.z + 1, inner.z - 1], street) < hand);
});

test('the cutting is as deep as it is drawn from wall to wall, beneath its bridges too', () => {
  // Between the ramps, whose floors are over it.
  assert.ok(worst([cut.x0 + 7, cut.x1 - 7], [-inner.z + 1, inner.z - 1], bed, -3) < hand);
  for (const { z0, z1 } of cut.bridges) assert.ok(worst([cut.x0, cut.x1], [z0, z1], bed, -3) < hand);
});

test('both ramps are walked over all their width', () => {
  for (const { x0, x1, z0, z1 } of cut.ramps)
    assert.ok(worst([x0, x1], [z0, z1], (x, z) => cityGround(city.plan, x, z)) < hand);
});

test('the columns, the train and the platform down there are solid', () => {
  const solids = cuttingSolids(city.plan);
  assert.ok(solids.length > 24);
  for (const { solid } of solids) {
    const p = city.world({ x: solid[0], z: solid[1] });
    assert.ok(
      parts.some(({ x, z, kind }) => kind === 'shell' && Math.hypot(x - p.x, z - p.z) < 0.01),
      `nothing stands at ${solid[0]} ${solid[1]}`,
    );
  }
});
