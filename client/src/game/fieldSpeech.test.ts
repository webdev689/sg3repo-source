import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { personalities } from '../../../shared/crew/fieldSources.ts';
import { OrbitDialogue, type Performed } from '../mission/dialogue.ts';
import { fieldWords, type Incident } from '../mission/fieldSpeechWords.ts';
import type { MissionEnemy } from '../rules/enemies.ts';
import type { MissionEvent } from '../rules/mission.ts';
import type { OrdnanceEvent } from '../rules/ordnance.ts';
import type { Fall, SquadState, Squadmate } from '../rules/squad.ts';
import type { FieldRun } from './menuState.ts';
import { runAt, shellAt } from './shellForTests.ts';

const members = ['Pragmatist', 'Guardian', 'Loner'].map((personality, i) => ({
  ...starfarerRecord(openingRecruit('Vale', { seed: 41 + i, points: 0 }), 'Vale')!,
  call: ['Rook', 'Ash', 'Rain'][i]!,
  personality,
}));
const player = runAt('operation').p;
const down: Fall = { state: 'down', by: null, age: 0.02 };
const mate = (slot: number, fall: Fall | null, more: Partial<Squadmate> = {}): Squadmate =>
  ({
    slot,
    fall,
    out: false,
    p: { ...player, x: slot * 2, hp: fall ? 0 : 80, most: 100 },
    action: 'idle',
    gun: 'Jovian',
    armory: { foundry: 'Jovian', variant: 0, shot: -1 },
    hurt: 0,
    kills: 0,
    trace: null,
    ...more,
  }) as Squadmate;
const party = (fall: Fall | null = null, more: Partial<SquadState> = {}): SquadState => ({
  me: 0,
  fall: null,
  out: false,
  mates: [mate(1, null), mate(2, fall)],
  given: 3,
  charges: 3,
  said: null,
  pointed: null,
  hot: false,
  aid: null,
  ...more,
});
const exit = { phase: 'locked', x: 10, z: 5, clock: 0, span: 30, radius: 5 } as const;
const hold = { phase: 'ready', core: { x: 0, z: 0 }, exit, gates: [], outcome: null } as unknown as NonNullable<
  FieldRun['hold']
>;
const expedition = { exit, warning: null, outcome: null, charge: null, opened: false } as unknown as NonNullable<
  FieldRun['expedition']
>;
const combat = (t: number, extra: Partial<FieldRun> = {}) =>
  runAt('operation', { t, age: t, kills: 0, members, squad: party(), hold, context: 'deployment', ...extra });
const guardian = (extra: Partial<MissionEnemy> = {}) =>
  ({
    kind: 'bulwark',
    hp: 120,
    id: 10,
    appearance: 1,
    t: 2,
    x: 3,
    z: 2,
    status: 'attack',
    hurt: 0,
    ...extra,
  }) as MissionEnemy;
const supply = (reserve: number, rounds = 20, foundry: 'Crimson' | 'Dorset' = 'Crimson') =>
  ({ gun: foundry, armory: { reserve, rounds, foundry, weapon: 'test', capacity: 400 } }) as Partial<FieldRun>;

function hear(initial: Partial<FieldRun> = {}) {
  const radio = new OrbitDialogue();
  const tick = (t: number, extra: Partial<FieldRun> = {}, wrist = false, events: readonly MissionEvent[] = []) =>
    radio.read(combat(t, { ...initial, ...extra }), wrist, events);
  assert.equal(tick(0).note, null);
  return tick;
}

test('a nearby standing Guardian sees a casualty once, the patient answers on recovery and the wrist drops the line', () => {
  const tick = hear();
  const fallen = { squad: party(down) };
  const first = tick(0.1, fallen);
  assert.equal(first.note?.voice?.slot, 1);
  assert.equal(first.note?.voice?.identity, 'soldier/' + members[1]!.seed);
  assert.equal(first.note?.voice?.channel, 'radio');
  assert.equal(first.say, 'Ash · Stay with me.');
  assert.deepEqual(tick(0.1, fallen), { note: first.note, say: '' });
  assert.deepEqual(tick(0.2, fallen), { note: first.note, say: '' });
  assert.equal(tick(0.3, fallen, true).note, null);
  assert.equal(tick(0.4, fallen).note, null);
  assert.equal(tick(0.5, { squad: party({ ...down, state: 'revive', by: 0 }) }).note, null);
  const up = tick(0.6).note!;
  assert.equal(up.voice?.slot, 2);
  assert.equal(up.voice?.mood, 'injured');
  assert.equal(up.who, 'Rain');
  assert.equal(tick(0.7, { squad: party(null, { mates: [mate(1, null), mate(2, null, { away: true })] }) }).note, null);
});

