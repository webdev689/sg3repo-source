import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import type { Step } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// Keep the real scene dispatch, projections and caption layout. Record the instructions
// sent to the two actor surfaces and the Keel, without loading a GPU or the weapon atlas.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../arms/sheets.ts')
      return {
        url: 'data:text/javascript,export const ARMORY={},iconAtlas=null,live=null,requested=null,getTone=()=>0,prepare=()=>{}',
        shortCircuit: true,
      };
    if (specifier === './wristArt.ts')
      return { url: 'data:text/javascript,export const drawWrist=()=>{},wristActor=()=>{}', shortCircuit: true };
    if (specifier === './elsewhere.ts')
      return {
        url: 'data:text/javascript,export const Arms={},Hostiles={},Raum={},Keel={},Crew={},Wreck={}',
        shortCircuit: true,
      };
    return next(specifier, context);
  },
});

const { Crew, Keel } = await import('./elsewhere.ts');
const { paint, annunciate } = await import('./paint.ts');

const look = { face: 1, skin: 4, hair: 3, beard: 1, color: 3, headset: 0, outfit: 0 };
const intro = { seed: 83544, vessel: 'Silent Horizon', livery: 1, commander: false };
const blank = () => {};
const gradient = () => ({ addColorStop: blank });
const images: unknown[] = [];
const labels: string[] = [];
const ctx = {
  save: blank,
  restore: blank,
  scale: blank,
  translate: blank,
  clearRect: blank,
  fillRect: blank,
  createLinearGradient: gradient,
  createRadialGradient: gradient,
  measureText: (s: string) => ({ width: 6 * s.length }),
  drawImage: (image: unknown) => images.push(image),
  fillText: (s: string) => labels.push(s),
};

function scene(s: Step, legacy = false, confirmed = false) {
  labels.length = 0;
  images.length = 0;
  const profile = { alias: 'Kestrel', look, tags: 7, ...(!legacy && { intro: { ...intro, commander: confirmed } }) };
  const run = { step: s, t: 18, age: 1.75, p: { hp: 100, yaw: 0, pitch: 0 }, profile };
  return { ctx, run, profile, g: {}, screen: REF_SCREEN, prefs: { steady: false } } as unknown as Frame;
}

test('the command channel hides both identity and portrait until confirmation, preserving legacy files', () => {
  Object.assign(Crew, {
    commander: 'Venn',
    anonymous: () => 'silhouette',
    portrait: (person: unknown) => person,
  });
  for (const s of ['radio', 'boss'] as const) {
    for (const [legacy, confirmed, image] of [
      [false, false, 'silhouette'],
      [false, true, look],
      [true, false, 'Venn'],
    ] as const) {
      const f = scene(s, legacy, confirmed);
      setFrame({ ...f, run: { ...f.run, note: { who: 'Venn', born: 17, end: 19, text: 'Hold.' } } });
      annunciate();
      assert.deepEqual(images, [image]);
      assert.equal(
        labels.some((line) => line.includes('VENN')),
        legacy,
      );
    }
  }
});

test('the editor, debrief and tag reader keep the same ship, two distinct identities and separate actor surfaces', () => {
  const deck: string[] = [];
  const players: unknown[] = [];
  Object.assign(Keel, {
    ship: (_t: number, registry: boolean) => deck.push(registry ? 'registry' : 'hull'),
    show: () => deck.push('deck'),
  });
  Object.assign(Crew, {
    aboard: (...args: unknown[]) => players.push(args.slice(-3)),
    meet: (...args: unknown[]) => players.push(args.at(-1)),
  });
  const survivor = fieldIdentity(scene('boarding').profile).look;
  assert.notDeepEqual(survivor, look);
  for (const s of ['commission', 'boarding', 'create', 'history', 'meeting'] as const) {
    const f = scene(s, false, s === 'meeting');
    const shown = paint(f);
    assert.equal(shown.bridgeHidden, false);
    assert.equal(shown.screenHidden, true);
    assert.equal(shown.portrait, s === 'create' || s === 'history');
    if (s === 'boarding') assert.ok(labels.includes('SILENT HORIZON'));
  }
  assert.deepEqual(deck, ['registry', 'deck', 'deck', 'deck', 'deck']);
  assert.deepEqual(players, [
    [survivor, look, false],
    [survivor, look, true],
    [survivor, look, true],
    { officer: look, recruit: survivor, speaking: false },
  ]);
  const meeting = scene('meeting', false, true);
  paint({ ...meeting, run: { ...meeting.run, age: 6 } });
  assert.ok(labels.some((line) => line.includes('SILENT HORIZON')));
  assert.ok(!labels.some((line) => line.includes('IRON VOW')));
});
