import assert from 'node:assert/strict';
import { test } from 'node:test';
import { founderGlyph } from '../../../shared/crew/marketBanners.ts';
import { body } from '../../../shared/rustForTests.ts';
import type { Commanders } from '../platform/accountMessages.ts';
import { commanderOf, KEPT_AT } from './commanderSelect.ts';
import { controls, hear } from './controls.ts';
import { fileOf, key, LOOK, padOf, runAt, scene, shellAt, VIEW } from './shellForTests.ts';

const JSON_OF = (alias: string) => JSON.stringify(fileOf({ alias, save: 'breach' }));
const answered = () => new Promise((resolve) => setImmediate(resolve));

/** The title with `files` in the slots, the commander screen opened from it. */
async function opened(files: (string | null)[], username: string | null = 'Mariner', online = true) {
  const world = shellAt('title', {}, online);
  world.kept.now = { username, discord: false, files, last: 0 };
  world.clear();
  world.shell.begin();
  await answered();
  const screen = (): Commanders => {
    const menus = world.said.filter((said) => said.kind === 'menu').map((said) => said.menu);
    const last = menus.at(-1);
    assert.equal(last?.kind, 'commanders');
    return last;
  };
  const choose = (action: 'choose' | 'play' | 'delete' | 'retry' | 'back', slot = 0) =>
    world.shell.choose({ kind: 'commander', action, slot });
  /** The room's welcome, as the game hears it: the run made again at the title, and what follows it. */
  const welcomed = () => {
    const { next } = world.shell;
    world.shell.made(runAt('title'), [scene('title', 'title')]);
    if (next === 'go') world.shell.goOn();
    else if (next) world.shell.begin();
  };
  return { ...world, screen, choose, welcomed };
}

test("a file says its commander's name, look and checkpoint; one the rules would not resume says none", () => {
  assert.deepEqual(commanderOf(JSON_OF('Kestrel')), {
    alias: 'Kestrel',
    look: { ...LOOK, headset: 0, outfit: 4 },
    save: 'breach',
    cleared: false,
    level: 1,
    title: 0,
  });
  const paid = { ...fileOf(), haul: { bank: { credits: 10290 } }, title: 9 };
  const { level, title } = commanderOf(JSON.stringify({ ...paid, titles: [9] }))!;
  assert.deepEqual([level, title], [15, 9]);
  assert.equal(commanderOf(JSON.stringify(paid))?.title, 0, 'only one the accounts say is theirs');
  assert.equal(commanderOf(JSON.stringify(paid), [12, 9])?.title, 9, 'as they last said it');
  assert.equal(commanderOf(JSON.stringify({ ...fileOf(), haul: {} }))?.level, 1);
  const intro = { seed: 9, vessel: '', livery: 0, commander: false };
  assert.deepEqual(commanderOf(JSON.stringify(fileOf({ alias: 'Kestrel', save: 'breach', intro })))?.intro, intro);
  // Dressed as they started, whatever a file from when every piece was free names: the soldier, then the officer.
  const met = { ...intro, vessel: 'Moth', commander: true };
  for (const [save, outfit] of [
    ['breach', 4],
    ['boarding', 0],
    ['orbit', 0],
  ] as const)
    assert.equal(commanderOf(JSON.stringify(fileOf({ save, intro: met })))?.look.outfit, outfit, save);
  for (const file of [null, 'null', '{broken', '7', '{}', '{"alias":"a","save":"breach","look":{}}'])
    assert.equal(commanderOf(file), null, String(file));
  assert.equal(commanderOf(JSON.stringify({ ...fileOf(), save: 'toString' })), null);
  // One kept at the intro's old ending resumes at the cut ring, as the rules read it: its slot must not look empty.
  const read = [...body('steps.rs', 'saved_at').matchAll(/"(\w+)" => "(\w+)"/g)].map(([, kept, now]) => [kept!, now]);
  assert.deepEqual(KEPT_AT, Object.fromEntries(read));
  for (const [kept, now] of read) assert.equal(commanderOf(JSON.stringify({ ...fileOf(), save: kept }))?.save, now);
});

