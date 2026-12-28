import * as war from '../../shared/war/war.ts';
import * as fleet from '../../shared/war/fleet.ts';
import * as territory from '../../shared/war/territory.ts';
import { defaults, run, summary, merge } from './model.mjs';

for (const uptake of [0.25, 0.75, 1]) {
  const s = summary();
  for (let i = 0; i < 5; i++) {
    const seed = defaults.seed + i * 7919;
    merge(s, run({ war, fleet, territory }, { ...defaults, seed, uptake }, 'answer'));
  }
  console.log([uptake, s.controls, s.watches, s.lattice, s.hours, s.rerouted]);
}
