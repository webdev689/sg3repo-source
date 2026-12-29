import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PIECE } from '../mission/ordnance/clock.ts';
import { enemyRound } from '../mission/ordnance/observer.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import { STRIKE_SOUNDS, type StrikeSound } from '../platform/strikeSounds.ts';
import type { MissionEvent } from '../rules/mission.ts';
import type { OrdnanceEvent, StrikeWork } from '../rules/ordnance.ts';
import { conquest, OPTIONS } from './deploymentForTests.ts';
import type { FieldRun } from './menuState.ts';
import { runAt } from './shellForTests.ts';
import { heardAt, strikeBeds, StrikeTrack } from './strikeTrack.ts';

const work = (slot: number, age: number, fields: Partial<StrikeWork> = {}): StrikeWork => ({
  ...{ slot, age, x: 0, y: 0, z: -30, yaw: 0, seed: 7 },
  ...fields,
});
const happened = (what: OrdnanceEvent['what'], fields: Partial<OrdnanceEvent> = {}) =>
  ({
    ...{ kind: 'ordnance', what, x: 0, y: 0, z: -30, dx: 0, dy: 0, dz: 0, on: '', size: 1, born: 0 },
    ...fields,
  }) as OrdnanceEvent;

/** What the page is told as the ticks of a mission with ordnance pass. */
function listener(brings: Partial<FieldRun> = { brought: [] }) {
  const said: ScoreCommand[] = [];
  const track = new StrikeTrack((command) => said.push(command));
  let time = 3;
  return (works: StrikeWork[], events: MissionEvent[] = [], fields: Partial<FieldRun> = {}) => {
    said.length = 0;
    const ear = { x: 0, z: 0, y: 1.6, yaw: 0 } as FieldRun['p'];
    track.heard(runAt('operation', { p: ear, t: (time += 1 / 30), works, ...brings, ...fields }), events);
    return said.flatMap((command) => (command.kind === 'strike' ? [command.sound] : []));
  };
}
const voices = (sounds: readonly (StrikeSound | 'prepare' | null)[]) =>
  sounds.map((sound) => (sound && typeof sound === 'object' ? sound.voice : sound));
/** What the page builds of several, each a line of the sheet as well. */
const known = (sounds: ReturnType<typeof voices>) => sounds.every((name) => name && STRIKE_SOUNDS.has(name));

test('a place is heard on its own side and as far off as it is', () => {
  const ear = { x: 0, z: 0, yaw: 0 } as FieldRun['p'];
  assert.deepEqual(heardAt(ear, 0, -10), { far: 10, pan: 0 });
  assert.ok(heardAt(ear, 10, 0).pan > 0.99 && heardAt(ear, -10, 0).pan < -0.99);
  assert.ok(heardAt({ ...ear, yaw: Math.PI / 2 }, 0, -10).pan < -0.99, 'the player has turned to the right');
});

test('the sounds are readied as ordnance comes into play, and nothing is said of a mission without any', () => {
  const hear = listener();
  assert.deepEqual(hear([]), ['prepare']);
  assert.deepEqual(hear([]), []);
  assert.deepEqual(listener({})([], [happened('bomb')]), []);
});

test('the Mastiff’s own sheet is asked for once, as one is brought or as another player calls one down', () => {
  const sheet = 'mastiff.sheet';
  const slot = (number: number) => ({ slot: number }) as NonNullable<FieldRun['brought']>[number];
  const own = listener({ brought: [slot(PIECE.artillery), slot(PIECE.mastiff)] });
  assert.deepEqual(voices(own([])), ['prepare', sheet]);
  assert.deepEqual(own([]), []);
  const hear = listener({ brought: [slot(PIECE.artillery)] });
  assert.deepEqual(voices(hear([])), ['prepare']);
  const down = (frame: string) => ({ falls: [{ frame, at: 3, x: 0, z: 0 }] }) as unknown as Partial<FieldRun>;
  assert.ok(!voices(hear([], [], down('panther'))).includes(sheet));
  assert.deepEqual(
    voices(hear([], [], down('mastiff'))).filter((voice) => voice === sheet),
    [sheet],
  );
  assert.ok(!voices(hear([], [], down('mastiff'))).includes(sheet));
  // The page drops all but `prepare` behind an open menu, and a shared mission goes on there.
  const away = listener({ brought: [slot(PIECE.artillery)] });
  away([]);
  for (let i = 0; i < 2; i++) assert.deepEqual(away([], [], { ...down('mastiff'), paused: true }), []);
  const back = voices(away([], [], down('mastiff')));
  assert.equal(back.filter((voice) => voice === sheet).length, 1, 'it is asked for as the menu closes');
});