test('the title start shows the four slots, whose they are, and the chosen commander dressed', async () => {
  const { screen, asked, said } = await opened([null, JSON_OF('Mariner'), null, null]);
  assert.deepEqual(
    screen().slots?.map((slot) => slot?.alias ?? null),
    [null, 'Mariner', null, null],
  );
  assert.deepEqual([screen().username, screen().chosen, screen().busy], ['Mariner', 0, null]);
  assert.ok(!asked.includes('actor'), 'an empty slot shows no one');
  assert.deepEqual(
    said.filter(({ kind }) => kind === 'practice'),
    [{ kind: 'practice', shown: false, pad: false }],
  );
});

test("the figure shown is met or not by the chosen commander's own story, never the run's", async () => {
  const intro = { seed: 9, vessel: '', livery: 0, commander: false };
  const unmet = JSON.stringify(fileOf({ alias: 'Mariner', save: 'breach', intro }));
  const { choose, figures } = await opened([unmet, JSON_OF('Mariner'), null, null]);
  assert.equal(figures.at(-1)?.intro?.commander, false);
  choose('choose', 1);
  assert.equal(figures.at(-1)?.intro?.commander, true);
});

test('the commander about to be played is past the intro or not by the slot chosen, and by the run with no screen up', async () => {
  const done = fileOf({ alias: 'Mariner', save: 'orbit', cleared: true });
  const { shell, choose, welcomed } = await opened([JSON.stringify(done), null, JSON_OF('Kestrel'), null]);
  const { commanders } = shell;
  assert.equal(commanders.cleared, true);
  choose('choose', 1);
  assert.equal(commanders.cleared, false, 'an empty slot is a new commander');
  choose('choose', 0);
  assert.equal(commanders.cleared, true);
  choose('play', 2);
  assert.equal(commanders.cleared, false, 'while the room is joined again as them');
  welcomed();
  assert.equal(shell.route, '');
  assert.equal(commanders.cleared, false);
  shell.stepped(runAt('title', { saved: done }), []);
  assert.equal(commanders.cleared, true);
});

test("the deck's music is asked for behind the screen, for a commander who goes straight there and for no other", async () => {
  const done = fileOf({ alias: 'Mariner', save: 'orbit', cleared: true });
  const { shell, score, choose, clear } = await opened([JSON_OF('Kestrel'), JSON.stringify(done), null, null]);
  const asked = () => score.some((order) => order.kind === 'fx' && order.voice === 'deck.next');
  choose('choose', 2);
  assert.ok(!asked(), 'neither one still in the intro nor a new one');
  choose('choose', 1);
  assert.ok(asked());
  clear();
  choose('back');
  shell.stepped(runAt('title', { saved: done }), []);
  shell.begin();
  assert.ok(asked(), 'by the file of the run, before the slots are read');
});

test('a commander in another slot joins the room again, and begins only once the room has their file', async () => {
  const { shell, asked, choose, screen, welcomed } = await opened([null, JSON_OF('Mariner'), null, null]);
  choose('choose', 1);
  assert.ok(asked.includes('actor'));
  choose('play', 1);

  assert.ok(asked.indexOf('play 1') < asked.indexOf('rejoin'), 'the slot is set before the join reads it');
  assert.equal(screen().busy, 'entering');
  assert.equal(shell.commanders.crewSlot, null);
  assert.deepEqual(shell.take(), {});
  choose('play', 2);
  assert.ok(!asked.includes('play 2'), 'nothing else is taken while it joins');
  welcomed();
  assert.equal(shell.commanders.crewSlot, 1);
  assert.equal(shell.route, '');
  assert.deepEqual(shell.take(), { acts: ['begin'] });
});

test('an empty slot the room already plays begins at once', async () => {
  const { shell, asked, choose } = await opened([null, null, null, null], null);
  choose('play', 0);
  assert.deepEqual(shell.take(), { acts: ['begin'] });
  assert.ok(!asked.includes('rejoin'));
  assert.equal(shell.route, '');
});

test('the way back stands even while a join is awaited, and the welcome then leaves the title as it is', async () => {
  const { shell, choose, welcomed } = await opened([null, JSON_OF('Mariner'), null, null]);
  choose('play', 1);
  choose('back');
  assert.equal(shell.route, '');
  welcomed();
  assert.equal(shell.route, '');
  assert.deepEqual(shell.take(), {});
});

