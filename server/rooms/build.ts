// What the rooms of a commit are built of, and whether the rooms up are built of the same. Their deploy empties every
// room and ends the missions under way unpaid, so a deploy that changes nothing of theirs leaves them up.
//
//     node server/rooms/build.ts <a dry run's folder> <their config> <their settings>...    names the build
//     curl <the rooms>/health | node server/rooms/build.ts --up <build>                     fails unless it is up

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';

/** The name of the build in `folder`, as wrangler's dry run wrote it, deployed by `config` with `settings`. Beside the
 *  code the folder holds a note with the time in it and a map of the sources, which differ from run to run. */
export function buildOf(folder: string, config: string, settings: readonly string[]): string {
  const code = readdirSync(folder).filter((name) => /\.(?:js|wasm)$/.test(name));
  for (const kind of ['.js', '.wasm'])
    if (!code.some((name) => name.endsWith(kind))) throw new Error(`${folder} holds no ${kind} of the rooms`);
  const sum = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
  const made = [settings, sum(config), code.sort().map((name) => [name, sum(join(folder, name))])];
  return createHash('sha256').update(JSON.stringify(made)).digest('hex');
}

/** Whether rooms whose `/health` gave `answer` are built as `build` and speak this commit's protocol, without which
 *  they would refuse its page. An answer that cannot be read is a no. */
export function isUp(answer: string, build: string): boolean {
  try {
    const up = JSON.parse(answer) as { readonly build?: unknown; readonly protocol?: unknown } | null;
    return build !== '' && up?.build === build && up.protocol === PROTOCOL;
  } catch {
    return false;
  }
}

if (import.meta.main) {
  const [folder = '', given = '', ...settings] = process.argv.slice(2);
  if (folder === '--up') process.exitCode = isUp(readFileSync(0, 'utf8'), given) ? 0 : 1;
  else console.log(buildOf(folder, given, settings));
}
