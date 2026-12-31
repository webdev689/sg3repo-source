import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const WORKFLOW = readFileSync(join(ROOT, '.github/workflows/deploy.yml'), 'utf8');
const LIVE = '0f8fad5b-d9cb-469f-a165-70867728950e';

/** What the steps call, standing in for it: each says what it was asked, and one asked for `$FAILS` fails, the first
 *  `$TIMES` times. An address asked answers `$ANSWER`, or nothing until `$SINCE` was called. Wrangler's deploys name
 *  the rooms' address, and the build of the page writes one with a script. */
const STAND_INS = {
  npx: `#!/bin/bash
echo "$*" >> "$RUNNER_TEMP/calls"
echo "Deployed https://stargrim-rooms.someone.workers.dev"
[[ -z $FAILS || ! $* =~ $FAILS ]] || [ "$(grep -cE "$FAILS" "$RUNNER_TEMP/calls")" -gt "$TIMES" ]`,
  curl: `#!/bin/bash
case "$*" in
  *zones*) echo '{"result":[{"status":"active"}]}' ;;
  *) [[ -n $SINCE ]] && ! grep -qF "$SINCE" "$RUNNER_TEMP/calls" || printf %s "$ANSWER" ;;
esac`,
  sleep: '#!/bin/bash\necho "sleep $*" >> "$RUNNER_TEMP/calls"',
  npm: `#!/bin/bash
mkdir -p dist/assets target/served
echo '<script src="/play/assets/index-a1.js">' > dist/index.html
touch dist/assets/index-a1.js`,
};

interface Told {
  readonly fails?: string;
  readonly times?: number;
  readonly answer?: string;
  readonly since?: string;
  readonly live?: string;
}

/** Runs a step of the deploy as GitHub's shell does, in a folder with what it reads of the repository. Answers how it
 *  ended, what it said, what it asked of Wrangler in turn, and what it left the steps after it. */
