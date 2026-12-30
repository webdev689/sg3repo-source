// Prepare live Normal Operation packets for the Rust travel survey. Orders and terrain go in
// an untracked build directory. Run the survey from the repository root.
// To take a shorter sample, export SG3_MAPS=3 first. Both commands will use the same count.
// node tools/company/crossingSurvey.ts
// SG3_ROADS="$PWD/target/crossings" cargo test -p mission --lib survey_crossings -- --ignored --nocapture
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { groundFor, survey } from '../../client/src/mission/operations/missionAt.ts';

const output = process.env.SG3_ROADS ?? 'target/crossings';
const count = Number(process.env.SG3_MAPS ?? 30);
if (!Number.isInteger(count) || count < 1 || count > 30) throw new RangeError('SG3_MAPS must be 1 to 30');
mkdirSync(output, { recursive: true });
for (const [index, site] of ['tern/chain-ridge', 'juniper/sower-fen', 'cairn/stone-choir'].entries()) {
  for (let day = 0; day < 10; day++) {
    const sample = index * 10 + day;
    if (sample >= count) break;
    const planned = survey({ at: site, kind: 'open', level: 1, day: 20_000 + day, won: 0, cause: null });
    const { land, orders } = groundFor(planned, null);
    writeFileSync(join(output, sample + '.land'), land);
    writeFileSync(join(output, sample + '.orders'), orders);
    console.log(sample, site, planned.seed, land.byteLength, orders.byteLength);
  }
}