test('the bearer confirms only a completed lift, and an interrupted carry cannot continue the caption', () => {
  const tick = hear({ squad: party(down) });
  const lift = { ...down, by: 1, state: 'lift' } as const;
  assert.equal(tick(0.1, { squad: party(lift) }).note, null);
  const carrying = tick(0.2, { squad: party({ ...lift, state: 'carry' }) }).note!;
  assert.equal(carrying.voice?.slot, 1);
  assert.equal(carrying.voice?.mood, 'exhausted');
  assert.equal(tick(0.3, { squad: party({ ...lift, state: 'lower' }) }).note, null);
});

test('active Bulwark, fallen soldier and recording preempt one another in priority order, never as a backlog', () => {
  const tick = hear({ expedition });
  for (const [i, foe] of [
    guardian({ form: 'ravager' }),
    guardian({ t: -1 }),
    guardian({ pursuit: 'sleep' }),
    guardian({ z: 65 }),
    guardian({ status: 'idle' }),
  ].entries())
    assert.equal(tick((i + 1) / 10, { host: [foe] }).note, null);
  const contact = { host: [guardian()] };
  const seen = tick(0.6, contact);
  assert.match(seen.note!.text, /Bulwark/);
  assert.equal(tick(0.7, contact).say, '');
  assert.equal(tick(0.8, { ...contact, squad: party(down) }).note?.who, 'Rook');
  const note: Performed = { who: 'B. Ren', channel: 'recording', text: 'Last one.', born: 0.9, end: 1.1 };
  assert.equal(tick(0.9, { ...contact, note }).note, note);
  assert.equal(tick(1.2, contact).note, null);
  assert.equal(tick(1.3, { host: [guardian({ id: 11 })] }).note, null, 'no chorus from a second spawn');
});

test('a late join, pause behind a live menu, Last Stand and leaving the mission cannot impersonate another recruit', () => {
  const tick = hear({ squad: party(down) });
  assert.equal(tick(0.1).note, null);
  assert.equal(tick(0.2, { paused: true, squad: party() }).note, null);
  assert.equal(tick(0.3, { squad: party() }).note, null);
  const next = party(null, { me: 1, mates: [mate(0, down), mate(2, null)] });
  assert.equal(tick(0.4, { squad: next }).note, null);
  const issued = tick(0.5, { squad: next, ...supply(41) }).note;
  assert.equal(issued, null);
  const low = tick(0.6, { squad: next, ...supply(40) }).note;
  assert.equal(low?.voice?.slot, 1);
  assert.equal(low?.voice?.channel, 'near');
  assert.equal(tick(0.7, { squad: next, dead: true }).note, null);
  assert.equal(tick(0.8, { squad: next, members: [] }).note, null);
  assert.equal(tick(9, { squad: next }).note, null);
  assert.equal(tick(0.2, { squad: next }).note, null);
});

test('a warning needs a falling real supply, irrespective of heat, reload or the last shot in a magazine', () => {
  const tick = hear(supply(42));
  assert.equal(tick(0.1, supply(41, 0)).note, null);
  assert.equal(tick(0.2, supply(41, 30)).note, null);
  const low = tick(0.3, supply(40, 29)).note;
  assert.equal(low?.voice?.slot, 0);
  assert.equal(tick(0.4, supply(39, 28)).say, '');
  assert.equal(tick(0.5, supply(120)).note, null);
  assert.equal(tick(0.6, supply(38)).note, null, 'replenishing cannot immediately retrigger');
  const others = hear(supply(40, 1, 'Dorset'));
  assert.equal(others(0.1, supply(10, 31, 'Dorset')).note, null);
  assert.ok(others(0.2, supply(10, 30, 'Dorset')).note);
  const belt = (Gatling: number, pack = 0) => ({
    gun: 'Gatling' as const,
    ammo: { Gatling },
    heavy: { spares: 0, pack },
  });
  const heavy = hear(belt(20));
  assert.equal(heavy(0.1, belt(14, 2)).note, null);
  assert.equal(heavy(0.2, belt(20)).note, null);
  assert.ok(heavy(0.3, belt(14)).note);
});