test('a delete leaves the others; of the commander the room plays, the room is joined again to forget them', async () => {
  const { shell, asked, choose, screen, welcomed } = await opened([JSON_OF('First'), JSON_OF('Second'), null, null]);
  choose('delete', 1);
  assert.equal(screen().busy, 'deleting');
  await answered();
  assert.deepEqual(
    screen().slots?.map((slot) => slot?.alias ?? null),
    ['First', null, null, null],
  );
  assert.equal(screen().chosen, 1);
  assert.ok(!asked.includes('rejoin'));
  choose('delete', 2);
  assert.ok(!asked.includes('remove 2'), 'an empty slot has nothing to delete');
  choose('delete', 0);
  await answered();
  assert.ok(asked.includes('rejoin'));
  welcomed();
  await answered();
  assert.equal(shell.route, 'commanders');
  assert.deepEqual(screen().slots, [null, null, null, null]);
});

/** A title whose room plays the first slot's commander, `files` in the slots. */
async function playing(files: (string | null)[]) {
  const world = await opened(files);
  world.shell.made(runAt('title', { saved: fileOf({ alias: 'First' }) }), []);
  world.shell.begin();
  await answered();
  world.clear();
  return world;
}
const names = (screen: Commanders) => screen.slots?.map((slot) => slot?.alias ?? null);

test('a deleted commander is gone at once, and nothing starts until the room has let them go', async () => {
  const { shell, asked, choose, screen, welcomed } = await playing([JSON_OF('First'), JSON_OF('Second'), null, null]);
  choose('delete', 0);
  await answered();
  assert.ok(asked.includes('rejoin'));
  assert.deepEqual(names(screen()), [null, 'Second', null, null], "the run's own file does not bring them back");
  assert.equal(screen().busy, 'deleting');
  choose('play', 0);
  assert.deepEqual(shell.take(), {}, 'the deleted commander is not started again');
  welcomed();
  await answered();
  assert.deepEqual([names(screen()), screen().busy], [[null, 'Second', null, null], null]);
  choose('play', 0);
  assert.deepEqual(shell.take(), { acts: ['begin'] }, 'a new commander starts in the slot');
});

test('the screen stays up, its slots read, while the room lets a deleted commander go', async () => {
  const { said, choose, screen, welcomed, kept } = await playing([JSON_OF('First'), JSON_OF('Second'), null, null]);
  choose('delete', 0);
  await answered();
  said.length = 0;
  welcomed();
  const menus = () => said.flatMap((each) => (each.kind === 'menu' ? [each.menu] : []));
  assert.deepEqual([names(screen()), screen().busy], [[null, 'Second', null, null], 'deleting']);
  await answered();
  assert.ok(menus().every((menu) => menu?.kind === 'commanders' && menu.slots));
  assert.ok(!said.some(({ kind }) => kind === 'practice'), "nor do the title's own buttons show");
  assert.deepEqual([names(screen()), screen().busy], [[null, 'Second', null, null], null]);
  // Slots that cannot be read again are not shown as if they had been.
  choose('delete', 1);
  await answered();
  kept.now = null;
  welcomed();
  await answered();
  assert.deepEqual([screen().slots, screen().refused], [null, 'No answer. Try again.']);
});

test('left before the room lets a deleted commander go, the slot still starts a new one', async () => {
  const { shell, asked, choose, screen } = await playing([JSON_OF('First'), null, null, null]);
  choose('delete', 0);
  await answered();
  choose('back');
  shell.begin();
  await answered();
  assert.deepEqual(names(screen()), [null, null, null, null]);
  asked.length = 0;
  choose('play', 0);
  assert.deepEqual(shell.take(), {}, "the old run is not the new commander's");
  assert.ok(asked.includes('rejoin'));
});

test('a commander deleted as the player goes back, or whose delete got no answer, never comes back', async () => {
  for (const heard of [true, false]) {
    const { shell, asked, kept, choose, screen } = await playing([JSON_OF('First'), JSON_OF('Second'), null, null]);
    const { now } = kept;
    assert.ok(now);
    const after = { ...now, files: [null, now.files[1] ?? null, null, null] };
    if (!heard) kept.now = null;
    choose('delete', 0);
    if (heard) choose('back');
    else await answered();
    kept.now = after;
    if (heard) shell.begin();
    else choose('retry');
    await answered();
    assert.deepEqual(names(screen()), [null, 'Second', null, null]);
    asked.length = 0;
    choose('play', 0);
    assert.deepEqual(shell.take(), {}, 'the room still holds the deleted commander');
    assert.ok(asked.includes('rejoin'));
  }
});