test('a building is heard to give way, and to strike the ground as its roof does', () => {
  const hear = listener();
  hear([]);
  const said = hear([], [happened('collapse', { size: 26 })]);
  assert.ok(known(voices(said)));
  const strikes = said.find((sound) => sound !== 'prepare' && sound?.voice === 'strike.deep') as StrikeSound;
  assert.ok(Math.abs(strikes.after! - 3.1) < 0.1, String(strikes.after));
  assert.deepEqual(voices(hear([], [happened('torn', { size: 26 })])), ['strike.rubble', 'strike.rock']);
  assert.deepEqual(voices(hear([], [happened('wrecked', { size: 1.5 })])), ['called.ram']);
});

const lane = { x: 0, y: 0, z: -48, dx: 0, dz: 1 } as NonNullable<StrikeWork['lane']>;

test('each piece sounds once as its beacon locks, timed to what is still to come', () => {
  const pieces = [
    [PIECE.artillery, {}, ['strike.thud', 'strike.flyby']],
    [PIECE.strafe, { lane }, ['strike.thud', 'strike.flyby', 'strike.guns']],
    [PIECE.beam, {}, ['strike.thud', 'beam.charge']],
    [PIECE.barrage, {}, ['strike.thud']],
    [PIECE.walking, {}, ['strike.thud']],
    [PIECE.railcannon, {}, ['strike.thud', 'vessel.aim']],
  ] as const;
  for (const [slot, fields, wanted] of pieces) {
    const hear = listener();
    hear([]);
    assert.deepEqual(hear([work(slot, 1.3, fields)]), [], 'it is still in the air');
    const said = hear([work(slot, 1.4, fields)]);
    assert.deepEqual(voices(said), wanted);
    assert.ok(known(voices(said)));
    assert.deepEqual(hear([work(slot, 1.45, fields)]), []);
  }
  const hear = listener();
  hear([]);
  const jet = hear([work(PIECE.artillery, 1.5)])[1] as StrikeSound;
  assert.ok(Math.abs(jet.after! - 1.18) < 1e-9, 'overhead 2.68 s after the call');
});

test('the flyby follows altitude while the beacon thud stays on the ground', () => {
  const bomber = { at: [0, 220, 4], right: [-1, 0, 0], up: [0, 1, 0], nose: [0, 0, -1], crossingY: 151.6 } as const;
  for (const [slot, fields] of [
    [PIECE.artillery, { bomber }],
    [PIECE.strafe, { jet: { ...bomber, left: bomber.nose, other: bomber.nose }, lane }],
  ] as const) {
    const hear = listener();
    hear([]);
    const sounds = hear([work(slot, 1.4, fields)]) as StrikeSound[];
    assert.equal(sounds[0]!.far, 30);
    assert.equal(sounds[1]!.far, Math.hypot(30, 150));
    if (slot === PIECE.strafe) assert.equal(sounds[2]!.far, sounds[1]!.far);
  }
});

test('simultaneous passes start their hit tracks independently when each actually reaches its lane', () => {
  const hear = listener();
  const shot = [1, 30, 0, 0, -1, 0] as const;
  const run = (x: number, age: number, fired: number, flying: number) =>
    work(PIECE.strafe, age, {
      x,
      lane: { ...lane, x },
      fired,
      shots: Array.from({ length: flying }, () => shot),
    });
  hear([]);
  hear([run(2, 1.4, 0, 0), run(-3, 1.4, 0, 0)]);
  assert.deepEqual(hear([run(2, 3, 26, 26), run(-3, 3, 26, 26)]), []);
  const a = hear([run(2, 3.05, 30, 30), run(-3, 3.05, 30, 29)]) as StrikeSound[];
  assert.deepEqual(voices(a), ['strike.hits']);
  assert.ok(a[0]!.pan < 0 && a[0]!.after === 0);
  const b = hear([run(2, 3.6, 65, 64), run(-3, 3.6, 65, 25)]) as StrikeSound[];
  assert.deepEqual(voices(b), ['strike.hits']);
  assert.ok(b[0]!.pan > 0);
  assert.deepEqual(hear([run(2, 3.7, 71, 61), run(-3, 3.7, 71, 27)]), []);
});

test('a strike called while the page was away from the mission is not heard as it catches up, and the next is', () => {
  for (const slot of [PIECE.artillery, PIECE.strafe]) {
    const hear = listener();
    hear([]);
    const missed = work(slot, 5, { lane });
    assert.deepEqual(hear([missed], [], { t: 7.1 }), []);
    assert.deepEqual(hear([missed], [], { t: 7.12 }), []);
    assert.deepEqual(voices(hear([missed, work(slot, 1.4, { seed: 8 })], [], { t: 7.14 }))[0], 'strike.thud');
  }
});

