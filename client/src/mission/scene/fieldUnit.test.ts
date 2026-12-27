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

/** What the arms are drawn with, the codex a little way up, and how far down they have gone. */
function raised(held: object) {
  const drawn: { with: unknown[]; down: number }[] = [];
  let down = 0;
  const set: Record<string | symbol, unknown> = { translate: (_x: number, y: number) => void (down = y) };
  const ctx = new Proxy(set, { get: (_, name) => set[name] ?? (() => ({ addColorStop() {} })) });
  Arms.draw = (...all) => void drawn.push({ with: all, down });
  const run = { t: 5, step: 'operation', p: { x: 0, z: 0, yaw: 0, bob: 0, hp: 50 }, ammo: {}, ...held };
  setFrame({ run, ctx, prefs: { steady: true }, profile: { look: {} }, screen: REF_SCREEN } as unknown as Frame);
  const wrist = { progress: 0.2, clock: 0, tap: -1, raised: true, pins: [], target: -1, zoom: false };
  drawFieldUnit({ ...wrist, tracked: () => -1 } as unknown as Parameters<typeof drawFieldUnit>[0]);
  return drawn;
}

test('what is in hand leaves the view as the codex rises, a utility as well as the gun', () => {
  const kit = { item: { kind: 'medkit', grade: 0, phase: 'use', ms: 200 }, held: true, stock: 1 };
  const drawn = [
    { gun: 'Crimson', utility: kit, dead: 0 },
    { gun: null, utility: kit, dead: 0 },
    { gun: 'Crimson', utility: undefined, dead: 0 },
    { gun: 'Crimson', utility: kit, dead: 1 },
    { gun: null, utility: { ...kit, held: false }, dead: 0 },
  ].flatMap(raised);
  // The pilot and the buffs are the HUD's, which the codex takes the place of.
  assert.deepEqual(
    drawn.map(({ with: [, , , pilot, buffs, utility] }) => [pilot, buffs, utility]),
    [kit, kit, undefined, undefined].map((utility) => [undefined, undefined, utility]),
  );
});

test('a blade goes as far down as its picture is high, which is further than a gun', () => {
  const [gun, blade] = [{}, { blade: { drawn: true, ready: true, action: 'idle', p: 0 } }].map(
    (more) => raised({ gun: 'Crimson', ...more })[0]!.down,
  );
  assert.ok(gun! > 0 && blade! / gun! > 432 / 255, `the blade ${blade} px, the gun ${gun} px`);
});
