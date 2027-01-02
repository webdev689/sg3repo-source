import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { SpeechRun } from '../fieldSpeech.ts';
import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import type { Roles } from '../crew/meet.ts';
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
    if (specifier === '../crew/atlas.ts')
      return {
        url: 'data:text/javascript,export const rig={timing:{walk:{frames:12,ms:80,travelPx:36}}}',
        shortCircuit: true,
      };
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
  setTransform: blank,
  resetTransform: blank,
  getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }),
  clearRect: blank,
  fillRect: blank,
  createLinearGradient: gradient,
  createRadialGradient: gradient,
  measureText: (s: string) => ({ width: 6 * s.length }),
  drawImage: (image: unknown) => images.push(image),
  fillText: (s: string) => labels.push(s),
};
// The darkened corners are painted on a canvas of their own.
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ctx;
} as unknown as typeof OffscreenCanvas;

function scene(s: Step, legacy = false, confirmed = false) {
  labels.length = 0;
  images.length = 0;
  const profile = { alias: 'Kestrel', look, ...(!legacy && { intro: { ...intro, commander: confirmed } }) };
  const run = { step: s, t: 18, age: 1.75, p: { hp: 100, yaw: 0, pitch: 0 }, profile };
  return { ctx, run, profile, g: {}, screen: REF_SCREEN, prefs: { steady: false } } as unknown as Frame;
}

test('loot leaves the field visible, clears the controls and keeps live damage and extraction warnings', () => {
  for (const names of [['Pilot'], ['Pilot', 'Rook']]) {
    const f = scene('operation');
    const times: number[] = [];
    const g = { cam: { yaw: 0 } };
    const field = { draw: (_eye: unknown, t: number) => times.push(t) };
    const run = {
      ...f.run,
      paused: true,
      p: { ...f.run.p, x: 0, z: 0, y: 1.6, hp: 15, inRing: false },
      company: { names },
      hold: { exit: { phase: 'closing', clock: 5, span: 10 } },
      returnToArea: { left: 2, span: 8, bearing: 0 },
      host: [],
      fx: [],
      aim: 0,
      shake: 0,
      hurt: 1,
      incoming: [{ born: 18, loss: 22, bearing: 0 }],
    };
    const frame = {
      ...f,
      g,
      field,
      run,
      looting: true,
      touchMode: true,
      touches: new Map(),
      ctx: { ...ctx, arc: blank, rotate: blank },
    } as unknown as Frame;
    const shown = paint(frame);
    assert.deepEqual(times, [18]);
    assert.equal(shown.screenHidden, false);
    assert.equal(shown.cursor, 'default');
    assert.ok(labels.includes('TRANSMAT LEAVES'));
    assert.ok(labels.includes('Return to mission area'));
    assert.equal(labels.includes('LOW HP'), names.length > 1);
    assert.equal(labels.includes('−22 HP'), names.length > 1);
    assert.ok(!labels.some((text) => /USE|FIRE|JUMP|ORBITAL|PAUSE|SEARCH/.test(text)));
  }
});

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

test('the vessel is over the planet, then its deck, and the two of them keep their own looks from form to form', () => {
  const shown: string[] = [];
  const casts: (readonly [looks: unknown, roles: Roles])[] = [];
  Object.assign(Keel, {
    ship: () => shown.push('registry'),
    show: () => shown.push('deck'),
    over: () => shown.push('space'),
  });
  Object.assign(Crew, { meet: (...args: unknown[]) => casts.push([args[4], args[5] as Roles]) });
  const recruit = fieldIdentity(scene('boarding').profile).look;
  assert.notDeepEqual(recruit, look);
  const at = (step: Step, age: number) => {
    const f = scene(step);
    return paint({ ...f, run: { ...f.run, age } });
  };
  for (const [step, age, view] of [
    ['boarding', 2, 'space'],
    ['boarding', 30, 'deck'],
    ['create', 2, 'deck'],
    ['history', 2, 'deck'],
    ['commission', 2, 'registry'],
    ['foundries', 1, 'space'],
    ['foundries', 10, 'deck'],
    ['pledge', 2, 'deck'],
    ['meeting', 2, 'deck'],
  ] as const) {
    const { bridgeHidden, screenHidden, portrait } = at(step, age);
    assert.equal(shown.at(-1), view, step);
    assert.deepEqual([bridgeHidden, screenHidden], [false, true]);
    assert.equal(portrait, step === 'create' || step === 'history');
  }
  assert.equal(casts.length, 6, 'nobody is drawn over the planet or beside the hull being named');
  for (const [looks] of casts) assert.deepEqual(looks, [look, recruit]);
  // While the player chooses their look, they turn the commander by hand.
  assert.deepEqual(
    casts.map(([, [commander]]) => typeof commander.faces),
    ['number', 'object', 'object', 'number', 'number', 'number'],
  );
});

