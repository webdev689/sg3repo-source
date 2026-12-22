// The version a release is cut at: its commit's UTC time as `year.monthday.hourminute` (2026.1125.1230), so it is
// worked out from what it describes and never bumped by hand, as migrations are named by their time. It is semver,
// which the updater compares, and each part stays under 65536, as Windows keeps a version's parts in 16 bits.
//
//     node desktop/release/version.ts <commit time, ISO 8601> <published version> <the Mac's> <changed | same>
//
// prints what a run releases (`releaseDue`) as a workflow's outputs, `version` and `systems`, or nothing. The code
// changed fails when the published version is not older, so a release never goes back or repeats.

/** The version of a commit made at `time`. */
export function versionOf(time: Date): string {
  if (Number.isNaN(time.getTime())) throw new Error('the commit time does not read');
  const monthDay = (time.getUTCMonth() + 1) * 100 + time.getUTCDate();
  const hourMinute = time.getUTCHours() * 100 + time.getUTCMinutes();
  return `${time.getUTCFullYear()}.${monthDay}.${hourMinute}`;
}

/** A version's three parts, or null where it is not one. */
export function partsOf(version: string): readonly [number, number, number] | null {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  return parts ? [Number(parts[1]), Number(parts[2]), Number(parts[3])] : null;
}

/** Whether `version` comes after `published`, part by part; anything after nothing published. */
export function isAfter(version: string, published: string | null): boolean {
  const mine = partsOf(version);
  const theirs = published === null ? null : partsOf(published);
  if (!mine) return false;
  if (!theirs) return true;
  for (let index = 0; index < 3; index++) {
    if (mine[index] !== theirs[index]) return (mine[index] ?? 0) > (theirs[index] ?? 0);
  }
  return false;
}

/**
 * What a run releases, given the versions `published` for Windows and Linux and for the `mac`, '' where there is none:
 * every platform as `version` where the app's code changed; where it did not, the Mac alone at the others' version,
 * if its build failed then and left it behind; or null.
 */
export function releaseDue(
  changed: boolean,
  version: string,
  published: string,
  mac: string,
): { readonly version: string; readonly systems: readonly string[] } | null {
  if (!changed) return published === mac ? null : { version: published, systems: ['macos-latest'] };
  if (!isAfter(version, published || null)) throw new Error(`${version} is not after the published ${published}`);
  return { version, systems: ['ubuntu-latest', 'windows-latest', 'macos-latest'] };
}

if (import.meta.main) {
  const [time = '', published = '', mac = '', code = ''] = process.argv.slice(2);
  const due = releaseDue(code === 'changed', versionOf(new Date(time)), published, mac);
  if (due) console.log(`version=${due.version}\nsystems=${JSON.stringify(due.systems)}`);
}
