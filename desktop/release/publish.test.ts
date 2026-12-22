import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { LATEST_NAMES } from '../../server/site/downloads.ts';
import { LATEST_FILES, latestOf, mergeFeeds, releaseFiles, releasePlan } from './publish.ts';

const version = '2026.1125.1230';

test('the names that never move are the ones the site answers', () => {
  assert.deepEqual(Object.keys(LATEST_FILES), [...LATEST_NAMES]);
});

test('every installer goes up before any feed, and the feeds go last', () => {
  const order = releaseFiles(version);
  const firstFeed = order.findIndex((name) => name.endsWith('.yml') || name === 'latest.json');
  assert.ok(firstFeed > 0);
  assert.ok(order.slice(firstFeed).every((name) => name.endsWith('.yml') || name === 'latest.json'));
  assert.equal(order.at(-1)?.endsWith('.yml'), true);
});

test('a release missing any file says which, and is not published', () => {
  const all = releaseFiles(version).filter((name) => name !== 'latest.json');
  assert.deepEqual(releasePlan(all, version).missing, []);
  assert.deepEqual(
    releasePlan(
      all.filter((name) => !name.endsWith('.deb')),
      version,
    ).missing,
    [`Stargrim-${version}-linux-amd64.deb`],
  );
});

test('latest.json names each newest installer, as the builds name them', () => {
  const latest = JSON.parse(latestOf(version)) as { version: string; files: Record<string, string> };
  assert.equal(latest.version, version);
  assert.equal(latest.files['windows'], `Stargrim-${version}-windows-x64-setup.exe`);
  assert.equal(latest.files['linux-appimage'], `Stargrim-${version}-linux-x86_64.AppImage`);
});

test('a release without the Mac plans none of its files, and latest.json keeps the Mac installers published', () => {
  const order = releaseFiles(version, false);
  assert.equal(order.filter((name) => name.includes('mac')).length, 0);
  assert.deepEqual(
    releasePlan(
      order.filter((name) => name !== 'latest.json'),
      version,
      false,
    ).missing,
    [],
  );
  const kept = {
    'mac-arm64': 'Stargrim-2026.1201.329-mac-arm64.dmg',
    'mac-x64': 'Stargrim-2026.1201.329-mac-x64.dmg',
  };
  const latest = JSON.parse(latestOf(version, kept)) as { files: Record<string, string> };
  assert.equal(latest.files['mac-arm64'], kept['mac-arm64']);
  assert.equal(latest.files['mac-x64'], kept['mac-x64']);
  assert.equal(latest.files['windows'], `Stargrim-${version}-windows-x64-setup.exe`);
  const none = JSON.parse(latestOf(version, { 'mac-arm64': null, 'mac-x64': null })) as { files: object };
  assert.deepEqual(Object.keys(none.files), ['windows', 'linux-appimage', 'linux-deb'], 'no Mac ever released');
});

test("a release of the Mac alone plans its files, its feed last, and names every platform's installer", () => {
  const order = releaseFiles(version, 'alone');
  assert.ok(order.length > 3 && order.every((name) => name.includes('mac') || name === 'latest.json'));
  assert.equal(order.at(-1), 'latest-mac.yml');
  const built = order.filter((name) => name !== 'latest.json');
  assert.deepEqual(releasePlan(built, version, 'alone').missing, []);
  assert.deepEqual(releasePlan([], version, 'alone').missing, built);
});

const appImageFeed = `version: ${version}
files:
  - url: Stargrim-${version}-linux-x86_64.AppImage
    sha512: oXuIXELIbO0TJNddZCc+Zyd9oes/rGhofA8wORjQhS7XtFsFL1iE5i6SzWEl4Als8HSrPyGCuOwO9R2NxuIcfw==
    size: 126055374
    blockMapSize: 132066
path: Stargrim-${version}-linux-x86_64.AppImage
sha512: oXuIXELIbO0TJNddZCc+Zyd9oes/rGhofA8wORjQhS7XtFsFL1iE5i6SzWEl4Als8HSrPyGCuOwO9R2NxuIcfw==
releaseDate: '2026-11-25T13:25:22.994Z'
`;
const debFeed = `version: ${version}
files:
  - url: Stargrim-${version}-linux-amd64.deb
    sha512: +dMQLr77HqNQ2dAqvBmF6bHE+VFsy5LHprQVcQrA53fdTkXKOkH76k6KxcVx8bmE3j6FP2nfY42vTYcFZL8J/A==
    size: 101303076
path: Stargrim-${version}-linux-amd64.deb
sha512: +dMQLr77HqNQ2dAqvBmF6bHE+VFsy5LHprQVcQrA53fdTkXKOkH76k6KxcVx8bmE3j6FP2nfY42vTYcFZL8J/A==
releaseDate: '2026-11-25T13:26:02.110Z'
`;

