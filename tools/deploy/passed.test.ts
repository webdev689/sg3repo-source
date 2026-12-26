import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('passed.sh', import.meta.url));
const read = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../../.github/workflows/${name}`, import.meta.url)), 'utf8');

type Run = Readonly<Record<string, unknown>>;
/** GitHub's answer for the pull request's head: its check runs, or what else it said. */
type Answer = (head: string) => readonly Run[] | string;
const passed: Answer = (head) => [
  { name: 'check', head_sha: head, status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } },
];

/** What the script told the steps after it, on main's commit once a branch that changed `file` is merged into it by
 *  `merge`, with GitHub answering as `answer` does. */
function told(answer: Answer, { file = 'client/a.ts', merge = ['--no-ff'], main = false, edit = false } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'passed-'));
  const git = (...args: readonly string[]) =>
    execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.com', ...args], {
      cwd: dir,
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim();
  const commit = (path: string, text: string, ...how: readonly string[]) => {
    execFileSync('mkdir', ['-p', join(dir, path, '..')]);
    writeFileSync(join(dir, path), text);
    git('add', path);
    git('commit', '-q', '-m', path, ...how);
  };
  try {
    git('init', '-q', '-b', 'main');
    commit('README.md', 'one');
    git('switch', '-q', '-c', 'work');
    commit(file, 'two');
    const head = git('rev-parse', 'HEAD');
    git('switch', '-q', 'main');
    if (main) commit('server/b.ts', 'three');
    git('merge', '-q', ...merge, 'work');
    if (edit) commit('README.md', 'four', '--amend');
    const said = answer(head);
    writeFileSync(join(dir, 'answer'), typeof said === 'string' ? said : JSON.stringify({ check_runs: said }));
    writeFileSync(
      join(dir, 'gh'),
      `#!/bin/bash\n[ "$2" = 'repos/a/b/commits/${head}/check-runs?check_name=check' ] && cat ${dir}/answer`,
      { mode: 0o755 },
    );
    execFileSync('bash', [SCRIPT], {
      cwd: dir,
      env: {
        PATH: `${dir}:${process.env['PATH'] ?? ''}`,
        GITHUB_REPOSITORY: 'a/b',
        GITHUB_ENV: join(dir, 'env'),
      },
    });
    return execFileSync('bash', ['-c', 'cat env 2> /dev/null || true'], { cwd: dir, encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a merge of the very files the check passed on a pull request is not checked again', () => {
  assert.equal(told(passed), 'PASSED=true\n');
});

test('any other commit of main is checked', () => {
  assert.equal(told(passed, { merge: ['--ff-only'] }), '', 'a push with no merge');
  assert.equal(told(passed, { main: true }), '', 'main had moved, so the merge holds files no pull request did');
  assert.equal(told(passed, { edit: true }), '', 'the merge changed a file of its own');
  for (const file of ['Cargo.lock', 'crates/a/Cargo.toml', 'desktop/package-lock.json', '.github/workflows/check.yml'])
    assert.equal(told(passed, { file }), '', `${file} changed, so main's caches are made anew`);
});

test('a check that did not pass, or is not known to have, is made again', () => {
  const but = (change: Run) => (head: string) => (passed(head) as readonly Run[]).map((run) => ({ ...run, ...change }));
  const doubts: readonly Answer[] = [
    but({ conclusion: 'failure' }),
    but({ conclusion: 'cancelled' }),
    but({ conclusion: 'skipped' }),
    but({ status: 'in_progress', conclusion: null }),
    but({ app: { slug: 'someone-else' } }),
    but({ name: 'rust' }),
    but({ head_sha: 'another' }),
    (head) => [...(passed(head) as readonly Run[]), ...but({ conclusion: 'failure' })(head)],
    () => [],
    () => '{"message":"Not Found"}',
    () => '<html>502</html>',
    () => '',
  ];
  for (const [index, answer] of doubts.entries()) assert.equal(told(answer), '', `doubt ${index}`);
});

test('only a push to main asks, every other step of a part waits on the answer, and `check` answers for the parts', () => {
  const [, job = ''] = read('check.yml').split('\n  part:\n');
  const [part = '', verdict = ''] = job.split('\n  check:\n');
  const [checkout = '', asks = '', ...steps] = part.split(/\n {6}- /).slice(1);
  assert.match(checkout, /^uses: actions\/checkout@/);
  assert.match(asks, /\n {8}if: github\.event_name == 'push'\n[\s\S]*bash tools\/deploy\/passed\.sh/);
  assert.ok(steps.length > 5);
  for (const step of steps) assert.match(step, /(?:^|\n {8})if: .*env\.PASSED != 'true'/, step);
  assert.match(verdict, /needs: part\n {4}if: always\(\)\n/);
  assert.match(
    read('deploy.yml'),
    /\n {2}newest:\n {4}needs: check\n/,
    'the deploy waits on the check, passed over or not',
  );
});
