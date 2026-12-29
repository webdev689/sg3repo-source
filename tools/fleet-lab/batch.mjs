import * as war from '../../shared/war/war.ts';
import * as fleet from '../../shared/war/fleet.ts';
import * as territory from '../../shared/war/territory.ts';
import { defaults, run, variants } from './model.mjs';
import { source } from './bundle.mjs';
import { runInNewContext } from 'node:vm';
const standard = { war, fleet, territory };
const long = runInNewContext(source() + 'engine(9)');
const scenarios = {
  baseline: {},
  scarce: { daily: 4 },
  busy: { daily: 48 },
  skew: { share: 0.7 },
  lowC: { capture: 0.35 },
  perfect: { capture: 1 },
  lowOut: { extraction: 0.5 },
  quiet: { daily: 0 },
};
const repeats = Number(process.argv[2] ?? 5);
for (const [scenario, custom] of Object.entries(scenarios)) {
  for (let i = 0; i < repeats; i++) {
    const opts = { ...defaults, ...custom, seed: defaults.seed + i * 7919 };
    for (const mode of variants) {
      const result = run(mode === 'long' ? long : standard, opts, mode);
      console.log(JSON.stringify({ scenario, mode, opts, result }));
    }
    if (scenario === 'quiet' || scenario === 'perfect') break;
  }
}