test('zero is real, a different weapon or changed capacity never inherits an ammunition warning', () => {
  const last = hear(supply(1));
  assert.equal(last(0.1, supply(0)).note?.text, 'I’m out of ammo!');
  const previous = hear(supply(55));
  assert.equal(previous(0.1, supply(2, 0, 'Dorset')).note, null);
  assert.equal(previous(0.2, supply(15, 0, 'Crimson')).note, null);
  const changed = hear(supply(43));
  const refit = supply(40);
  assert.equal(changed(0.1, { ...refit, armory: { ...refit.armory!, capacity: 500 } }).note, null);
  const unknown = hear();
  assert.equal(unknown(0.1, supply(0)).note, null);
});

test('an actual nearby shot raises a voice while a far or old shot cannot mask an injured delivery', () => {
  const check = (x: number, fired: number, health = 90) => {
    const tick = hear(supply(41));
    const rifle = { fired } as NonNullable<MissionEnemy['rifle']>;
    return tick(0.1, { ...supply(40), p: { ...player, hp: health }, host: [guardian({ kind: 'soldier', rifle, x })] })
      .note?.voice?.mood;
  };
  assert.equal(check(4, 0.1), 'aggressive');
  assert.equal(check(45, 0.1), 'nervous');
  assert.equal(check(4, -1), 'nervous');
  assert.equal(check(5, 0.1, 20), 'injured');
});

const hit: OrdnanceEvent = {
  kind: 'ordnance',
  what: 'shellHit',
  x: 0,
  z: -3,
  y: 0,
  dx: 0.27,
  dy: 0.82,
  dz: -0.51,
  on: 'soil',
  size: 0,
  born: 0.1,
};
const wound = { p: { ...player, hp: player.hp - 8 }, incoming: [{ born: 0.1, bearing: 0, loss: 8 }] };

test('splash needs allied origin, actual health loss and matching impact time and bearing', () => {
  const check = (event: OrdnanceEvent, extra: Partial<FieldRun> = wound) => hear()(0.1, extra, false, [event]).note;
  assert.equal(check(hit)?.voice?.mood, 'aggressive');
  assert.equal(check({ ...hit, dx: -0.27 }), null);
  assert.equal(check({ ...hit, what: 'bomb' }), null);
  assert.equal(check({ ...hit, born: 0.07 }), null);
  assert.equal(check({ ...hit, z: 3 }), null);
  assert.equal(check({ ...hit, what: 'tankShell' }), null);
  assert.equal(check(hit, { ...wound, p: player }), null);
  assert.equal(check(hit, { ...wound, incoming: [] }), null);
  const observer = {
    slot: 8,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    seed: 13,
    age: 10.01,
    army: 'ours' as const,
    landed: [{ x: 0, z: -3, gun: 0, salvo: 0, at: 10, foot: [0, 0, -3] as [number, number, number] }],
  };
  assert.equal(check(hit, { ...wound, works: [observer] }), null);
  assert.ok(check(hit, { ...wound, works: [{ ...observer, age: 12 }] }));
  const bomb = { slot: 5, age: 3.41, x: 0, z: -3, y: 0, yaw: 0, seed: 13 };
  assert.ok(check({ ...hit, what: 'bomb' }, { ...wound, works: [bomb] }));
  assert.equal(check({ ...hit, what: 'bomb' }, { ...wound, works: [{ ...bomb, army: 'theirs' }] }), null);
});

test('a hard fight earns a breath in the lull, cancelled on fresh contact and absent in the dark', () => {
  for (const [hard, indoor] of [
    [true, false],
    [false, false],
    [true, true],
  ] as const) {
    const tick = hear(indoor ? { expedition } : {});
    const host = [guardian({ kind: 'husk' })];
    const kills = hard ? 5 : 1;
    for (let n = 1; n <= 22; n++) assert.equal(tick(n / 2, { host, kills }).note, null);
    for (let n = 23; n < 34; n++) assert.equal(tick(n / 2, { kills }).note, null);
    const line = tick(17, { kills }).note;
    assert.equal(!!line, hard && !indoor);
    assert.equal(tick(17.1, { host, kills }).note, null);
    assert.equal(tick(17.2, { kills }).note, null);
  }
});

