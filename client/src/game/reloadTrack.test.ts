// How long a reload's sounds are told to take, against how long the reload takes in the real rules.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { weaponStats, type ArmoryChoice } from '../../../shared/armory.ts';
import { openingRecruit } from '../../../shared/crew/recruitRoster.ts';
import { starfarerRecord } from '../../../shared/crew/starfarer.ts';
import { missionFrom, type MissionEvent } from '../rules/mission.ts';
import { OPTIONS } from './deploymentForTests.ts';
import { alone, askedMission, groundOf } from './deployment.ts';
import type { FieldRun } from './menuState.ts';
import { ReloadTrack, type ReloadRun } from './reloadTrack.ts';
import { runAt, shellAt } from './shellForTests.ts';

const TICK = 1 / 60;
const light = { feed: 'light', tuning: { reload: 50 } } as const;

test("a reload's sounds are told to take as long as the reload does, whatever makes it quicker", () => {
  const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
  const place = askedMission('?operation=hold&seed=7031&level=1')!;
  const ground = groundOf(place);
  const barrage: ArmoryChoice = { foundry: 'Dorset', variant: 3, sight: 0, tuning: {} };
  /** The gun in the hands of a soldier who handles it by `handling`, fired and reloaded, or until it reloads itself:
   *  the seconds that took, and what the page was told of it. */
  const reload = (gun: Partial<ArmoryChoice>, handling = '', empties = false) => {
    const record = { ...openingRecruit('Mercer', { seed: 5, points: 0, kills: 0 }), handling };
    const goer = { record: starfarerRecord(record, 'Mercer')!, gun: { ...barrage, ...gun } };
    const play = alone(missionFrom(module), place, { starter: 'Dorset' }, [goer]);
    play.land(ground, OPTIONS);
    const { shell, score } = shellAt('operation');
    const told: { rate?: number; after: number }[] = [];
    let [from, took] = [0, 0];
    for (let tick = 1; tick < 3600 && !took; tick++) {
      play.tick(empties || tick < 30 ? { fire: true } : from ? {} : { acts: ['reload'] });
      const run = runAt('operation', play.state());
      score.length = 0;
      shell.stepped(run, play.events());
      if (run.action === 'reload') from ||= tick;
      else if (from) took = (tick - from) * TICK;
      for (const said of score)
        if (said.kind === 'fx' && said.voice.startsWith('reload')) told.push({ ...said, after: (tick - from) * TICK });
    }
    return { took, told, stock: weaponStats(goer.gun.variant, goer.gun.archetype).reload };
  };
  const cases = {
    'as it is issued': reload({}),
    'with a Light Mag': reload(light),
    'emptied by quick hands, with a Light Mag': reload(light, 'H3', true),
    'by slow hands': reload({}, 'H2'),
    'of a slower cadence': reload({ foundry: 'Jovian', variant: 2, archetype: 'burst' }),
  };
  for (const [name, { took, told, stock }] of Object.entries(cases)) {
    assert.equal(told.length, 1, name);
    const { rate = 1, after } = told[0]!;
    assert.ok(Math.abs(stock / rate - took) < 1.5 * TICK, `${name}: heard for ${stock / rate} s of ${took} s`);
    assert.ok(after < 1.5 * TICK, `${name}: told ${after} s in`);
  }
});

const says = (name: string, spot?: [number, number]): MissionEvent => ({
  ...{ kind: 'fx', name, voice: name, pan: spot ? 0.4 : 0 },
  ...(spot && { at: spot }),
});
const armory = { foundry: 'Dorset', weapon: 'Barrage', variant: 3, sight: 0, reload: 1.6 };
const when = (tick: number, fields: object) =>
  ({ t: 9 + tick * TICK, action: 'reload', act: 0, armory, ...fields }) as unknown as ReloadRun;
const barrage1 = 'reloadBarrage1';

/** What a track says of each run after the event it is told with the first. */
function follow(event: MissionEvent, runs: readonly ReloadRun[]) {
  const track = new ReloadTrack();
  return runs.map((run, index) => {
    const said: unknown[] = [];
    const tell = (sound: { rate: number }) => said.push({ ...sound, rate: Number(sound.rate.toFixed(6)) });
    track.follow(run, index ? [] : [event], tell, () => said.push('cut'));
    return said;
  });
}

