import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import type { Step } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { edges, REF_SCREEN } from './screen.ts';

// Keep the real scene dispatch, projections and caption layout. Record the instructions
// sent to the two actor surfaces and the Keel, without loading a GPU or the weapon atlas.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../arms/sheets.ts')
      return {
        url: 'data:text/javascript,export const ARMORY={},iconAtlas=null,live=null,getTone=()=>0,prepare=()=>{}',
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
const { orbitalLayout } = await import('./quickOrbitals.ts');
const { viewControlLeft } = await import('./viewControl.ts');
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
  beginPath: blank,
  moveTo: blank,
  lineTo: blank,
  closePath: blank,
  fill: blank,
  stroke: blank,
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

test('the same caption identifies the search team, recordings and a fading signal without a commander portrait', () => {
  const text = 'The light is still on.';
  for (const [step, who, tag, detail] of [
    ['survey', 'Okafor', 0, 'SEARCH 04  /  SIGNALS'],
    ['survivors', 'S. OKAFOR', 2, 'PLAYBACK  /  TAG 02  /  SIGNALS'],
    ['survivors', 'Okafor  /  West recorder', 0, 'PLAYBACK  /  WEST RECORDER'],
  ] as const) {
    const f = scene(step);
    const note = { who, text, born: 17, end: 20, ...(tag && { tag }) };
    const run = { ...f.run, sites: [], note };
    setFrame({ ...f, run });
    annunciate();
    assert.ok(labels.includes('S. OKAFOR'));
    assert.ok(labels.includes(text));
    assert.ok(labels.includes(detail));
    assert.equal(labels.includes('MOVE CLOSER'), who.endsWith('recorder'));
    assert.deepEqual(images, []);
    labels.length = 0;
    setFrame({ ...f, run: { ...run, t: note.end } });
    annunciate();
    assert.deepEqual(labels, []);
  }
});

test('combat speech stays above low targets and clear of the camera and open orbital list', () => {
  const line = 'Can’t get a lock. Bring up both ground relays.';
  Object.assign(Crew, { anonymous: () => 'silhouette' });
  for (const screen of [
    REF_SCREEN,
    { width: 934, height: 432, safe: [3, 48, 21, 48] as const },
    { width: 768, height: 576, safe: [8, 0, 12, 0] as const },
    { width: 1024, height: 432, safe: [0, 0, 0, 0] as const },
  ]) {
    for (const touchMode of [false, true]) {
      for (const open of [false, true]) {
        const f = scene('pad');
        const note = { who: 'Venn', text: line, born: 17, end: 20 };
        const sizes: number[] = [];
        let left = 0;
        const ink = {
          ...ctx,
          font: '',
          fillText(s: string) {
            labels.push(s);
            if (this.font.includes('Space')) sizes.push(parseFloat(this.font));
          },
          translate(x: number, y: number) {
            left = x;
            assert.ok(x >= screen.safe[3] + 231);
            assert.ok(y > screen.safe[0] + 53 && y < screen.safe[0] + 70);
          },
          lineTo(x: number) {
            const limit = open ? orbitalLayout(edges(screen), touchMode).left : viewControlLeft();
            assert.ok(left + x <= limit, 'the caption border must clear the active control');
          },
        };
        for (const largeCaptions of [false, true]) {
          setFrame({
            ...f,
            ctx: ink as unknown as Frame['ctx'],
            screen,
            touchMode,
            padMode: !touchMode,
            prefs: { ...f.prefs, largeCaptions },
            run: { ...f.run, note },
          });
          annunciate(open);
        }
        assert.equal(labels.filter((s) => s === 'COMMANDER').length, 2);
        assert.ok(sizes.at(-1)! > sizes[0]!);
        assert.deepEqual(images, ['silhouette', 'silhouette']);
      }
    }
  }
});
