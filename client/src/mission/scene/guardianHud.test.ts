import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BossForm } from '../../rules/enemies.ts';
import type { ExpeditionState } from '../../rules/operation.ts';
import { planExpedition } from '../operations/expeditionPlan.ts';
import { setFrame, type Frame } from './frame.ts';
import { missionHint, missionStrips, missionTasks } from './missionHud.ts';
import { screenOf } from './screen.ts';

const shift = planExpedition(4, 2);
const p = { ...shift.box, stam: 75, motion: { kind: 'ground', height: 2 } };
const expedition: ExpeditionState = {
  t: 1,
  powered: true,
  recovered: true,
  opened: true,
  shortcut: false,
  charge: null,
  warning: null,
  finds: [],
  outcome: null,
  use: null,
  exit: { ...shift.exit, phase: 'ready', radius: 8, span: 45, clock: 0 },
};
function guardian(form: BossForm, phase: number) {
  return {
    id: 1,
    form,
    kind: 'bulwark',
    t: 1,
    hp: 87,
    full: 120,
    mask: 1,
    wind: true,
    x: p.x + 8,
    z: p.z,
    volley: {
      tracks: [
        [
          { x: p.x, z: p.z - 5 },
          { x: p.x, z: p.z + 5 },
        ],
      ],
      start: 0,
      finish: 1.3,
      radius: 1.4,
      phase,
    },
  };
}

function captions(
  state: ExpeditionState,
  host: (ReturnType<typeof guardian> & { shattered?: number })[],
  input = 'touch',
) {
  const labels: string[] = [];
  const ctx = new Proxy(
    {
      fillText(text: string) {
        labels.push(text);
      },
    },
    { get: (o, k): unknown => Reflect.get(o, k) ?? (() => {}) },
  );
  const screen = screenOf({ width: 1480, height: 828, ratio: 2, safe: [4, 30, 17, 42] });
  const run = { p, expedition: state, host, t: 1, craters: [] };
  setFrame({
    screen,
    ctx,
    run,
    touchMode: input === 'touch',
    padMode: input === 'pad',
    field: { shift, height: () => 2 },
  } as unknown as Frame);
  missionStrips(run);
  return { labels, run };
}

test('both seal attempts identify the same guardian and describe the right reward', () => {
  for (const alone of [false, true]) {
    const state = {
      ...expedition,
      warning: { x: p.x + 8, z: p.z, clock: 2, guardian: 'amalgamation' as const, alone, guard: null },
    };
    const { labels, run } = captions(state, []);
    assert.deepEqual(labels.slice(-3), ['AMALGAMATION', alone ? 'STOP BOSS' : 'BLOCK ESCORT', '2 S']);
    assert.match(missionHint(run, 'E')![0], alone ? /second circle/ : /escort/);
    const [title, stops, action] = missionTasks(run, 'E');
    assert.equal(title, 'AMALGAMATION');
    assert.ok(stops.length);
    assert.match(action, alone ? /second/ : /escort/);
  }
});

test('a fallen soldier is given no order while the squad chooses who fights on', () => {
  const warning = { x: p.x, z: p.z, clock: 1, guardian: 'tyrant' as const, alone: false, guard: null };
  const { run } = captions({ ...expedition, warning }, []);
  assert.ok(missionHint(run, 'E'));
  assert.equal(missionHint({ ...run, squad: { mates: [], fall: {} } } as unknown as typeof run, 'E'), undefined);
});

test('the local field shows the caster, weak point and actual attack beside the objective', () => {
  for (const [form, phase, spell] of [
    ['bulwark', 0, 'STRIKE'],
    ['ravager', 1, 'SICKLE'],
    ['amalgamation', 5, 'EMBRACE'],
    ['tyrant', 2, 'TRIDENT'],
  ] as const) {
    const enemy = guardian(form, phase);
    const { labels } = captions(expedition, [enemy]);
    assert.ok(labels.includes(form.toUpperCase()) && labels.includes(spell) && labels.includes('MOVE'));
    assert.deepEqual(labels.slice(2, 5), [form.toUpperCase(), 'SHOULDER', '73%']);
    const vulnerable = { ...enemy, hp: 54, mask: 3, wind: false };
    assert.ok(captions(expedition, [vulnerable]).labels.includes('CORE'));
    assert.ok(captions(expedition, [{ ...vulnerable, shattered: 0.5 }]).labels.includes('ARMORED'));
    for (const gone of [
      { ...enemy, hp: 0 },
      { ...vulnerable, t: -0.2 },
      { ...vulnerable, x: p.x + 45 },
    ])
      assert.ok(!captions(expedition, [gone]).labels.includes(form.toUpperCase()));
  }
});
test('a low attack uses the local deck for a jump and the active controls for its prompt', () => {
  const boss = guardian('tyrant', 3);
  for (const [mode, label] of [
    ['touch', 'JUMP'],
    ['pad', 'LB  JUMP'],
    ['mouse', 'SPACE  JUMP'],
  ] as const) {
    const { labels } = captions(expedition, [boss], mode);
    assert.ok(labels.includes('LOW SWEEP') && labels.includes(label));
  }
  const close = { ...expedition, exit: { ...expedition.exit, phase: 'closing' as const, clock: 4 } };
  const { labels } = captions(close, [boss]);
  assert.ok(labels.includes('TRANSMAT LEAVES') && labels.includes('LOW SWEEP'));
  assert.deepEqual(captions({ ...close, outcome: 'out' }, [boss]).labels, []);
});

test('both circles follow the room guard, even when the local soldier is closest', () => {
  for (const alone of [false, true]) {
    for (const guard of ['self', 'mate', null] as const) {
      const warning = { x: p.x, z: p.z, clock: 1, guardian: 'tyrant' as const, alone, guard };
      const { labels, run } = captions({ ...expedition, warning }, []);
      const hint = missionHint(run, 'Use')![0];
      const [, , action, detail] = missionTasks(run, 'Use');
      assert.equal(action, hint);
      assert.equal(
        labels.at(-2),
        guard === 'mate' ? 'COVER ALLY' : guard === 'self' ? 'HOLD HERE' : alone ? 'STOP BOSS' : 'BLOCK ESCORT',
      );
      assert.match(action, guard === 'mate' ? /Cover your squadmate/ : guard === 'self' ? /Stay here/ : /Stand in/);
      assert.match(detail, alone ? /in sight/ : /both breaches/);
      assert.doesNotMatch(action, /blocked|stopped/i);
    }
  }
});

test('a remaining shoulder is the same target from the front and back', () => {
  const boss = guardian('ravager', 1);
  for (const mask of [0, 1, 2, 3]) {
    const { labels } = captions(expedition, [{ ...boss, mask }]);
    assert.equal(labels[3], mask === 3 ? 'CORE' : mask ? 'SHOULDER' : 'SHOULDERS');
  }
});