test('a reload is told once its own clock has run a tick, past a pause and a jump of its room, or not at all', () => {
  const told = { voice: barrage1, pan: 0, rate: 1.5 * 1.25 };
  const act = (ticks: number) => 1.25 * ticks * TICK;
  const reloading = (tick: number, ticks = tick) => when(tick, { act: act(ticks) });
  assert.deepEqual(follow(says(barrage1), [reloading(0), reloading(1), reloading(2)]), [[], [told], []]);
  assert.deepEqual(follow(says(barrage1), [reloading(0), reloading(0), reloading(1)]), [[], [], [told]], 'a pause');
  const waited = [reloading(0), reloading(1, 0), reloading(2, 1)];
  assert.deepEqual(follow(says(barrage1), waited), [[], [], [told]], 'a clock that stands');
  const jumped = [reloading(0), reloading(2, 1), reloading(2, 1), reloading(3, 2)];
  assert.deepEqual(follow(says(barrage1), jumped), [[], [], [], [told]], 'a jump');
  const again = [reloading(0), when(1, { action: 'fire' }), reloading(2, 0), reloading(3, 1)];
  assert.deepEqual(follow(says(barrage1), again), [[], [], [], [told]], 'a reload its room takes back and gives again');
  const dropped = [reloading(0), when(13, { action: 'equip' }), reloading(14, 0), reloading(15, 1)];
  assert.deepEqual(follow(says(barrage1), dropped), [[], [], [], []], 'a gun put away');
});

test("the player's own reload broken off is heard no further, and one that ends or only flickers is", () => {
  const said = (runs: readonly ReloadRun[]) => follow(says(barrage1), runs).map((all) => all.length);
  const loads = (tick: number, act: number) => when(tick, { act });
  const off = (tick: number) => when(tick, { action: 'idle' });
  const broken = [loads(0, 0), loads(1, TICK), loads(2, 2 * TICK), off(3), off(14), off(15), off(40)];
  assert.deepEqual(said(broken), [0, 1, 0, 0, 0, 1, 0], 'told, then cut once it is gone for good');
  assert.deepEqual(follow(says(barrage1), broken)[5], ['cut']);
  const ended = [loads(0, 0), loads(1, TICK), loads(2, armory.reload - TICK), off(3), off(20)];
  assert.deepEqual(said(ended), [0, 1, 0, 0, 0]);
  const back = [loads(0, 0), loads(1, TICK), off(2), loads(9, 9 * TICK), loads(10, 10 * TICK)];
  assert.deepEqual(said(back), [0, 1, 0, 0, 0], 'taken back by its room and given again');
});

test("the Gatling's reload is told at its own clock's speed, whatever else is carried, and is cut where it is broken off", () => {
  const loads = (tick: number) => when(tick, { act: tick * TICK, gun: 'Gatling' });
  const runs = [loads(0), loads(1), loads(2), when(3, { action: 'equip' }), when(15, { action: 'idle' })];
  const told = { voice: 'reloadGatling', pan: 0, rate: 1 };
  assert.deepEqual(follow(says('reloadGatling'), runs), [[], [told], [], [], ['cut']]);
});

test("another commander's reload is told at the speed of their own, from where it is heard", () => {
  const mate = (slot: number, x: number, act: number, action = 'reload') => ({
    ...{ slot, action, act, p: { x, z: 4 } },
    armory: { ...armory, reload: 2.4 },
  });
  const run = (tick: number) =>
    when(tick, {
      ...{ action: 'idle', armory: { ...armory, reload: 1 } },
      squad: { mates: [mate(1, 20, 0.5), mate(2, 3.6, 0.1 + 1.15 * tick * TICK), mate(3, 3, 0, 'idle')] },
    });
  const said = follow(says(barrage1, [3, 4]), [run(0), run(1)]);
  assert.deepEqual(said, [[], [{ voice: barrage1, pan: 0.4, at: [3, 4], rate: 1.15 }]]);
  assert.deepEqual(follow(says(barrage1, [3, 4]), [when(0, {}), when(1, {})]), [[], []], 'nobody there');
});

test("another commander's reload is told after where the player hears it from", () => {
  const { shell, score } = shellAt('operation');
  const mates = (act: number) => [{ slot: 1, action: 'reload', act, armory, p: { x: 3, z: 4 } }];
  const run = (tick: number) =>
    runAt('operation', { t: 9 + tick * TICK, squad: { mates: mates(tick * TICK) } } as unknown as Partial<FieldRun>);
  score.length = 0;
  shell.stepped(run(0), [says(barrage1, [3, 4])]);
  shell.stepped(run(1), []);
  const told = score.flatMap(({ kind }) => (kind === 'ear' || kind === 'fx' ? [kind] : []));
  assert.deepEqual(told, ['ear', 'fx']);
});

test('the wrist takes the gun hand immediately, even between ordering a reload and hearing it', () => {
  for (const action of ['orbitals', 'throw']) {
    const interrupted = [
      when(0, {}),
      when(1, { act: TICK }),
      when(2, { action }),
      when(3, { action }),
      when(17, { action }),
    ];
    assert.deepEqual(
      follow(says(barrage1), interrupted).map((heard) => heard.length),
      [0, 1, 1, 0, 0],
    );
    assert.deepEqual(follow(says(barrage1), interrupted)[2], ['cut']);
    const dropped = [when(0, {}), when(1, { action }), when(2, {}), when(3, { act: TICK })];
    assert.deepEqual(follow(says(barrage1), dropped), [[], [], [], []]);
    assert.deepEqual(follow(says(barrage1), dropped.slice(1)), [[], [], []], 'a same-tick event cannot play later');
  }
});