test('what a strike called while the page was away has yet to do is heard as it does it, and once', () => {
  for (const [slot, age, wanted] of [
    [PIECE.strafe, 1.5, { 'strike.flyby': 4.729, 'strike.guns': 2.6 }],
    [PIECE.strafe, 2.7, { 'strike.flyby': 4.729 }],
    [PIECE.artillery, 1.5, { 'strike.flyby': 2.68 }],
    [PIECE.beam, 1.5, {}],
    [PIECE.beam, 6, {}],
    [PIECE.railcannon, 1.5, {}],
  ] as const) {
    const hear = listener();
    hear([]);
    // It takes in what it missed four seconds at a time and then the rest, and the first are long over by the last.
    for (const t of [7.1, 11.1, 13.1]) assert.deepEqual(hear([work(slot, age, { lane, seed: t })], [], { t }), []);
    const now = age + 0.02;
    const said = hear([work(slot, now, { lane, seed: 13.1 })], [], { t: 13.12 }) as StrikeSound[];
    assert.deepEqual(
      Object.fromEntries(said.map(({ voice, after = 0 }) => [voice, Math.round((now + after) * 1000) / 1000])),
      wanted,
      `piece ${slot} at ${age}`,
    );
    assert.deepEqual(hear([work(slot, now + 0.02, { lane, seed: 13.1 })], [], { t: 13.14 }), []);
  }
  // One whose beacon is still in the air by then is heard from its lock, as any other.
  const early = listener();
  early([]);
  for (const age of [1, 1.02]) assert.deepEqual(early([work(PIECE.strafe, age, { lane })], [], { t: 6.1 + age }), []);
  assert.equal(early([work(PIECE.strafe, 1.4, { lane })], [], { t: 7.5 }).length, 3);
  // A jet still to pass far down the lane, which was heard called before the link dropped, is on its way already.
  const hear = listener({ brought: [], p: { x: 0, z: 54, y: 1.6, yaw: 0 } as FieldRun['p'] });
  hear([]);
  assert.equal(hear([work(PIECE.strafe, 1.4, { lane })]).length, 3);
  assert.deepEqual(hear([work(PIECE.strafe, 5, { lane })], [], { t: 7.1 }), []);
  assert.deepEqual(hear([work(PIECE.strafe, 5.02, { lane })], [], { t: 7.12 }), []);
});

test('a motor let go is heard in the mission it was worked hard in, and not in the next', () => {
  const car = (throttle: number) => ({
    ...{ id: 1, frame: 'meerkat', x: 0, z: 0, wrecked: null, running: true, yawRate: 0 },
    ...{ throttle, rpm: 0.6, gear: 2, speed: 10, slip: 0, turret: { fired: null } },
    roam: { arms: 'cannon', grade: [0, 0], contact: 1, springs: Array<number>(10).fill(0) },
  });
  const drives = (t: number, throttle: number) => ({ t, vehicles: [car(throttle)] }) as unknown as Partial<FieldRun>;
  const hear = listener();
  for (const t of [60, 60.02]) hear([], [], drives(t, 1));
  assert.deepEqual(voices(hear([], [], drives(60.04, 0))), ['called.lift']);
  hear([], [], drives(60.06, 1));
  for (const t of [1, 1.02]) assert.deepEqual(hear([], [], drives(t, 0)), [], 'another mission’s vehicle');
});

test('what the rules say happened is heard, from where it did', () => {
  const said: [OrdnanceEvent, string[]][] = [
    [happened('bomb'), ['strike.bomb']],
    [happened('shell'), ['vessel.gun', 'strike.whistle']],
    [happened('shellHit'), ['strike.shell']],
    [happened('slug'), ['vessel.rail']],
    [happened('slugHit'), ['strike.slug']],
    [happened('roundOff'), ['strike.whine']],
    [happened('roundFlesh'), ['strike.thud']],
    [happened('beamOn'), ['beam.slam']],
    [happened('beamOff'), ['beam.stop', ...Array<string>(5).fill('beam.cool')]],
    [happened('ash'), ['fire.catch']],
    [happened('thud', { size: 6 }), ['strike.thud']],
    [happened('thud', { size: 2 }), []],
  ];
  const hear = listener();
  hear([]);
  for (const [event, wanted] of said) {
    const found = hear([], [event]);
    assert.deepEqual(voices(found), wanted, event.what);
    assert.ok(known(voices(found)), event.what);
  }
  assert.deepEqual(hear([], [happened('bomb')], { paused: true }), [], 'a pause says nothing');
});