test('all eight service personalities have distinct first reactions, then rotate without repeating a line', () => {
  for (const incident of ['down', 'bulwark', 'up', 'carried', 'low', 'blast', 'breath'] satisfies Incident[]) {
    const words = new Set<string>();
    for (const personality of personalities) {
      const takes = Array.from({ length: 4 }, (_entry, i) => fieldWords(incident, personality, 103, i, false).text);
      assert.equal(new Set(takes).size, 4);
      words.add(takes[0]!);
    }
    assert.equal(words.size, 8);
    assert.equal(fieldWords(incident, '', 123, 0, true).mood, 'injured');
  }
});

test('Shell delivers the actual impact through one timestamped voice, one caption and one announcement', () => {
  const { shell, score, said, clear } = shellAt('operation', combat(0));
  clear();
  shell.stepped(combat(0.1, wound), [hit]);
  shell.stepped(combat(0.2, wound), []);
  const voices = score.flatMap((event) => (event.kind === 'blurb' && event.line ? [event.line] : []));
  assert.equal(voices.length, 1);
  assert.equal(voices[0]?.identity, 'soldier/' + members[0]!.seed);
  assert.equal(voices[0]?.text, shell.run?.note?.text);
  assert.equal(voices[0]?.channel, 'near');
  assert.equal(said.filter((event) => event.kind === 'announce' && event.text.includes(voices[0]!.text)).length, 1);
});

test('Company catch-up consumes incident edges without broadcasting old casualties or blasting the announcement bus', () => {
  const { shell, score, said, clear } = shellAt('operation', combat(0));
  clear();
  const fallen = { squad: party(down) };
  shell.stepped(combat(0.1, fallen), [], true);
  shell.stepped(combat(0.2, fallen), [], false);
  const caughtUp = shell.run?.note;
  assert.equal(caughtUp, null);
  assert.equal(
    score.some((event) => event.kind === 'blurb' && event.line),
    false,
  );
  assert.equal(
    said.some((event) => event.kind === 'announce' && event.text.includes('Ash')),
    false,
  );
  shell.stepped(combat(0.3), []);
  assert.equal(shell.run?.note?.who, 'Rain');
  assert.equal(score.filter((event) => event.kind === 'blurb' && event.line).length, 1);
});

test('same-time corrections retain a frozen valid speaker, then cut a withdrawn or replaced speaker without a replay', () => {
  const tick = hear();
  const fallen = { squad: party(down) };
  const first = tick(0.1, fallen);
  assert.equal(first.note?.who, 'Ash');
  assert.equal(tick(0.1, { ...fallen, paused: true }).note, first.note);
  const lost = party(null, { mates: [mate(1, null, { away: true }), mate(2, down)] });
  assert.deepEqual(tick(0.1, { squad: lost }), { note: null, say: '' });
  assert.equal(tick(0.2, fallen).note, null);
  const other = hear();
  assert.ok(other(0.1, fallen).note);
  assert.equal(other(0.1, { ...fallen, members: members.with(1, members[0]!) }).note, null);
  const changed = hear({ squad: party(down) });
  assert.equal(changed(0.1, { members: members.with(2, members[0]!) }).note, null);
});

test('carrying and casualty calls follow the specific patient even when another soldier is already down', () => {
  const tick = hear();
  const initial = party(down, { fall: down });
  assert.equal(tick(0.1, { squad: initial }).note?.who, 'Ash');
  const left = party(null, { fall: down, mates: [mate(1, null), mate(2, down, { out: true })] });
  assert.equal(tick(0.2, { squad: left }).note, null);
  const carry = { ...down, state: 'carry', by: 1 } as const;
  assert.equal(
    tick(0.3, { squad: party(null, { fall: carry, mates: [mate(1, null), mate(2, down, { out: true })] }) }).note?.who,
    'Ash',
  );
  assert.equal(tick(0.3, { squad: party(carry, { fall: down }) }).note, null);
});

