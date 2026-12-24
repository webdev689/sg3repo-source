import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { MissionInput } from '../rules/input.ts';
import { missionFrom } from '../rules/mission.ts';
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
const { askedHold, Deployment } = await import('./deployment.ts');
const { landing } = await import('../mission/operations/landings.ts');

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const OPTIONS = { assist: false, story: false, steady: false };
const FILE = { version: 3, alias: 'Mercer', save: 'pad', starter: 'Dorset' };
const pen = {} as FieldG;

const landed = (file: unknown = FILE) => {
  const mission = new Deployment(missionFrom(MODULE), pen, askedHold('?operation=hold&seed=7031')!, file);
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
  assert.equal(askedHold('?operation=hold&seed=7031')!.seed, 7031);
  assert.deepEqual(askedHold('?operation=hold&at=cairn/stone-choir&seed=1'), landing('cairn/stone-choir'));
  assert.equal(askedHold('?operation=hold&at=aurum/crown-spar&seed=9')!.seed, 9, 'a gas giant has no ground');
  assert.equal(askedHold('?operation=other&seed=7031'), undefined);
  assert.equal(askedHold(''), undefined);
  for (const odd of ['?operation=hold', '?operation=hold&seed=-1', '?operation=hold&seed=one'])
    assert.ok(Number.isInteger(askedHold(odd)!.seed), odd);
});

test('the soldier of the file lands as deployed, and a player with none lands armed all the same', () => {
  const { run } = landed().first;
  assert.equal(run.context, 'deployment');
  assert.equal(run.gun, 'Dorset');
  assert.equal(run.profile.alias, 'Mercer');
  assert.equal(landed({ version: 3, alias: 'New', save: 'survey', starter: '' }).first.run.gun, 'Crimson');
});

const PLAYED = { storable: true, online: false, discord: false, settled: true, touch: false, pad: false };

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
  const menu = menuOf({} as Kit, 'defeat', run, run.profile, PLAYED);
  assert.deepEqual(menu, { kind: 'outcome', how: 'down', machine: 100, seconds: run.hold!.t });
  const again = mission.tick({ acts: [{ retry: false }] })!;
  assert.notEqual(again.odds, first.odds);
  assert.equal(again.run.hold!.phase, 'ready');
  assert.equal(again.run.p.hp, 100);
  assert.equal(mission.tick({ acts: [{ title: false }] }), undefined);
});
