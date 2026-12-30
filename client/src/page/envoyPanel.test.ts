import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archetypeName, FOUNDRY_MODELS } from '../../../shared/armory.ts';
import { lootTier } from '../../../shared/loot.ts';
import { nameOfMark } from '../../../shared/crew/weaponNames.ts';
import { itemName } from '../../../shared/crew/cargo.ts';
import { packSize } from '../../../shared/crew/storage.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { inspectRecruitBoard, type RecruitFaction } from '../../../shared/crew/recruitDesk.ts';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import {
  applicants,
  confirmation,
  deskTime,
  envoyStage,
  greeting,
  recruitmentLabel,
  refreshConfirmation,
} from './envoyPanel.ts';
import { envoyStyle } from './envoyStyle.ts';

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
    assert.match(sheet, /A commander needs a Foundry to recruit here/);
    assert.doesNotMatch(sheet, /evJoin|evPin|evHire|evManifest|data-pay|pledge|aria-label="Health"/i);
    assert.equal(confirmation(board, person), '');
    assert.match(recruitmentLabel(board), /Inspection only/);
  }
});

test('the ID and gear card of every recruit says the size of their pack, which a low screen shows nowhere else', () => {
  const board = browse(data.commander, factions[1], day);
  for (const [index, person] of board.candidates.entries()) {
    const { name, width, height } = packSize(person);
    const card = applicants(board, index).split('id="sfCard"')[1]!;
    assert.ok(card.includes(`<b>Pack</b> · ${name} ${width}×${height}`), person.call);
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
  const packed = { ...board, armoryFull: true as const, offers: 1, replacements: 1 };
  const blocked = applicants(packed, 0);
  assert.match(blocked, /Armory full/);
  assert.match(blocked, /id="evHire"[^>]*disabled/);
  assert.match(applicants({ ...packed, active: board.berths }, 0), /No open berths/);
  assert.equal(confirmation(packed, person), '');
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

test('the hall and payment prompt both show the issued frame and each attachment grade', () => {
  const list = browse(data.commander, 'Jovian', day);
  const board = { ...list, pledge: list.faction };
  const person = board.candidates.find((candidate) => Object.keys(candidate.kit.attachments).length > 0)!;
  const { kit } = person;
  const sheet = applicants(board, board.candidates.indexOf(person));
  for (const html of [sheet, confirmation(board, person)]) {
    assert.ok(html.includes(lootTier(kit.rarity) + ' ' + FOUNDRY_MODELS[person.faction][Math.floor(person.frame / 2)]));
    assert.ok(html.includes(archetypeName(kit.archetype)));
    assert.ok(html.includes(nameOfMark(kit.nameMark)!));
    assert.ok(html.includes(person.armor ? itemName(person.armor.kind) : 'No armor'));
    for (const part of Object.values(kit.attachments))
      assert.ok(html.includes(lootTier(part.tier) + ' ' + itemName(part.item)));
  }
});

test('only the pledged hall offers a daily redraw and the confirmation names the protected candidate', () => {
  const list = browse(data.commander, 'Jovian', day);
  const kept = list.candidates[1]!;
  const board = { ...list, pledge: list.faction, pinned: kept.id, canRefresh: true };
  assert.doesNotMatch(applicants(list, 0), /evRefresh/);
  const now = applicants(board, 0);
  assert.match(now, /id="evRefresh"/);
  assert.match(now, /Refresh 1\/1/);
  const dialog = refreshConfirmation(board);
  assert.ok(dialog.includes(kept.call + ' stays pinned.'));
  assert.match(dialog, /midnight UTC/);
  assert.match(dialog, /evCancel/);
  assert.match(dialog, /data-pay="refresh"/);
  const spent = { ...board, canRefresh: false };
  assert.match(applicants(spent, 0), /id="evRefresh"[^>]*disabled/);
  assert.equal(refreshConfirmation(spent), '');
  assert.equal(refreshConfirmation({ ...board, pledge: 'Dorset' }), '');
});

test('ID and payment explain the incoming serial, its trait gates and the remaining balance', () => {
  const list = browse(data.commander, 'Jovian', day);
  const base = list.candidates[0]!;
  const person = {
    ...base,
    kit: {
      ...base.kit,
      rarity: 2,
      perks: ['Deadeye', 'Momentum'],
      attachments: { mag: { item: 'light' as const, tier: 2 } },
    },
  };
  const board = { ...list, candidates: [person], pledge: list.faction, credits: person.price + 1145 };
  const id = applicants(board, 0).split('id="sfCard"')[1]!;
  assert.match(id, /Rare Light Mag.*\+20% reload speed/);
  assert.match(id, /Deadeye.*Level 5.*weak-point/);
  assert.match(id, /Momentum.*Level 10.*direct kill/);
  const confirm = confirmation(board, person);
  assert.match(confirm, /Deadeye \(Lv 5\).*Momentum \(Lv 10\)/);
  assert.match(confirm, /leaves 1,145/);
  assert.match(confirmation({ ...board, credits: person.price - 12, offers: 1 }, person), /Need 12 more Credits/);
});

test("a desk's paragraphs take the desk's own size, not the title screen's", () => {
  assert.match(envoyStyle, /#envoy p\{font-size:1em\}/);
});

test('an empty utility and a two-slot hire agree across the card and payment dialog', () => {
  const list = browse(data.commander, 'Dorset', day);
  const base = { ...list.candidates[0]!, utility: 'No utility' };
  const person = { ...base, armor: { kind: 'scoutVest' as const, tier: 1 } };
  const board = { ...list, candidates: [person], pledge: list.faction, credits: person.price };
  for (const html of [applicants(board, 0), confirmation(board, person)]) {
    assert.match(html, /No utility/);
    assert.match(html, /Uncommon Scout vest/);
    assert.doesNotMatch(html, /Repair Tool|Medpatches/);
  }
  const limited = { ...board, oneGearSlot: true as const };
  assert.match(applicants(limited, 0), /id="evHire"[^>]*disabled/);
  assert.equal(confirmation(limited, person), '');
  const { armor, ...light } = person;
  assert.ok(armor);
  assert.match(confirmation({ ...limited, candidates: [light] }, light), /data-pay="credits"/);
});
