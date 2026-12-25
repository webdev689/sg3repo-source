import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Report } from '../../../shared/crew/debrief.ts';
import type { Bunk, Quarters } from '../../../shared/crew/quarters.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { condition, lastMission, memorial, pressed, schooling } from './quartersPanel.ts';

const now = 20_000 * 86_400_000;
const bunk: Bunk = {
  ...{ id: 's1-1', recoveryUntil: 0, injury: '', slots: 0, drills: [], mentor: '', mentors: null, says: [] },
};
const person = { id: 's1-1', call: 'Vale', loan: false } as Starfarer;
const settled: Report['results'][number] = {
  ...{ id: 's1-1', call: 'Va<le', status: 'carried', maxHp: 100, damage: 55, downs: 2, kills: 1, rescued: ['s2-2'] },
  ...{ cause: 'claw', site: '', outcome: 'injured', injury: 'Deep cut', points: 2, rank: 'Recruit' },
};
const report: Report = {
  ...{ id: 'm1', at: now, place: 'Relay', objective: 'Clear <it>', primary: true, credits: 100, success: true },
  ...{ results: [settled], saved: [{ call: 'Moss', sooner: 900_000 }] },
};
const life = (how: Partial<Quarters>): Quarters => ({ bunks: [], memorial: [], report: null, ...how });

test('someone off duty shows why and for how long, and someone fit shows neither', () => {
  const hurt = condition({ ...bunk, injury: 'Deep cut', recoveryUntil: now + 61_000, says: ['“<i>'] }, now);
  assert.match(hurt, /Recovering<\/small><b>Deep cut[\s\S]*data-until="\d+">00:01:01/);
  assert.match(hurt, /up to 15 minutes off/);
  assert.match(hurt, /&lt;i&gt;/);
  assert.equal(condition({ ...bunk, injury: 'Deep cut', recoveryUntil: now }, now), '');
});

test('a drill is locked until a rank opens a slot, swapped in one slot, and set aside to swap in two', () => {
  const none = schooling(person, bunk);
  assert.equal(none.match(/data-drill="\w+" aria-pressed="false" disabled/g)!.length, 3);
  assert.match(none, /Corporal opens the first drill, at 30 SP/);
  const one = schooling(person, { ...bunk, slots: 1, drills: ['Rescue'] });
  assert.match(one, /data-drill="Rescue" aria-pressed="true"/);
  assert.doesNotMatch(one, /disabled/);
  assert.match(one, /Veteran opens the second, at 100 SP/);
  const two = schooling(person, { ...bunk, slots: 2, drills: ['Rescue', 'Movement'] });
  assert.equal(two.match(/disabled/g)!.length, 1);
  assert.doesNotMatch(two, /opens/);
  assert.deepEqual(pressed({ ...bunk, slots: 1, drills: ['Rescue'] }, 'Movement'), ['Movement']);
  assert.deepEqual(pressed({ ...bunk, slots: 1, drills: ['Rescue'] }, 'Rescue'), []);
  assert.deepEqual(pressed({ ...bunk, slots: 2, drills: ['Rescue'] }, 'Movement'), ['Rescue', 'Movement']);
  assert.equal(schooling({ ...person, loan: true }, bunk), '');
});

test('a junior’s mentor is chosen from the Veterans who are free, and no one else is asked', () => {
  assert.doesNotMatch(schooling(person, bunk), /cnMentor/);
  assert.match(schooling(person, { ...bunk, mentors: [] }), /A Veteran aboard with no one to train/);
  const free = schooling(person, { ...bunk, mentor: 's2-2', mentors: [{ id: 's2-2', call: 'Mo&ss' }] });
  assert.match(free, /data-mentor="" aria-pressed="false">None/);
  assert.match(free, /data-mentor="s2-2" aria-pressed="true">Mo&amp;ss/);
});

test('the last mission says how each came out of it and at what odds, and who is back sooner', () => {
  const shown = lastMission(life({ report }));
  assert.match(shown, /ccResult success">Success[\s\S]*Clear &lt;it&gt;/);
  assert.match(shown, /Va&lt;le<\/b><small>Carried out[\s\S]*hurt">Deep cut[\s\S]*\+2 SP/);
  assert.match(shown, /1 kill · 1 rescue · Down 2× · 55 HP lost/);
  assert.match(shown, /Risk of death 10%, of a lost limb 10%, of injury 81%\. 60 minutes to recover\./);
  assert.match(shown, /Moss is back 15 minutes sooner\./);
  const limb = { ...settled, outcome: 'bionic', limb: 'left leg', injury: 'Bionic fitting, left leg' } as const;
  const effect = { id: 'B2', remaining: 3, duration: 3, mission: 'm1', limb: 'left leg' };
  const fitted = lastMission(life({ report: { ...report, results: [{ ...limb, effect }], saved: [] } }));
  assert.match(
    fitted,
    /<b>Adapted<\/b> Spend 6% less stamina on sprints\. 3 deployments\./,
    'of the limb it came with',
  );
  const walked = { ...settled, status: 'standing', outcome: 'fit', injury: '', downs: 1, damage: 100 } as const;
  const lost = lastMission(life({ report: { ...report, primary: false, success: false, results: [walked] } }));
  assert.match(lost, /Failed[\s\S]*Fit for duty[\s\S]*<p>Risk of injury 35%<\/p>/);
  assert.equal(lastMission(life({})), '');
  for (const html of [shown, fitted, lost]) assert.doesNotMatch(html, /undefined|NaN/);
});

test('the memorial names the fallen, what was left for them, and who can answer', () => {
  const fallen = {
    ...{ id: 's9-9', call: 'Loft', name: 'Nia Ro', faction: 'Jovian', seed: 1, rank: 'Trooper', missions: 1 },
    ...{ kills: 2, rescues: 0, at: now, mission: 'm1', place: 'Relay', cause: 'Unknown', survivors: [], authors: [] },
    ...{ messages: ['Vale · I miss you.'], answers: [{ id: 's2-2', call: 'Moss' }] },
  };
  const shown = memorial(life({ memorial: [fallen] }));
  assert.match(shown, /Loft<\/b><small>Nia Ro[\s\S]*<p>Relay<\/p>[\s\S]*1 mission · 2 kills · 0 rescues/);
  assert.match(shown, /Vale · I miss you\.[\s\S]*data-fallen="s9-9" data-author="s2-2">Reply as Moss/);
  assert.equal(memorial(life({})), '');
});
