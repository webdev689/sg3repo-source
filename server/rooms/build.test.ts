import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { buildOf, isUp } from './build.ts';

const PAGES = 'https://stargrim.com';
/** What wrangler's dry run writes of the rooms, their config beside it. */
const DRY_RUN = {
  'worker.js': 'the rooms',
  'abc-room.wasm': 'the rules',
  'worker.js.map': 'the sources',
  'README.md': 'made at noon',
  'config': 'the config',
};

/** The build of a dry run that wrote `files`. */
function built(t: TestContext, files: Partial<typeof DRY_RUN>, ...settings: string[]): string {
  const folder = mkdtempSync(join(tmpdir(), 'rooms-'));
  t.after(() => rmSync(folder, { recursive: true }));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
  return buildOf(folder, join(folder, 'config'), settings);
}

test('a commit that changes nothing of the rooms names the build that is up, and any other names its own', (t) => {
  const up = built(t, DRY_RUN, PAGES);
  assert.equal(built(t, { ...DRY_RUN, 'worker.js.map': 'moved', 'README.md': 'made at one' }, PAGES), up);
  const others = [
    built(t, { ...DRY_RUN, 'worker.js': 'other rooms' }, PAGES),
    built(t, { ...DRY_RUN, 'abc-room.wasm': 'other rules' }, PAGES),
    built(t, { ...DRY_RUN, 'config': 'another config' }, PAGES),
    built(t, { ...DRY_RUN, 'worker.js': 'the roomsthe rules', 'abc-room.wasm': '' }, PAGES),
    built(t, DRY_RUN, `${PAGES} https://stargrim.pages.dev`),
  ];
  assert.equal(new Set([up, ...others]).size, 1 + others.length);
});

test('a dry run that wrote no rooms names no build', (t) => {
  for (const missing of ['worker.js', 'abc-room.wasm']) {
    const files = Object.fromEntries(Object.entries(DRY_RUN).filter(([name]) => name !== missing));
    assert.throws(() => built(t, files), /holds no/, missing);
  }
});

test('rooms are left up only where they answer as the same build on the same protocol', () => {
  const up = { ok: true, commit: 'an older one', build: 'b1', protocol: PROTOCOL };
  assert.equal(isUp(JSON.stringify(up), 'b1'), true);
  const others = [
    { ...up, build: 'b2' },
    { ...up, build: undefined },
    { ...up, protocol: PROTOCOL ^ 1 },
  ];
  for (const other of [...others, null, 'b1', []])
    assert.equal(isUp(JSON.stringify(other), 'b1'), false, JSON.stringify(other));
  for (const unread of ['', 'error code: 1042', '{"build":"b1"'])
    assert.equal(isUp(unread, 'b1'), false, `an answer of ${unread}`);
  assert.equal(isUp(JSON.stringify({ ...up, build: '' }), ''), false, 'a build with no name is up nowhere');
});

test('the deploy names the build before anything goes live, leaves its rooms up, and ends by asking for it', () => {
  const file = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const workflow = file.replace(/(?: \\)?\n\s+/g, ' ');
  const asked = '"$ROOMS/health" | node server/rooms/build.ts --up "$ROOMS_BUILD"';
  const steps = [
    'node server/rooms/build.ts "$RUNNER_TEMP/rooms" server/rooms/wrangler.jsonc "$PAGES"',
    'npx wrangler deploy --config "$config" --var "PAGES:$PAGES"',
    'npx wrangler deploy --config server/site/wrangler.jsonc',
    `${asked}; then`,
    'npx wrangler deploy --config server/rooms/wrangler.jsonc --var "PAGES:$PAGES" --var "COMMIT:$GITHUB_SHA" ' +
      '--var "BUILD:$ROOMS_BUILD"',
    `${asked} && exit 0`,
  ].map((step) => workflow.indexOf(step));
  assert.ok(steps[0]! > 0, 'the build is named');
  for (const [index, step] of steps.entries()) assert.ok(step > (steps[index - 1] ?? 0), `step ${index} in its turn`);
});
