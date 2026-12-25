import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasGround, PLANETS } from '../../../shared/war/galaxy.ts';
import type { Shape } from '../mission/operations/geography.ts';
import { landing } from '../mission/operations/landings.ts';
import { planetWords } from './planetWords.ts';

/** The land each word of a planet's line can only be said of. */
const lands: readonly (readonly [RegExp, Shape])[] = [
  [/forest|wood/i, 'Timberline'],
  [/pass(es)?\b/i, 'Switchbacks'],
  [/island/i, 'Archipelago'],
  [/canyon/i, 'Rift canyon'],
  [/crater/i, 'Impact basin'],
  [/cliff/i, 'Sea cliffs'],
  [/cities/i, 'Fallen city'],
];
/** The weather, by the climate that brings it. */
const weathers: readonly (readonly [RegExp, readonly string[]])[] = [
  [/whiteout|snow|ice|icy|frozen|freezing/i, ['snow']],
  [/\brains?\b/i, ['rain', 'gale']],
  [/lightning/i, ['gale']],
  [/dust/i, ['dust']],
  [/lava|\bash\b/i, ['ash']],
  [/shards/i, ['shards']],
];

test('every planet has a line of its own, and none names land or weather that its regions do not have', () => {
  assert.deepEqual(Object.keys(planetWords).sort(), [...PLANETS.keys()].filter((id) => id !== 'raum').sort());
  for (const [id, words] of Object.entries(planetWords)) {
    const grounds = PLANETS.get(id)!
      .regions.filter(hasGround)
      .map((region) => landing(region)!);
    if (!grounds.length) {
      assert.match(words, /Nobody can land/, id);
      continue;
    }
    for (const [said, shape] of lands)
      if (said.test(words))
        assert.ok(
          grounds.some((ground) => ground.shape === shape),
          `${id} has no ${shape}`,
        );
    const { climate } = grounds[0]!.province;
    for (const [said, climates] of weathers)
      if (said.test(words)) assert.ok(climates.includes(climate), `${id} has no such weather: ${said}`);
  }
});