test('a new commander made in another slot never shows the one the room still plays', async () => {
  const { shell, asked, choose, screen, welcomed } = await playing([JSON_OF('First'), null, null, null]);
  choose('play', 1);
  assert.deepEqual([names(screen()), screen().busy], [['First', null, null, null], 'entering']);
  choose('back');
  shell.begin();
  await answered();
  asked.length = 0;
  choose('play', 0);
  assert.deepEqual(shell.take(), {}, 'the room was asked for the other slot, so it is joined again for this one');
  assert.ok(asked.includes('rejoin'));
  welcomed();
  assert.deepEqual(shell.take(), { acts: ['begin'] });
});

test('files that do not answer say so, and are asked again', async () => {
  const { kept, choose, screen, shell } = await opened([null, null, null, null]);
  const { now } = kept;
  kept.now = null;
  choose('retry');
  await answered();
  assert.deepEqual([screen().slots, screen().refused], [null, 'No answer. Try again.']);
  choose('play', 0);
  assert.deepEqual(shell.take(), {}, 'no commander is started unread');
  kept.now = now;
  choose('retry');
  await answered();
  assert.deepEqual([screen().slots, screen().refused], [[null, null, null, null], null]);
});

test("a signed-in account's new commander takes its username; a guest and a player alone are asked for a name", async () => {
  for (const [username, online, asks] of [
    ['Mariner', true, false],
    [null, true, true],
    [null, false, true],
  ] as const) {
    const { shell, choose } = await opened([null, null, null, null], username, online);
    choose('play', 0);
    shell.take();
    shell.stepped(runAt('account'), [scene('account', 'crossing')]);
    assert.equal(shell.route, asks ? 'account' : '');
    assert.deepEqual(shell.take(), asks ? {} : { acts: [{ account: 'Mariner' }] });
  }
});

test('while the screen is open the practice drills stay away, by button, key and pad, and come back with the title', async () => {
  const { shell, said, choose } = await opened([null, null, null, null]);
  const practice = () => said.findLast(({ kind }) => kind === 'practice');
  controls(shell, null);
  hear(shell, [key('v'), key('b')], VIEW);
  controls(shell, padOf([2]));
  controls(shell, padOf([3]));
  assert.deepEqual(shell.take(), {});
  assert.deepEqual(practice(), { kind: 'practice', shown: false, pad: true });
  choose('back');
  controls(shell, null);
  assert.deepEqual(practice(), { kind: 'practice', shown: true, pad: true });
});

test('Switch commander saves, and the title opens the screen by itself', async () => {
  const { shell, screen, said, clear, kept } = shellSwitching();
  clear();
  shell.choose({ kind: 'switchCommander' });
  assert.deepEqual(shell.take(), { acts: [{ title: true }] });
  // The accounts may not hold the last save yet: the run's own is shown.
  kept.now = { username: 'Kestrel', discord: false, files: [JSON_OF('Kestrel'), null, null, null], last: 0 };
  shell.stepped(runAt('title', { saved: fileOf({ save: 'vault' }) }), [scene('title', 'search')]);
  assert.equal(shell.route, 'commanders');
  await answered();
  assert.equal(screen(said).slots?.[0]?.save, 'vault');
});

function shellSwitching() {
  const screen = (said: ReturnType<typeof shellAt>['said']) =>
    said.findLast((each) => each.kind === 'menu')?.menu as Commanders;
  return { ...shellAt('search'), screen };
}

test('signed out, the room is joined again and the screen opens on the new guest, saying what was done until it closes', async () => {
  const { shell, asked, said, kept } = shellAt('orbit', { paused: true });
  shell.commanders.titled(0, [9]);
  shell.commanders.again('Signed out.');
  assert.equal(shell.commanders.canWearTitle(fileOf({ cleared: true }), 9), false, 'the last account’s');
  assert.deepEqual(asked, ['rejoin']);
  assert.equal(shell.next, 'choose');
  shell.made(runAt('title'), []);
  kept.now = { username: null, discord: false, files: [null, null, null, null], last: 0 };
  shell.begin();
  await answered();
  const screens = () =>
    said.flatMap((each) => (each.kind === 'menu' && each.menu?.kind === 'commanders' ? each.menu : []));
  assert.deepEqual([screens().at(-1)?.note, screens().at(-1)?.username], ['Signed out.', null]);
  shell.commanders.closed();
  shell.commanders.open();
  await answered();
  assert.equal(screens().at(-1)?.note, null);
});

