import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LANDS } from '../../../shared/rooms/rally.ts';
import { TRANSFER } from '../gpu/passage.ts';
import type { FieldG } from '../mission/render/g.ts';
import type { MenuSaid, ScoreCommand } from '../platform/messages.ts';
import { survey } from '../mission/operations/missionAt.ts';
import type { Mission } from '../rules/mission.ts';
import { MissionRoute } from './missionRoute.ts';

function route(load = () => Promise.resolve<[Mission, FieldG]>([{} as Mission, {} as FieldG])) {
  const said: MenuSaid[] = [];
  const score: ScoreCommand[] = [];
  const platform = {
    menus: (message: MenuSaid) => void said.push(message),
    sound: { score: (command: ScoreCommand) => void score.push(command) },
  } as unknown as ConstructorParameters<typeof MissionRoute>[0];
  return { missions: new MissionRoute(platform, load), said, score };
}

test('the old view stays until the scan covers it, then the new one shows and the scan clears', () => {
  const { missions, score, said } = route();
  let swaps = 0;
  missions.cross('Down.', () => swaps++);
  missions.cross('Again.', () => (swaps += 10));
  assert.equal(score.length, 1);
  assert.deepEqual(said, [{ kind: 'announce', text: 'Down.' }]);
  missions.step(TRANSFER.cover - 0.1);
  assert.equal(missions.state, 'crossing');
  assert.equal(swaps, 0);
  missions.step(0.1);
  assert.equal(swaps, 1);
  assert.notEqual(missions.state, 'crossing');
  assert.ok(missions.age >= TRANSFER.cover);
  missions.step(TRANSFER.end);
  assert.equal(missions.age, -1);
  missions.cross('Back.', () => swaps++);
  missions.step(TRANSFER.cover);
  assert.equal(swaps, 2);
});

test('a crossing is held at full cover until what it brings is ready, and told how long it has been', () => {
  const { missions } = route();
  let [swaps, ready] = [0, false];
  const waits: number[] = [];
  missions.cross(
    'Back.',
    () => swaps++,
    (waited) => (waits.push(waited), ready),
  );
  for (let second = 0; second < 4; second++) missions.step(1);
  assert.deepEqual([swaps, missions.state, missions.age], [0, 'crossing', TRANSFER.cover]);
  assert.equal(waits.at(-1), 4);
  ready = true;
  missions.step(0.1);
  assert.equal(swaps, 1);
  missions.step(1);
  assert.ok(missions.age > TRANSFER.cover, 'and the scan clears from there');
});

test('a crossing stopped half way never brings what it was crossing to', () => {
  const { missions } = route();
  missions.cross('Down.', () => assert.fail('it came'));
  missions.stop();
  missions.step(TRANSFER.end);
  assert.equal(missions.age, -1);
});

test('what a mission needs is loaded once, and again after a failure', async () => {
  let loads = 0;
  const { missions, said } = route(() => {
    loads++;
    return loads === 1 ? Promise.reject(Error('offline')) : Promise.resolve([{} as Mission, {} as FieldG]);
  });
  assert.equal(missions.state, 'none');
  const first = missions.prepare();
  void missions.prepare();
  assert.equal(missions.state, 'loading');
  await first;
  assert.equal(missions.state, 'failed');
  assert.equal(said.length, 1);
  await missions.prepare();
  assert.equal(missions.state, 'ready');
  await missions.prepare();
  assert.equal(loads, 2);
});

test('the pen lets go of what it drew a mission with as the player leaves it, and stopping before one is loaded is nothing', async () => {
  let released = 0;
  const pen = { release: () => void released++ } as unknown as FieldG;
  const { missions } = route(() => Promise.resolve([{} as Mission, pen]));
  missions.stop();
  await missions.prepare();
  assert.equal(released, 0);
  missions.leave();
  assert.equal(released, 1);
  missions.stop();
  assert.deepEqual([released, missions.mission], [2, undefined]);
});

test('the roads of a mission are painted while its map is read, a surface a frame, and never on a mission or a crossing', () => {
  let painted = 0;
  globalThis.OffscreenCanvas = class {
    constructor() {
      painted++;
    }
    readonly getContext = () => ({
      createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: () => undefined,
    });
  } as unknown as typeof OffscreenCanvas;
  const surfaces = () => painted;
  const { missions } = route();
  missions.step(0.1);
  assert.equal(surfaces(), 0);
  survey({ at: 'juniper/sower-fen', kind: 'open', level: 0, day: 1, won: 0, cause: null });
  missions.step(0.1);
  assert.equal(surfaces(), 1);
  missions.cross('Down.', () => (missions.mission = {} as MissionRoute['mission']));
  for (let tenth = 0; tenth < 10 * TRANSFER.end + 10; tenth++) missions.step(0.1);
  assert.equal(surfaces(), 1);
  missions.mission = undefined;
  for (let frame = 0; frame < 20; frame++) missions.step(0.1);
  // Up to five kinds of road, and the tracks that wheels wore into its places.
  assert.ok(surfaces() >= 3 && surfaces() <= 6, `${surfaces()} surfaces`);
});

test('a returning commander waits under the scan and can retry a failed or late landing', async () => {
  for (const result of ['loaded', 'failed', 'late']) {
    const { missions, said } = route();
    let down = 0,
      missed = 0;
    let loaded!: () => void, failed!: (error: Error) => void;
    const art = new Promise<void>((resolve, reject) => {
      loaded = resolve;
      failed = reject;
    });
    missions.arrive(
      'Down.',
      () => down++,
      art,
      () => missed++,
    );
    missions.step(TRANSFER.end);
    assert.deepEqual([missions.age, down, missed], [TRANSFER.cover, 0, 0]);
    if (result === 'failed') failed(new Error('offline'));
    else if (result === 'loaded') loaded();
    await new Promise(setImmediate);
    missions.step(result === 'late' ? LANDS : 0.1);
    loaded();
    await new Promise(setImmediate);
    missions.step(TRANSFER.end);
    assert.deepEqual([down, missed, said.length], result === 'loaded' ? [1, 0, 1] : [0, 1, 2]);
    assert.notEqual(missions.state, 'crossing');
  }
});
