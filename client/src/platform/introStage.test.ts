import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combatSteps, fragSteps, manual, phases, stageOf } from './introStage.ts';

test("the intro's tables cover its steps, and a mission's own", () => {
  assert.equal(Object.keys(phases).length, 31);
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
  assert.equal(stageOf('extract').transmat, 'open');
  assert.ok(stageOf('transit').outside && !stageOf('transit').play);
});

test('a name that is no step asks nothing', () => {
  const none = stageOf('constructor');
  assert.equal(none.screen, null);
  assert.equal(none.film, undefined);
  assert.ok(!none.play && !none.skippable && !none.combat);
});
