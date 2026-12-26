import assert from 'node:assert/strict';
import { test } from 'node:test';
import { body } from '../../../shared/rustForTests.ts';
import { combatSteps, fragSteps, manual, phases, reels, stageOf } from './introStage.ts';
import type { MissionStage } from './missionStage.ts';

/** Each step's name in the rules' own table, by what their Rust calls it. */
const names = new Map(
  [...body('tables.rs', 'name').matchAll(/Self::(\w+) => "(\w+)"/g)].map(([, step, name]) => [step!, name!]),
);
/** The steps a table of the rules lists. */
function listed(table: string): Set<string | undefined> {
  const steps = [...table.matchAll(/Self::(\w+)/g)].map(([, step]) => names.get(step!));
  assert.ok(steps.length, 'the table is read');
  return new Set(steps);
}

test("the steps, those played, fought and thrown in, and the films' lengths are the rules'", () => {
  assert.deepEqual(new Set(Object.keys(phases)), new Set(names.values()));
  assert.deepEqual(new Set(manual), listed(body('tables.rs', 'manual')));
  assert.deepEqual(new Set(combatSteps), listed(body('tables.rs', 'combat')));
  assert.deepEqual(new Set(fragSteps), listed(body('tables.rs', 'frag')));
  const films = [...body('tables.rs', 'reel').matchAll(/Self::(\w+) => Some\(([\d.]+)\)/g)];
  assert.deepEqual(reels, Object.fromEntries(films.map(([, step, seconds]) => [names.get(step!), Number(seconds)])));
});

test('each step asks of the shared systems what the rules have it ask', () => {
  const asks = (what: keyof MissionStage) => new Set(Object.keys(phases).filter((step) => stageOf(step)[what]));
  assert.deepEqual(asks('outside'), listed(body('tables.rs', 'outside')));
  const stage = body('tables.rs', 'stage');
  for (const [theirs, ours] of [
    ['heavy', 'heavy'],
    ['heavy_inbound', 'heavyInbound'],
    ['heavy_landed', 'heavyLanded'],
    ['field_support', 'fieldSupport'],
    ['relay', 'relay'],
    ['strafe', 'strafe'],
    ['mounted', 'mounted'],
    ['in_person', 'inPerson'],
  ] as const) {
    const steps = new RegExp(`\\b${theirs}: matches!\\(self, ([^)]+)\\)`).exec(stage)?.[1];
    assert.deepEqual(asks(ours), listed(steps ?? ''), theirs);
  }
});

test("the intro's tables cover its steps, and a mission's own", () => {
  assert.equal(Object.keys(phases).length, 36);
  assert.ok(stageOf('operation').play && stageOf('operation').combat && stageOf('operation').frags);
  assert.ok(manual.every((step) => step in phases));
  assert.ok(fragSteps.every((step) => combatSteps.includes(step)));
});

test('each step asks the shared systems what its table says', () => {
  assert.equal(stageOf('title').screen, 'title');
  assert.equal(stageOf('meeting').screen, 'debrief');
  assert.equal(stageOf('orbit').screen, 'hub');
  assert.equal(stageOf('account').form, 'account');
  assert.ok(stageOf('search').play && stageOf('search').rescue && !stageOf('survey').play);
  assert.equal(stageOf('awaken').film, 4.1);
  assert.ok(stageOf('awaken').skippable && !stageOf('eyes').skippable);
  assert.ok(stageOf('throw').heavy && stageOf('inbound').heavyInbound && stageOf('heavy').heavyLanded);
  assert.equal(stageOf('pad').transmat, 'power');
  assert.equal(stageOf('strafe').transmat, 'open');
  // The ring's coils are cut under the Panthers' guns, so from there on it takes nobody home.
  assert.equal(stageOf('repair').transmat, 'cut');
  assert.ok(stageOf('repair').play && !stageOf('repair').mounted);
  // On the road the player has the turret, and nothing of their own to throw or call.
  for (const step of ['chase', 'tank'])
    assert.ok(stageOf(step).mounted && stageOf(step).combat && !stageOf(step).frags && !stageOf(step).fieldSupport);
  assert.ok(stageOf('axis').film && stageOf('axis').skippable && !stageOf('axis').play);
  assert.ok(stageOf('depart').film && stageOf('depart').outside && !stageOf('depart').play);
  // Aboard, the two of them talk in person, and each form is asked for on its own step.
  for (const step of ['boarding', 'foundries', 'meeting'])
    assert.ok(stageOf(step).inPerson && stageOf(step).skippable && !stageOf(step).form);
  for (const step of ['create', 'history', 'commission', 'pledge']) assert.equal(stageOf(step).form, step);
});

test('a name that is no step asks nothing', () => {
  const none = stageOf('constructor');
  assert.equal(none.screen, null);
  assert.equal(none.film, undefined);
  assert.ok(!none.play && !none.skippable && !none.combat);
});