test('the same caption identifies the search team, recordings and a fading signal without a commander portrait', () => {
  const text = 'The light is still on.';
  for (const [step, who, detail] of [
    ['survey', 'Okafor', 'SEARCH 04  /  SIGNALS'],
    ['survivors', 'Okafor  /  West recorder', 'PLAYBACK  /  WEST RECORDER'],
  ] as const) {
    const f = scene(step);
    const note = { who, text, born: 17, end: 20 };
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

test('the same radio name gets the watch glyph only on a confirmed pilot transmission', () => {
  const f = scene('operation');
  const voice = {
    speaker: 'Kite',
    identity: 'soldier/17',
    channel: 'radio',
    slot: 1,
    take: 8,
    mood: 'relaxed',
  } as const;
  const note = { who: 'Kite [DAWN]', text: 'Hold here.', channel: 'radio' as const, voice, born: 17, end: 19 };
  for (const ai of [false, true]) {
    labels.length = 0;
    const glyph: number[] = [];
    const ink = {
      ...ctx,
      fillRect(x: number, y: number, w: number, h: number) {
        if (x > 13 + note.who.length * 6 && y < 16 && w <= 12 && h <= 12) glyph.push(x);
      },
    };
    setFrame({ ...f, ctx: ink as unknown as Frame['ctx'], run: { ...f.run, note: { ...note, ai } } });
    annunciate();
    assert.ok(labels.includes('KITE [DAWN]'));
    assert.ok(labels.includes(note.text));
    assert.equal(glyph.length > 1, ai);
    assert.equal(labels.includes('SQUAD'), !ai);
  }
});

test('combat speech stays above low targets and clear of Pause and the open orbital list', () => {
  const line = 'Unable to get a lock. Hit those ground relays.';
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
            const limit = open
              ? orbitalLayout(edges(screen), touchMode).left
              : (touchMode ? 715 : 576) + edges(screen).r;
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

test('a radio caption clears the Vault and local guardian warnings, then recovers the field row', () => {
  const screen = { width: 768, height: 432, safe: [9, 37, 14, 29] as const };
  const edge = edges(screen);
  for (const touchMode of [false, true]) {
    for (const step of ['boss', 'exit', 'operation'] as const) {
      const f = scene(step);
      const positions: [number, number][] = [];
      const ink = {
        ...ctx,
        translate(x: number, y: number) {
          positions.push([x, y]);
        },
      };
      const volley = {
        phase: 3,
        start: 17,
        finish: 18.25,
        radius: 1.25,
        tracks: [
          [
            { x: 0, z: 0 },
            { x: 0, z: 0 },
          ],
        ],
      };
      const boss = { kind: 'bulwark', hp: step === 'exit' ? 0 : 87, t: 1, wind: true, volley };
      const note = { who: 'Unit', text: 'Hold position.', born: 17, end: 20 };
      const run = {
        ...f.run,
        age: 0.2,
        host: [boss],
        note,
        p: { ...f.run.p, x: 0, z: 0 },
        expedition: step === 'operation' ? { outcome: null } : undefined,
      };
      setFrame({
        ...f,
        screen,
        ctx: ink,
        touchMode,
        run,
        prefs: { ...f.prefs, largeCaptions: true },
      } as unknown as Frame);
      annunciate();
      assert.ok(positions[0]![0] >= edge.l);
      assert.ok(positions[0]![1] > edge.t + 97);
      if (step === 'operation') {
        run.p.x = 10;
        annunciate();
        assert.equal(positions[1]![1], edge.t + 75);
      }
    }
  }
});

test('Conquest radio clears the impact warning, reticle, deployment, and touch controls', async () => {
  const { OrbitDialogue } = await import('../dialogue.ts');
  const { deploymentTop } = await import('./deploymentHud.ts');
  for (const screen of [
    REF_SCREEN,
    { width: 934, height: 432, safe: [3, 48, 21, 48] as const },
    { width: 768, height: 576, safe: [8, 0, 12, 0] as const },
    { width: 1024, height: 432, safe: [0, 0, 0, 0] as const },
    { width: 768, height: 432, safe: [10, 50, 35, 22] as const },
  ]) {
    const edge = edges(screen);
    for (const touchMode of [true, false])
      for (const open of [true, false])
        for (const largeCaptions of [true, false]) {
          const f = scene('operation');
          const theater = { event: 2, serial: 12, started: 8, ends: 32, target: 2, x: 0, z: 0 };
          const run = {
            ...f.run,
            conquest: { t: 9, ours: 'Jovian', won: null, outcome: null, theater },
            p: { ...f.run.p, x: 3, z: 0 },
            support: { selected: 0, available: [] },
            brought: [{ slot: 20 }],
          };
          const { note } = new OrbitDialogue().read(run as unknown as SpeechRun, false);
          assert.ok(note?.command);
          let left = 0;
          let top = 0;
          const ink = {
            ...ctx,
            translate(x: number, y: number) {
              left = x;
              top = y;
              assert.ok(x >= edge.l + 163);
              assert.ok(y > 216 + edge.y + 12, 'below the reticle and escape arrow');
            },
            lineTo(x: number, y: number) {
              assert.ok(top + y < deploymentTop + edge.b);
              assert.ok(left + x <= (touchMode ? 526 : 576) + edge.r);
              if (open) assert.ok(left + x < orbitalLayout(edge, touchMode, [20]).left);
            },
          };
          setFrame({
            ...f,
            screen,
            ctx: ink,
            touchMode,
            padMode: !touchMode,
            prefs: { ...f.prefs, largeCaptions },
            run: { ...run, note },
          } as unknown as Frame);
          annunciate(open);
          assert.equal(labels[0], 'JOVIAN COMMAND');
          assert.equal(labels.slice(1).join(' '), 'Fleetfall C. Clear 30 m before impact');
          assert.equal(images.length, 0);
        }
  }
});

test('command’s radio stays above the choice of who fights on', async () => {
  const { OrbitDialogue } = await import('../dialogue.ts');
  const p = { x: 3, z: 0, hp: 70, most: 90 };
  const squad = {
    me: 0,
    charges: 0,
    fall: { state: 'down', age: 1 },
    mates: [{ slot: 1, p, out: false, away: false }],
  };
  const theater = { event: 2, serial: 12, started: 8, ends: 32, target: 2, x: 0, z: 0 };
  for (const screen of [REF_SCREEN, { width: 844, height: 390, safe: [0, 47, 21, 47] as const }])
    for (const touchMode of [true, false])
      for (const largeCaptions of [true, false]) {
        const edge = edges(screen);
        const f = scene('operation');
        const run = {
          ...f.run,
          conquest: { t: 9, ours: 'Jovian', won: null, outcome: null, theater },
          p: { ...f.run.p, x: 3, z: 0 },
          support: { selected: 0, available: [] },
          squad,
        };
        const { note } = new OrbitDialogue().read(run as unknown as SpeechRun, false);
        let top = 0;
        const ink = {
          ...ctx,
          translate: (_x: number, y: number) => void (top = y),
          // LAST STAND begins 45 pixels over the first soldier.
          lineTo: (_x: number, y: number) => assert.ok(top + y <= 203 + edge.y, `the caption reaches ${top + y}`),
        };
        setFrame({
          ...f,
          screen,
          ctx: ink,
          touchMode,
          prefs: { ...f.prefs, largeCaptions },
          run: { ...run, note },
        } as unknown as Frame);
        annunciate(false);
        assert.equal(labels[0], 'JOVIAN COMMAND');
        assert.ok(top > edge.t);
      }
});
