import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// The arms, the wrist and their sheets are art; these stand in for them.
const stubs: Record<string, string> = {
  '../arms/sheets.ts': 'export const ARMORY={glyphs:{}},iconAtlas={}',
  './elsewhere.ts': 'export const Arms={},Hostiles={},Raum={},Keel={},Crew={},Wreck={}',
  './wristArt.ts': 'export const drawWrist=()=>{},wristActor={}',
};
registerHooks({
  resolve: (specifier, context, next) =>
    stubs[specifier]
      ? { url: 'data:text/javascript,' + stubs[specifier], shortCircuit: true }
      : next(specifier, context),
});
const { Arms } = await import('./elsewhere.ts');
const { drawFieldUnit } = await import('./fieldUnit.ts');

test('what is in hand leaves the view as the codex rises, a utility as well as the gun', () => {
  const set: Record<string | symbol, unknown> = {};
  const pen = new Proxy(set, { get: (_, name) => set[name] ?? (() => ({ addColorStop() {} })) });
  const wrist = {
    progress: 0.2,
    clock: 0,
    tap: -1,
    raised: true,
    pins: [],
    target: -1,
    zoom: false,
    tracked: () => -1,
  };
  const kit = { item: { kind: 'medkit', grade: 0, phase: 'use', ms: 200 }, held: true, stock: 1 };
  const drawn: unknown[][] = [];
  Arms.draw = (...all) => void drawn.push(all);
  for (const [gun, utility, dead] of [
    ['Crimson', kit, 0],
    [null, kit, 0],
    ['Crimson', undefined, 0],
    ['Crimson', kit, 1],
    [null, { ...kit, held: false }, 0],
  ] as const) {
    const run = { t: 5, step: 'operation', p: { x: 0, z: 0, yaw: 0, bob: 0, hp: 50 }, ammo: {}, gun, utility, dead };
    setFrame({
      ...{ run, ctx: pen, prefs: { steady: true }, profile: { look: {} }, screen: REF_SCREEN },
    } as unknown as Frame);
    drawFieldUnit(wrist as unknown as Parameters<typeof drawFieldUnit>[0]);
  }
  // The pilot and the buffs are the HUD's, which the codex takes the place of.
  assert.deepEqual(
    drawn.map(([, , , pilot, buffs, utility]) => [pilot, buffs, utility]),
    [kit, kit, undefined, undefined].map((utility) => [undefined, undefined, utility]),
  );
});
