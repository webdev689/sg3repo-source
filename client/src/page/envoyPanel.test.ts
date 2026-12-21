import assert from 'node:assert/strict';
import { test } from 'node:test';
import { districts, type EnvoyMenu } from '../platform/envoys.ts';
import { factions } from '../platform/portrait/config.ts';
import { browseRecruitBoard } from '../platform/recruitDesk.ts';
import { applicants, confirmation, deskTime, envoyStage, greeting, pledgeLabel } from './envoyPanel.ts';

const data: EnvoyMenu = {
  index: 0,
  name: 'Kade <Co.>',
  commander: 'Rook',
  lines: ['We need a medic.', 'A & B'],
  localCrew: true,
  steady: true,
};
const day = Date.UTC(2026, 11, 21);

test('each envoy presents the correct ward, six portraits and the selected Starfarer ID', () => {
  for (const [index, ward] of districts.entries()) {
    const desk = { ...data, index };
    const stage = envoyStage(desk);
    assert.ok(stage.includes(ward.name) && stage.includes(ward.faction));
    assert.doesNotMatch(stage, /<Co\.>/);
    assert.match(greeting(desk, 1), /A &amp; B/);
    const board = browseRecruitBoard(data.commander, factions[index]!, day);
    const sheet = applicants(desk, board, 3);
    const person = board.candidates[3]!;
    assert.equal(sheet.match(/class="evTile"/g)?.length, 6);
    assert.equal(sheet.match(/aria-pressed="true"/g)?.length, 1);
    assert.match(sheet, /id="sfCard"/);
    assert.ok(sheet.includes(person.name) && sheet.includes(person.birthplace));
    for (const trait of person.traits) assert.ok(sheet.includes(trait.name));
    assert.match(sheet, /id="evJoin"/);
    assert.doesNotMatch(sheet, /id="evHire"|aria-label="Health"/);
    assert.match(confirmation(board, person), /permanent/);
    const guest = { ...desk, localCrew: false };
    assert.match(pledgeLabel(guest, board), /Visiting/);
    assert.doesNotMatch(applicants(guest, board, 3), /id="ev(?:Join|Pin|Hire)"|evManifest/);
  }
});

test('a trait keeps its own kind beside it when the applicant lacks the kinds before it', () => {
  const board = browseRecruitBoard(data.commander, factions[0], day);
  const person = { ...board.candidates[0]!, traits: [{ id: 'T1', name: 'Buddy System', text: 'Near.' }] };
  const sheet = applicants(data, { ...board, candidates: [person] }, 0);
  assert.equal(sheet.match(/<small>Habit<\/small>/g)?.length, 2, 'on the counter and the ID');
  assert.doesNotMatch(sheet, /<small>Handling<\/small>/);
});

test('the counter explains closed recruitment and shows payment options only for an eligible crew', () => {
  const list = browseRecruitBoard(data.commander, factions[0], day);
  const board = { ...list, pledge: list.faction };
  const person = board.candidates[0]!;
  const full = applicants(data, { ...board, active: board.berths }, 0);
  assert.match(full, /No open berths/);
  assert.match(full, /id="evHire"[^>]*disabled/);
  assert.match(applicants(data, { ...board, credits: 0 }, 0), /Insufficient Credits/);
  assert.doesNotMatch(applicants(data, { ...board, pledge: factions[1] }, 0), /id="ev(?:Join|Pin|Hire)"/);
  const payment = confirmation({ ...board, credits: 0, offers: 1, replacements: 1 }, person);
  assert.match(payment, /data-pay="credits" disabled/);
  assert.match(payment, /data-pay="offer"/);
  assert.match(payment, /data-pay="replacement"/);
  assert.doesNotMatch(payment, /data-pay="pledge"/);
});

test('board time counts down to the UTC reset and never displays negative time', () => {
  const board = browseRecruitBoard(data.commander, factions[2], day);
  assert.equal(deskTime(board.resetsAt, day), '24:00:00');
  assert.equal(deskTime(board.resetsAt, board.resetsAt - 10), '00:00:01');
  assert.equal(deskTime(board.resetsAt, board.resetsAt + 35), '00:00:00');
});
