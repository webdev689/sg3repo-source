// What the opening says of a store under the sight.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basis, project } from '../render/geometry.ts';
import type { FieldG } from '../render/g.ts';
import type { Run } from '../run.ts';
import { rangeTicks } from './director.ts';
import { type Frame, setFrame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { stores } from './shared.ts';

const kit = stores.find(({ type, out }) => type === 'aid' && !out)!;
/** Whoever stands five metres from the kit and looks straight at it. */
const eye = { x: kit.x, y: 1.6, z: kit.z + 5 };
const look = [0, Math.atan2(0.46 - eye.y, 5)] as const;

/** The labels shown to a player who looks so, their picture turned by `lean` from it. */
function labels([yaw, pitch]: readonly [number, number], lean: readonly [number, number] = [0, 0]) {
  const seen: string[] = [];
  const cam = { ...eye, yaw: yaw + lean[0], pitch: pitch + lean[1], look: [yaw, pitch] as const };
  const g = {
    cam,
    project: (x: number, y: number, z: number) => project(cam, basis(cam), x, y, z, 768, 432),
  } as unknown as FieldG;
  const ctx = { fillText: (text: string) => void seen.push(text), fillRect() {}, save() {}, restore() {} };
  const p = { ...eye, yaw, pitch };
  const run = { step: 'breach', t: 60, repair: -9, note: null, aim: 0, host: [], used: {}, p } as unknown as Run;
  setFrame({ g, ctx, run, prefs: {}, screen: REF_SCREEN, touchMode: false } as unknown as Frame);
  rangeTicks();
  return seen;
}

test('a store’s label shows for as long as the player looks at it, whichever way a cut or a throw leans the view', () => {
  assert.deepEqual(labels(look), ['TRAUMA KIT   +40']);
  assert.deepEqual(labels(look, [0.15, -0.06]), ['TRAUMA KIT   +40']);
  const aside = [look[0] + 0.15, look[1]] as const;
  assert.deepEqual([labels(aside), labels(aside, [-0.15, 0])], [[], []]);
});
