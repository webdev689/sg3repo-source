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
      warning: { x: p.x + 8, z: p.z, clock: 2, guardian: 'amalgation' as const, alone, guard: null },
    };
    const { labels, run } = captions(state, []);
    assert.deepEqual(labels.slice(-3), ['AMALGATION', alone ? 'BLOCK IT' : 'CUT ESCORT', '2 S']);
    assert.match(missionHint(run, 'E')![0], alone ? /fracture/ : /escort/);
    const [title, stops, action] = missionTasks(run, 'E');
    assert.equal(title, 'AMALGATION');
    assert.ok(stops.length);
    assert.match(action, alone ? /second/ : /escort/);
  }
});

test('the local field shows the caster, weak side and actual attack beside the objective', () => {
  for (const [form, phase, spell] of [
    ['bulwark', 0, 'STRIKE'],
    ['ravager', 1, 'SICKLE'],
    ['amalgation', 5, 'EMBRACE'],
    ['tyrant', 2, 'TRIDENT'],
  ] as const) {
    const enemy = guardian(form, phase);
    const { labels } = captions(expedition, [enemy]);
    assert.ok(labels.includes(form.toUpperCase()) && labels.includes(spell) && labels.includes('MOVE'));
    assert.deepEqual(labels.slice(2, 5), [form.toUpperCase(), 'RIGHT', '73%']);
    const vulnerable = { ...enemy, hp: 54, mask: 3, wind: false };
    assert.ok(captions(expedition, [vulnerable]).labels.includes('CORE'));
    assert.ok(captions(expedition, [{ ...vulnerable, shattered: 0.5 }]).labels.includes('BRACED'));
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
