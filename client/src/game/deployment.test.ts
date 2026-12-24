import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missionFrom, type MissionInput } from '../rules/mission.ts';
import type { FieldG } from '../mission/render/g.ts';
import type { Deployment as Sortie } from './deployment.ts';
import type { Kit } from './menuState.ts';

// The soldiers' art is painted on canvases as it is read. Here every stroke does nothing.
const stroke = (canvas: unknown): unknown =>
  new Proxy(() => undefined, {
    get: (_none, name) => (name === 'canvas' ? canvas : name === 'data' ? new Uint8ClampedArray(4) : stroke(canvas)),
    set: () => true,
    apply: () => stroke(canvas),
  });
globalThis.OffscreenCanvas = class {
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  readonly getContext = () => stroke(this);
} as unknown as typeof OffscreenCanvas;
const { menuOf } = await import('./menuState.ts');
const { askedMission, Deployment } = await import('./deployment.ts');
const { landing } = await import('../mission/operations/landings.ts');

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const OPTIONS = { assist: false, story: false, steady: false };
const FILE = { version: 3, alias: 'Mercer', save: 'pad', starter: 'Dorset' };
const pen = {} as FieldG;

const landed = (file: unknown = FILE) => {
  const mission = new Deployment(missionFrom(MODULE), pen, askedMission('?operation=hold&seed=7031')!, file);
  return { mission, first: mission.land(OPTIONS) };
};

/** Plays until `done`, or a tenth of an hour. */
function until(mission: Sortie, input: MissionInput, done: (step: NonNullable<ReturnType<Sortie['tick']>>) => boolean) {
  for (let tick = 0; tick < 60 * 360; tick++) {
    const step = mission.tick(input)!;
    if (done(step)) return step;
  }
  return assert.fail('it never came');
}

test('an address asks for a hold by a place of the galaxy map or by a whole seed', () => {
  assert.equal(askedMission('?operation=hold&seed=7031')!.seed, 7031);
  assert.deepEqual(askedMission('?operation=hold&at=cairn/stone-choir&seed=1'), {
    ...landing('cairn/stone-choir')!,
    ...{ kind: 'hold', level: 1 },
  });
  assert.equal(askedMission('?operation=hold&at=aurum/crown-spar&seed=9')!.seed, 9, 'a gas giant has no ground');
  assert.equal(askedMission('?operation=other&seed=7031'), undefined);
  assert.equal(askedMission(''), undefined);
  for (const odd of ['?operation=hold', '?operation=hold&seed=-1', '?operation=hold&seed=one'])
    assert.ok(Number.isInteger(askedMission(odd)!.seed), odd);
});

test('an address asks for a mission at a difficulty, and never at one there is not', () => {
  for (const kind of ['open', 'hold']) {
    const level = (search: string) => askedMission(`?operation=${kind}&at=juniper/sower-fen${search}`)!.level;
    assert.deepEqual(['&level=3', '', '&level=9', '&level=-2', '&level=x'].map(level), [3, 1, 4, 0, 0]);
  }
});

test('an open mission lands the soldier on its quietest ground, and its end counts the jobs done', () => {
  const mission = new Deployment(missionFrom(MODULE), pen, askedMission('?operation=open&at=juniper/sower-fen')!, FILE),
    { run } = mission.land(OPTIONS);
  assert.equal(run.sortie!.jobs.length, 3);
  assert.equal(run.sortie!.hunted, false);
  const [machine] = run.sortie!.jobs;
  assert.ok(mission.field.route!(run.p, machine!).length > 0, 'nothing leads to the machine');
  const ended = { ...run, sortie: { ...run.sortie!, outcome: 'down' as const } };
  assert.deepEqual(menuOf({} as Kit, 'defeat', ended, run.profile, { storable: true, online: false, discord: false }), {
    ...{ kind: 'outcome', how: 'down', jobs: [0, 3], seconds: run.sortie!.t },
  });
});

test('the soldier of the file lands as deployed, and a player with none lands armed all the same', () => {
  const { run } = landed().first;
  assert.equal(run.context, 'deployment');
  assert.equal(run.gun, 'Dorset');
  assert.equal(run.profile.alias, 'Mercer');
  assert.equal(landed({ version: 3, alias: 'New', save: 'survey', starter: '' }).first.run.gun, 'Crimson');
});

test('a soldier who falls can go again on whole ground, and leaving ends it', () => {
  const { mission, first } = landed();
  const { run, events } = until(mission, {}, (step) => !!step.run.hold!.outcome);
  assert.equal(run.hold!.outcome, 'down');
  assert.ok(
    events.some(({ kind }) => kind === 'defeat'),
    'no menu would open',
  );
  assert.ok(
    events.every(({ kind }) => kind !== 'save'),
    'it wrote to the file',
  );
  const menu = menuOf({} as Kit, 'defeat', run, run.profile, { storable: true, online: false, discord: false });
  assert.deepEqual(menu, { kind: 'outcome', how: 'down', machine: 100, seconds: run.hold!.t });
  const again = mission.tick({ acts: [{ retry: false }] })!;
  assert.notEqual(again.odds, first.odds);
  assert.equal(again.run.hold!.phase, 'ready');
  assert.equal(again.run.p.hp, 100);
  assert.equal(mission.tick({ acts: [{ title: false }] }), undefined);
});