test('a busy casualty cooldown leaves room for a new boss warning on the same tick', () => {
  const tick = hear();
  assert.ok(tick(0.1, { squad: party(down) }).note);
  assert.equal(tick(0.2, { squad: party({ ...down, state: 'revive', by: 1 }) }).note, null);
  const both = party(null, { fall: down, mates: [mate(1, null), mate(2, { ...down, state: 'revive', by: 1 })] });
  assert.match(tick(0.3, { squad: both, host: [guardian()] }).note!.text, /Bulwark/);
});

test('a distant allied hit cannot claim a same-bearing wound, even on exactly the same tick', () => {
  for (const [what, range] of [
    ['shellHit', 12.1],
    ['slugHit', 4.1],
    ['lob', 3.8],
  ] as const) {
    assert.equal(hear()(0.1, wound, false, [{ ...hit, what, z: -range }]).note, null);
    assert.ok(hear()(0.1, wound, false, [{ ...hit, what, z: -3 }]).note);
  }
  const bomb = { slot: 5, age: 3.41, x: 0, z: -3, y: 0, yaw: 0, seed: 13 };
  assert.equal(
    hear()(0.1, { ...wound, works: [{ ...bomb, army: 'ours' }] }, false, [{ ...hit, what: 'bomb' }]).note,
    null,
  );
  assert.ok(hear()(0.21, { ...wound, works: [{ ...bomb, age: 3.52 }] }, false, [{ ...hit, what: 'bomb' }]).note);
});

test('weapon changes and refills end the old warning, including a refill still below the low-ammo threshold', () => {
  const tick = hear(supply(41));
  assert.ok(tick(0.1, supply(40)).note);
  assert.equal(tick(0.2, supply(2, 1, 'Dorset')).note, null);
  const dry = hear(supply(1));
  assert.equal(dry(0.1, supply(0)).note?.text, 'I’m out of ammo!');
  assert.equal(dry(0.2, supply(1)).note, null);
  const changed = hear(supply(41));
  assert.equal(changed(0.1, { ...supply(40), members: members.with(0, members[1]!) }).note, null);
});

test('a clock correction resets future cooldowns, and an expired dispatch releases the exact boundary tick', () => {
  const tick = hear();
  const same = { age: 0 };
  assert.ok(tick(0.2, { ...same, squad: party(down) }).note);
  assert.equal(tick(0.1, same).note, null);
  const note = { who: 'Dispatch', text: 'Stand by.', born: 0.1, end: 0.2 };
  assert.equal(tick(0.2, { ...same, note, squad: party(down) }).note?.who, 'Ash');
});

test('a calm line stops as soon as the extraction changes phase', () => {
  const tick = hear();
  const host = [guardian({ kind: 'husk' })];
  for (let n = 1; n <= 22; n++) tick(n / 2, { host, kills: 6 });
  for (let n = 23; n < 34; n++) tick(n / 2, { kills: 6 });
  assert.ok(tick(17, { kills: 6 }).note);
  assert.equal(tick(17.1, { kills: 6, hold: { ...hold, exit: { ...exit, phase: 'arriving' } } }).note, null);
});

test('the death of the announced Bulwark stops its warning even beside another idle Bulwark', () => {
  const tick = hear();
  const active = guardian({ id: 0 });
  const idle = guardian({ id: 9, status: 'idle' });
  assert.match(tick(0.1, { host: [active, idle] }).note!.text, /Bulwark/);
  assert.equal(tick(0.2, { host: [idle, active] }).say, '');
  assert.equal(tick(0.3, { host: [idle, { ...active, status: 'death', hp: 0 }] }).note, null);
});

test('an interrupted dispatch announces once on a live channel, and stays silent after death', () => {
  const tick = hear();
  const radio = { note: { who: 'Dispatch', text: 'Stand by.', born: 0.1, end: 2 } };
  assert.deepEqual(tick(0.1, radio, true), { note: null, say: '' });
  assert.equal(tick(0.2, radio).say, 'Dispatch · Stand by.');
  assert.deepEqual(tick(0.3, radio, true), { note: null, say: '' });
  assert.deepEqual(tick(0.4, radio), { note: radio.note, say: '' });
  assert.deepEqual(tick(0.5, { ...radio, dead: true }), { note: null, say: '' });
});
