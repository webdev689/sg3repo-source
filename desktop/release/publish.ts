// What a release publishes, from the folder its builds left: the installers of every platform, each one's block map
// and the update feeds, checked whole, with `latest.json` naming the newest installer for each name that never moves.
// The upload order puts every installer before the feeds, so no installed copy reads a feed that names a file not yet
// there; a release missing any file publishes nothing.
//
//     node desktop/release/publish.ts <folder> <version> [<the Mac's published version>]
//
// writes `latest.json` into the folder and prints each file to upload, in order; `merge <feed> <feed>` prints Linux's
// two feeds as one. Given the Mac's published version, the release has no Mac: none of its files go up, and the Mac's
// names that never move keep that version's installers; given `none`, where no Mac was ever released, they name none.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { partsOf } from './version.ts';

/** Each name that never moves, and the installer it names. */
export const LATEST_FILES = {
  'windows': (version: string) => `Stargrim-${version}-windows-x64-setup.exe`,
  'mac-arm64': (version: string) => `Stargrim-${version}-mac-arm64.dmg`,
  'mac-x64': (version: string) => `Stargrim-${version}-mac-x64.dmg`,
  'linux-appimage': (version: string) => `Stargrim-${version}-linux-x86_64.AppImage`,
  'linux-deb': (version: string) => `Stargrim-${version}-linux-amd64.deb`,
} as const;

/** Whether a file, or a name that never moves, is the Mac's. */
const isMac = (name: string) => /(^|-)mac[-.]/.test(name);

/** Every file a whole release holds, the feeds last; with `mac` false, none of the Mac's. */
export function releaseFiles(version: string, mac = true): readonly string[] {
  const installers = Object.values(LATEST_FILES).map((name) => name(version));
  const updates = [
    `Stargrim-${version}-windows-x64-setup.exe.blockmap`,
    `Stargrim-${version}-mac-arm64.zip`,
    `Stargrim-${version}-mac-x64.zip`,
    `Stargrim-${version}-mac-arm64.zip.blockmap`,
    `Stargrim-${version}-mac-x64.zip.blockmap`,
  ];
  const all = [...installers, ...updates, 'latest.json', 'latest.yml', 'latest-mac.yml', 'latest-linux.yml'];
  return mac ? all : all.filter((name) => !isMac(name));
}

/** The release in `found`, the folder's files: its upload order, or the files it lacks. */
export function releasePlan(
  found: readonly string[],
  version: string,
  mac = true,
): { order: readonly string[]; missing: readonly string[] } {
  const order = releaseFiles(version, mac);
  const missing = order.filter((name) => name !== 'latest.json' && !found.includes(name));
  return { order, missing };
}

/** `latest.json`: the version, and each name that never moves with its installer, but those `kept` name, and none
 *  it keeps as null. */
export function latestOf(version: string, kept: Readonly<Record<string, string | null>> = {}): string {
  const files = Object.fromEntries(
    Object.entries(LATEST_FILES).flatMap(([name, file]) => {
      const installer = kept[name] === undefined ? file(version) : kept[name];
      return installer === null ? [] : [[name, installer]];
    }),
  );
  return `${JSON.stringify({ version, files }, null, 2)}\n`;
}

/** A feed's lines: its `files:` list's entries, and the rest. */
function feedParts(feed: string): { readonly version: string; readonly files: string[]; readonly rest: string[] } {
  const lines = feed.trimEnd().split('\n');
  const start = lines.indexOf('files:');
  if (start < 0) throw new Error('a feed without its files');
  let end = start + 1;
  while (end < lines.length && (lines[end] ?? '').startsWith('  ')) end++;
  const version = lines.find((line) => line.startsWith('version: ')) ?? '';
  return { version, files: lines.slice(start + 1, end), rest: [...lines.slice(0, start + 1), ...lines.slice(end)] };
}

/** Linux's two feeds as one: the AppImage's, with the Debian package's files after its own, so the AppImage's updater
 *  and the Debian package's each find their own file. The two are packed apart, as a Debian package marks the folder
 *  it is packed from as its own, which an AppImage packed beside it would carry. */
export function mergeFeeds(base: string, extra: string): string {
  const [first, second] = [feedParts(base), feedParts(extra)];
  if (first.version !== second.version) throw new Error(`feeds of two versions: ${first.version}, ${second.version}`);
  const after = first.rest.indexOf('files:') + 1;
  return `${[...first.rest.slice(0, after), ...first.files, ...second.files, ...first.rest.slice(after)].join('\n')}\n`;
}

if (import.meta.main && process.argv[2] === 'merge') {
  const [base = '', extra = ''] = process.argv.slice(3);
  process.stdout.write(mergeFeeds(readFileSync(base, 'utf8'), readFileSync(extra, 'utf8')));
} else if (import.meta.main) {
  const [folder = '', version = '', mac] = process.argv.slice(2);
  if (mac !== undefined && mac !== 'none' && partsOf(mac) === null) {
    console.error(`the Mac's published version reads ${mac || 'nothing'}: nothing is published`);
    process.exit(1);
  }
  // The Mac's names that never move keep its published version's installers, or name none.
  const kept = mac
    ? Object.fromEntries(
        Object.entries(LATEST_FILES).flatMap(([name, file]) =>
          isMac(name) ? [[name, mac === 'none' ? null : file(mac)]] : [],
        ),
      )
    : {};
  const { order, missing } = releasePlan(readdirSync(folder), version, mac === undefined);
  if (missing.length > 0) {
    console.error(`the release lacks ${missing.join(', ')}: nothing is published`);
    process.exit(1);
  }
  writeFileSync(path.join(folder, 'latest.json'), latestOf(version, kept));
  for (const name of order) console.log(name);
}