test('an enemy observer’s guns are heard from their mark, and the vessel’s own from overhead', () => {
  const heard = (army: StrikeWork['army'], slot: number, what: OrdnanceEvent['what']) => {
    const hear = listener();
    hear([]);
    const rounds = [{ x: 0, z: -30, at: 9, gun: 0, salvo: 0, foot: [0, 0, -30] as const }];
    const locks = hear([work(slot, 1.4, { ...(army && { army }) })]);
    const way = army === 'theirs' ? { dx: -0.27, dy: 0.82, dz: 0.51 } : { dx: 0.27, dy: 0.82, dz: -0.51 };
    const fires = hear([work(slot, 8.7, { ...(army && { army }), rounds })], [happened(what, way)]);
    const guns = ([...locks, ...fires] as StrikeSound[]).filter(({ voice }) => voice.startsWith('vessel.'));
    return guns.map(({ voice, far }) => [voice, far]);
  };
  for (const army of ['ours', undefined] as const) {
    assert.deepEqual(heard(army, PIECE.railcannon, 'slug'), [
      ['vessel.aim', 0],
      ['vessel.rail', 12],
    ]);
    assert.deepEqual(heard(army, PIECE.barrage, 'shell'), [['vessel.gun', 0]]);
  }
  assert.deepEqual(heard('theirs', PIECE.railcannon, 'slug'), [
    ['vessel.aim', 30],
    ['vessel.rail', 30],
  ]);
  assert.deepEqual(heard('theirs', PIECE.barrage, 'shell'), [['vessel.gun', 30]]);
});

test('what the beam cuts through is heard falling, and the Railcannon ticks to each enemy it turns to', () => {
  const hear = listener();
  const crack: MissionEvent = { kind: 'fx', name: 'crack', pan: 0, voice: 'crack' };
  const beam = work(PIECE.beam, 5, { foot: [2, 0, -12] });
  hear([beam]);
  assert.deepEqual(voices(hear([beam], [crack])), ['strike.rubble']);
  assert.deepEqual(hear([], [crack]), []);
  const aims = (target: number) => voices(hear([work(PIECE.railcannon, 1.4, { target })]));
  aims(3);
  assert.deepEqual([aims(3), aims(4), aims(4)], [[], ['strike.tick'], []]);
});

test('the beam and the fires are held for as long as they burn, duller from further off', () => {
  const beds = (foot: number, patches: readonly (readonly number[])[] = []) => {
    const works = foot ? [work(PIECE.beam, 5, { foot: [0, 0, -foot] })] : [];
    const fire = { patches } as unknown as NonNullable<FieldRun['fire']>;
    return strikeBeds(runAt('operation', { brought: [], works, fire }));
  };
  assert.deepEqual(beds(0), []);
  const [near, far] = [beds(3), beds(40)];
  assert.deepEqual(
    near.map(({ id }) => id),
    ['beam', 'beamGround'],
  );
  assert.ok(near[0]!.gain > far[0]!.gain && near[0]!.cut! > far[0]!.cut!);
  const both = [40, 3].map((foot, seed) => ({ ...work(PIECE.beam, 5, { foot: [0, 0, -foot] }), seed }));
  const several = strikeBeds(runAt('operation', { brought: [], works: both }));
  assert.deepEqual(several, near, 'of several beams the nearest is held');
  const patch = (z: number) => [0, 0, z, 0, 0, 0, 0, 1];
  const [one, many] = [beds(0, [patch(-2)]), beds(0, [patch(-2), patch(-3), patch(-4)])];
  assert.deepEqual([one[0]!.voice, many.length], ['fire.ground', 1], 'all the fires are one sound');
  assert.ok(many[0]!.gain > one[0]!.gain);
});

test('the rules’ own events say whose a round from orbit is', () => {
  const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
  // Like the vehicle departure test, use fixed plans on the same map. A single opening
  // can leave an observer pinned or without a safe target for the entire first minute.
  const reef = '?operation=conquest&at=calyx/battle-reef&level=4';
  const armies = new Set<string>();
  const kinds = new Set<string>();
  const covered = () => armies.size === 2 && kinds.size === 2;
  for (let battle = 0; battle < 8 && !covered(); battle++) {
    const { mission, rules } = conquest(module, reef, battle);
    mission.land(OPTIONS);
    for (let i = 0; i < 60 * 60 && !covered(); i++) {
      rules.tick({});
      for (const event of rules.events()) {
        if (event.kind !== 'ordnance' || (event.what !== 'shell' && event.what !== 'slug')) continue;
        const piece = event.what === 'shell' ? PIECE.barrage : PIECE.railcannon;
        const call = rules
          .state()!
          .works!.find(
            ({ slot, rounds }) =>
              slot === piece && rounds?.some(({ foot }) => foot?.[0] === event.x && foot[2] === event.z),
          );
        assert.ok(call?.army, `no observer for ${event.what}`);
        assert.equal(enemyRound(event), call.army === 'theirs', `a ${event.what} of ${call.army}`);
        armies.add(call.army);
        kinds.add(event.what);
      }
    }
  }
  assert.deepEqual(armies, new Set(['ours', 'theirs']));
  assert.deepEqual(kinds, new Set(['shell', 'slug']));
});
