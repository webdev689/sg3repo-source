import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combatSteps, fragSteps, manual, phases, stageOf } from './introStage.ts';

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
