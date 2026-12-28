// The survey needs only the issued Sentry, its original open sight and its seven arms.
// Keep the source bake outside Git and never load a hand-painted stand-in.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ART } from '../../client/src/platform/art.ts';
import type { GunAtlas } from '../../client/src/mission/arms/firearmAtlas.ts';

export function rifleSource(stage: string) {
  const [path, hash] = ART['mission/arms/firearms'];
  const full = join(stage, path);
  const complete = existsSync(full);
  const bytes = readFileSync(complete ? full : join(stage, 'derived/armory/sentry.json'));
  // The verified Light and Materials R2 study contains the same ready and firing cels without the reload.
  const expected = complete ? hash : 'aae8ec3406c311d7262bb3cc0cd1c78e964b6440b1ab9800e3c1360366a3352d';
  if (createHash('sha256').update(bytes).digest('hex') !== expected)
    throw new Error('The staged Sentry does not match the approved firearm atlas');
  const { Sentry } = JSON.parse(bytes.toString()) as GunAtlas;
  if (!Sentry?.views[0]) throw new Error('Open sight view missing for Sentry');
  return Buffer.from(JSON.stringify({ Sentry: { ...Sentry, views: [Sentry.views[0]] } })).toString('base64');
}