test("Linux's two feeds become one, the AppImage's first, so each updater finds its own file there", () => {
  const merged = mergeFeeds(appImageFeed, debFeed);
  assert.equal(
    merged,
    `version: ${version}
files:
  - url: Stargrim-${version}-linux-x86_64.AppImage
    sha512: oXuIXELIbO0TJNddZCc+Zyd9oes/rGhofA8wORjQhS7XtFsFL1iE5i6SzWEl4Als8HSrPyGCuOwO9R2NxuIcfw==
    size: 126055374
    blockMapSize: 132066
  - url: Stargrim-${version}-linux-amd64.deb
    sha512: +dMQLr77HqNQ2dAqvBmF6bHE+VFsy5LHprQVcQrA53fdTkXKOkH76k6KxcVx8bmE3j6FP2nfY42vTYcFZL8J/A==
    size: 101303076
path: Stargrim-${version}-linux-x86_64.AppImage
sha512: oXuIXELIbO0TJNddZCc+Zyd9oes/rGhofA8wORjQhS7XtFsFL1iE5i6SzWEl4Als8HSrPyGCuOwO9R2NxuIcfw==
releaseDate: '2026-11-25T13:25:22.994Z'
`,
  );
});

test('feeds of two versions are never merged', () => {
  assert.throws(() => mergeFeeds(appImageFeed, debFeed.replace(`version: ${version}`, 'version: 2026.1125.1231')));
});

/** A stand-in for curl over a site that lacks `$LACKS`: it fails on a missing address only when asked to (`-f`). */
const CURL = `#!/usr/bin/env bash
fails=no
for given in "$@"; do
  [[ "$given" =~ ^-[a-zA-Z]*f ]] && fails=yes
  [[ "$given" == https://* ]] && name=\${given#https://stargrim.com/download/}
done
name=\${name%%\\?*}
if [ "$name" = "$LACKS" ]; then
  [ "$fails" = yes ] && exit 22
  exit 0
fi
case "$name" in
  latest*.yml) echo "version: $VERSION" ;;
  Stargrim-*) ;;
  *) printf 'https://stargrim.com/download/%s' "$(jq -r --arg name "$name" '.files[$name]' release/latest.json)" ;;
esac
`;

/** Runs the workflow's own last step, over a release of `order` on a site that lacks one of its addresses. */
function releaseChecked(order: readonly string[], lacks: string): { status: number | null; said: string } {
  const workflow = readFileSync(new URL('../../.github/workflows/desktop.yml', import.meta.url), 'utf8');
  const [, step = ''] = workflow.split('- name: Check stargrim.com answers the release\n');
  const script = step.slice(step.indexOf('run: |\n') + 'run: |\n'.length).replace(/^ {10}/gm, '');
  const dir = mkdtempSync(path.join(tmpdir(), 'release-check-'));
  try {
    mkdirSync(path.join(dir, 'release'));
    writeFileSync(path.join(dir, 'release/latest.json'), latestOf(version));
    writeFileSync(path.join(dir, 'order.txt'), order.map((name) => `${name}\n`).join(''));
    writeFileSync(path.join(dir, 'curl'), CURL);
    chmodSync(path.join(dir, 'curl'), 0o755);
    const env = {
      ...process.env,
      PATH: `${dir}:${process.env['PATH'] ?? ''}`,
      RUNNER_TEMP: dir,
      VERSION: version,
      LACKS: lacks,
    };
    const ran = spawnSync('bash', ['-c', script], { cwd: dir, env, encoding: 'utf8' });
    return { status: ran.status, said: ran.stdout + ran.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a release is checked at every feed, every name that never moves and every installer it names', () => {
  const order = releaseFiles(version);
  const whole = releaseChecked(order, '');
  assert.equal(whole.status, 0, whole.said);
  const feeds = order.filter((name) => name.endsWith('.yml'));
  const installers = Object.values(LATEST_FILES).map((file) => file(version));
  for (const lacks of [...feeds, ...LATEST_NAMES, ...installers]) {
    const checked = releaseChecked(order, lacks);
    assert.notEqual(checked.status, 0, `the site lacks ${lacks}`);
    assert.ok(checked.said.includes(`/download/${lacks}`), checked.said);
  }
});