test("a commander Discord keeps the account of is asked a callsign alone, and Settings' asks reach the accounts", async () => {
  const { shell, asked, said, kept } = shellAt('title');
  kept.now = { username: null, discord: true, files: [null, null, null, null], last: 0 };
  shell.begin();
  await answered();
  shell.choose({ kind: 'account', ask: { does: 'read' } });
  assert.equal(asked.at(-1), 'account read');
  shell.stepped(runAt('account'), [scene('account', 'crossing')]);
  const form = said.findLast((each) => each.kind === 'menu' && each.menu !== null);
  assert.deepEqual(form?.kind === 'menu' && form.menu, {
    kind: 'account',
    online: true,
    discord: true,
  });
});

test('a recovered account must choose from its own slots before resuming and cannot inherit Founder', async () => {
  for (const joined of [true, false]) {
    const { shell, kept, asked, clear } = shellAt('title');
    const files = [JSON_OF('First'), null, null, null];
    kept.now = { username: 'First', files, discord: false, last: 0, founder: true };
    shell.begin();
    await answered();
    assert.equal(shell.commanders.founder, true);
    shell.commanders.glyph = founderGlyph;
    clear();
    kept.now = { username: 'Next', files: [null, null, null, null], discord: false, last: 0 };
    shell.commanders.session(1, joined);
    shell.commanders.session(1, false);
    assert.equal(shell.next, 'choose');
    assert.equal(shell.commanders.founder, false);
    assert.equal(shell.commanders.crewSlot, null);
    assert.equal(shell.commanders.glyph, 0);
    assert.equal(shell.commanders.username, null);
    assert.equal(asked.filter((ask) => ask === 'rejoin').length, joined ? 0 : 1);
    shell.made(runAt('title'), [scene('title', 'title')]);
    shell.begin();
    await answered();
    assert.equal(shell.commanders.username, 'Next');
    assert.equal(shell.commanders.founder, false);
  }
});

test('only a title the accounts say is theirs, or no title, can enter the run through pause', () => {
  const { shell } = shellAt('orbit');
  const field = { credits: 0, alloy: 0, medkit: [], plate: [] };
  // Every level there is, which gives none.
  const profile = fileOf({ cleared: true, haul: { field, bank: { ...field, credits: 451_440 } } });
  assert.equal(shell.commanders.canWearTitle(profile, 9), false, 'the accounts have not said');
  shell.commanders.titled(1, [9]);
  assert.equal(shell.commanders.canWearTitle(profile, 9), false, 'another slot’s commander');
  for (const [earned, ok] of [
    [[], false],
    [[21, 9], true],
  ] as const) {
    shell.commanders.titled(0, earned);
    assert.equal(shell.commanders.canWearTitle(profile, 9), ok);
    assert.equal(shell.commanders.canWearTitle(profile, 0), true);
    for (const retired of [7, 8, 10, 26, 255, 12]) assert.equal(shell.commanders.canWearTitle(profile, retired), false);
    assert.equal(shell.commanders.canWearTitle({ ...profile, practice: true }, 9), false);
  }
  shell.commanders.session(1, true);
  assert.equal(shell.commanders.canWearTitle(profile, 9), false, 'another account’s');
});

test('the titles the accounts write in a commander’s file can be worn as soon as the files are read', async () => {
  const { shell, kept } = shellAt('title');
  const file = JSON.stringify({ ...fileOf({ alias: 'Kestrel', cleared: true }), titles: [9] });
  kept.now = { username: 'Kestrel', discord: false, files: [file, null, null, null], last: 0 };
  shell.begin();
  await answered();
  assert.equal(shell.commanders.canWearTitle(fileOf({ cleared: true }), 9), true);
  assert.equal(shell.commanders.canWearTitle(fileOf({ cleared: true }), 12), false);
});