function run(step: string, { fails = '', times = 99, answer = '', since = '', live = LIVE }: Told) {
  const [, from = ''] = WORKFLOW.split(`      - name: ${step}\n`);
  const [, body = ''] = /\n {8}run: \|\n((?: {10}.*\n|\n)+)/.exec(from) ?? [];
  assert.notEqual(body, '', `the deploy has a step named ${step}`);
  const dir = mkdtempSync(join(tmpdir(), 'deploy-step-'));
  try {
    for (const path of ['client/src/net/address.ts', 'client/src/platform/art.ts']) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      cpSync(join(ROOT, path), join(dir, path));
    }
    for (const path of ['tools', 'server', 'generated']) symlinkSync(join(ROOT, path), join(dir, path));
    for (const [name, script] of Object.entries(STAND_INS)) writeFileSync(join(dir, name), script, { mode: 0o755 });
    writeFileSync(join(dir, 'calls'), '');
    writeFileSync(join(dir, 'env'), '');
    const ran = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', body.replace(/^ {10}/gm, '')], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        PATH: `${dir}:${process.env['PATH'] ?? ''}`,
        RUNNER_TEMP: dir,
        GITHUB_ENV: join(dir, 'env'),
        GITHUB_SHA: 'c0ffee',
        ROOMS: 'https://stargrim-rooms.someone.workers.dev',
        ACCOUNTS: 'https://stargrim-accounts.someone.workers.dev',
        ART: 'https://stargrim-art.someone.workers.dev',
        DOMAIN: 'stargrim.com',
        ROOMS_BUILD: 'b1',
        PAGES: 'https://stargrim.com https://stargrim.pages.dev',
        LIVE: live,
        FAILS: fails,
        TIMES: String(times),
        ANSWER: answer,
        SINCE: since,
      },
    });
    return {
      status: ran.status,
      said: ran.stdout + ran.stderr,
      calls: readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n'),
      env: readFileSync(join(dir, 'env'), 'utf8'),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const SITE = 'wrangler deploy --config server/site/wrangler.jsonc';
const ROOMS = 'wrangler deploy --config server/rooms/wrangler.jsonc';
const isBack = (call: string | undefined) => call?.startsWith(`wrangler rollback ${LIVE} --config server/site/`);

test('a call that fails twice is made a third time, ten seconds apart, and the step goes on', () => {
  for (const [step, deploy] of [
    ['The page', SITE],
    ['The rooms', ROOMS],
  ] as const) {
    const { status, said, calls } = run(step, { fails: deploy, times: 2 });
    assert.equal(status, 0, said);
    const from = calls.findIndex((call) => call.startsWith(deploy));
    assert.deepEqual(
      calls.slice(from).map((call) => (call.startsWith(deploy) ? 'deploy' : call)),
      ['deploy', 'sleep 10', 'deploy', 'sleep 10', 'deploy'],
    );
  }
});

test('a page or rooms that never go live take the page back to the version up before the deploy, and stop it', () => {
  for (const [step, deploy] of [
    ['The page', SITE],
    ['The rooms', ROOMS],
  ] as const) {
    const { status, said, calls } = run(step, { fails: deploy });
    assert.equal(status, 1, said);
    assert.match(said, /::error::The \w+ did not deploy/);
    assert.equal(calls.filter((call) => call.startsWith(deploy)).length, 3);
    assert.ok(isBack(calls.at(-1)), calls.at(-1));
    const first = run(step, { fails: deploy, live: 'none' });
    assert.equal(first.status, 1);
    assert.ok(!first.calls.some((call) => call.includes('rollback')), 'the first deploy has none to go back to');
  }
});

test('rooms that went live though their deploy failed keep the page made for them, and stop the deploy', () => {
  const answer = JSON.stringify({ ok: true, build: 'b1', protocol: PROTOCOL });
  for (const since of [ROOMS, 'sleep 2']) {
    const { status, said, calls } = run('The rooms', { fails: ROOMS, answer, since });
    assert.equal(status, 1, said);
    assert.match(said, /::error::The rooms are up/);
    assert.ok(!calls.some((call) => call.includes('rollback')), `their answer since ${since}`);
  }
  const older = run('The rooms', { fails: ROOMS, answer: answer.replace('b1', 'b0') });
  assert.ok(isBack(older.calls.at(-1)), 'the last build still up plays with the last page');
});

test('the version up is read before anything goes live, and one that cannot be read stops the deploy', () => {
  const deployments = [
    { created_on: '2026-01-02T00:00:00Z', versions: [{ version_id: LIVE, percentage: 100 }] },
    { created_on: '2026-01-01T00:00:00Z', versions: [{ version_id: LIVE.replace('0', '1'), percentage: 100 }] },
  ];
  const read = (answer: string) => run('The domain', { answer });
  const failed = (code: number) => JSON.stringify({ success: false, errors: [{ code }], result: null });
  for (const listed of [deployments, deployments.toReversed()])
    assert.equal(
      read(JSON.stringify({ success: true, errors: [], result: { deployments: listed } })).env,
      `LIVE=${LIVE}\n`,
    );
  assert.equal(read(failed(10007)).env, 'LIVE=none\n', 'Cloudflare has no such Worker, so this is the first deploy');
  for (const unread of [failed(10000), '{"success":true,"result":{"deployments":[]}}', '<html>502</html>', '']) {
    const { status, env } = read(unread);
    assert.notEqual(status, 0, unread);
    assert.equal(env, '', unread);
  }
  assert.ok(WORKFLOW.indexOf('name: The domain') < WORKFLOW.indexOf('name: The accounts\n'));
});

test('the original Beyond Sol movie is in R2 before the page advertises it and is reused on subsequent deploys', () => {
  const put = 'wrangler r2 object put stargrim-art/film/beyond-sol-r4.mp4';
  for (const answer of ['', 'etag: "old"']) {
    const { status, calls, said } = run('The page', { answer });
    assert.equal(status, 0, said);
    const beforeSite = calls.slice(
      0,
      calls.findIndex((call) => call.startsWith(SITE)),
    );
    const uploads = beforeSite.filter((call) => call.startsWith(put));
    assert.equal(uploads.length, 2);
    for (const [i, call] of uploads.entries()) {
      const suffix = '.0' + (i + 1);
      assert.ok(call.startsWith(put + suffix + ' --file '));
      assert.ok(
        call.endsWith(
          '/website/beyond-sol-r4/film/beyond-sol-r4.mp4' +
            suffix +
            ' --content-type application/octet-stream --remote',
        ),
      );
    }
  }
  const cached = run('The page', { answer: 'HTTP/2 200\r\nETag: "035278e3263728942a136e334f58daec"\r\n' });
  assert.equal(cached.status, 0, cached.said);
  assert.ok(!cached.calls.some((call) => call.startsWith(put)));
  for (const part of ['.01', '.02']) {
    const failed = run('The page', { fails: put + part });
    assert.notEqual(failed.status, 0);
    assert.ok(!failed.calls.some((call) => call.startsWith(SITE)));
  }
});
