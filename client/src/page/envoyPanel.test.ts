import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packSize } from '../../../shared/crew/cargo.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { inspectRecruitBoard, type RecruitFaction } from '../../../shared/crew/recruitDesk.ts';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import { applicants, confirmation, deskTime, envoyStage, greeting, recruitmentLabel } from './envoyPanel.ts';

/** A hall as a commander with no crew finds it. */
const browse = (commander: string, faction: RecruitFaction, now: number) =>
  inspectRecruitBoard(() => ({ getItem: () => null, setItem: () => undefined }), commander, faction, now);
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
    const board = browse(data.commander, factions[index]!, day);
    const sheet = applicants(board, 3);
    const person = board.candidates[3]!;
    assert.equal(sheet.match(/class="evTile"/g)?.length, 6);
    assert.equal(sheet.match(/aria-pressed="true"/g)?.length, 1);
    assert.match(sheet, /id="sfCard"/);
    assert.ok(sheet.includes(person.name) && sheet.includes(person.birthplace));
    const pack = packSize(person);
    assert.ok(sheet.includes(`${pack.name} ${pack.width}×${pack.height}`));
    for (const trait of person.traits) assert.ok(sheet.includes(trait.name));
    assert.match(sheet, /no foundry on file/);
    assert.doesNotMatch(sheet, /evJoin|evPin|evHire|evManifest|data-pay|pledge|aria-label="Health"/i);
    assert.equal(confirmation(board, person), '');
    assert.match(recruitmentLabel(board), /Inspection only/);
  }
});

test('a trait keeps its own kind beside it when the applicant lacks the kinds before it', () => {
  const board = browse(data.commander, factions[0], day);
  const person = { ...board.candidates[0]!, traits: [{ id: 'T1', name: 'Buddy System', text: 'Near.' }] };
  const sheet = applicants({ ...board, candidates: [person] }, 0);
  assert.equal(sheet.match(/<small>Habit<\/small>/g)?.length, 2, 'on the counter and the ID');
  assert.doesNotMatch(sheet, /<small>Handling<\/small>/);
});

test('the counter explains closed recruitment and shows payment options only for an eligible crew', () => {
  const list = browse(data.commander, factions[0], day);
  const board = { ...list, pledge: list.faction };
  const person = board.candidates[0]!;
  const full = applicants({ ...board, active: board.berths }, 0);
  assert.match(full, /No open berths/);
  assert.match(full, /id="evHire"[^>]*disabled/);
  assert.match(applicants({ ...board, credits: 0 }, 0), /Not enough Credits/);
  assert.doesNotMatch(applicants({ ...board, pledge: factions[1] }, 0), /id="ev(?:Join|Pin|Hire)"/);
  const payment = confirmation({ ...board, credits: 0, offers: 1, replacements: 1 }, person);
  assert.match(payment, /data-pay="credits" disabled/);
  assert.match(payment, /data-pay="offer"/);
  assert.match(payment, /data-pay="replacement"/);
  assert.doesNotMatch(payment, /data-pay="pledge"/);
  assert.doesNotMatch(payment, /insignia/);
  assert.match(payment, /Recruit /);
  assert.match(recruitmentLabel(board), /Your recruiting hall/);
  assert.equal(confirmation({ ...board, active: board.berths }, person), '');
  assert.equal(confirmation({ ...board, pledge: 'Dorset' }, person), '');
  assert.match(applicants({ ...board, pledge: 'Dorset' }, 0), /Bastion Row/);
});

test('board time counts down to the UTC reset and never displays negative time', () => {
  const board = browse(data.commander, factions[2], day);
  assert.equal(deskTime(board.resetsAt, day), '24:00:00');
  assert.equal(deskTime(board.resetsAt, board.resetsAt - 10), '00:00:01');
  assert.equal(deskTime(board.resetsAt, board.resetsAt + 35), '00:00:00');
});

test('the first berth opens the recovered Starfarer separately from new applicants', () => {
  const dataByKey = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => dataByKey.get(key) ?? null,
    setItem: (key: string, value: string) => dataByKey.set(key, value),
  });
  const service = { seed: 0, points: 0, kills: 13 };
  const draft = inspectRecruitBoard(open, 'Rook', 'Crimson', day, service);
  assert.ok(draft.returning);
  assert.equal(draft.returning.call, draft.survivor);
  assert.deepEqual([draft.returning.missions, draft.returning.kills, draft.returning.points], [1, 13, 0]);
  assert.ok(!draft.candidates.some((person) => person.id === draft.returning?.id));
  assert.doesNotMatch(applicants(draft, 2), /evMember|evJoin|evHire/);
  assert.equal(dataByKey.size, 0);
  assert.equal(syncCrew(open, { alias: 'Rook', faction: 'Crimson', survivor: service, earned: 0 }).faction, 'Crimson');
  const hired = inspectRecruitBoard(open, 'Rook', 'Crimson', day, service);
  assert.deepEqual(hired.returning, draft.returning);
  const desk = applicants(hired, 2);
  assert.match(desk, /id="evMember"/);
  assert.ok(desk.includes(draft.returning.call));
  assert.match(desk, /id="evHire"/);
  assert.doesNotMatch(desk, /evJoin|pledge|first berth at no charge/i);
  const other = inspectRecruitBoard(open, 'Rook', 'Crimson', day, { ...service, seed: 13 });
  assert.equal(other.returning, undefined);
  assert.doesNotMatch(applicants(other, 2), /id="evMember"/);
});

test('a conversation shows the current line and advances only through the available greetings', () => {
  assert.match(greeting(data, 0), /1\/2/);
  assert.match(greeting(data, 1), /2\/2/);
  assert.equal(greeting({ ...data, lines: ['A & B'] }, 0), '<span>A &amp; B</span>');
});
