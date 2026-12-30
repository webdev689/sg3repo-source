// The room supplies the live states. Empty clamps remain on the floor,
// severed roots on the walls, and the same pulse travels down the ship.
import { bladePicture } from '../../platform/meleeArt.ts';
import { knocks as impacts } from '../hollowCues.ts';
import type { HollowState } from '../../rules/mission.ts';
import type { G, Picture } from '../render/g.ts';
import type { Run } from '../run.ts';
import { drawGate } from './hollowGate.ts';
import { aperture } from './hollowSignal.ts';
import { fitting, mount } from './ductMount.ts';
import { black, copper, dark, iron, steel, warm, seed, roomLight, sin } from './kit.ts';
import { brass } from './insignia.ts';
import { tiles } from './skins.ts';
import { hand } from './walkStamps.ts';

function salvage(g: G, x: number, z: number, taken: boolean, t: number, lit: number) {
  g.cache('hollow-cradle', () => {
    g.box(x, 0.06, z, 1.43, 0.086, 0.55, iron);
    g.box(x, 0.11, z, 1.39, 0.043, 0.52, steel);
    g.box(x, 0.142, z, 1.32, 0.055, 0.47, black);
    for (const k of [-1, 1]) {
      g.box(x + 0.68 * k, 0.146, z, 0.057, 0.082, 0.43, copper);
      g.box(x, 0.157, z + 0.23 * k, 1.32, 0.04, 0.039, brass);
      g.box(x + 0.33 * k, 0.188, z, 0.087, 0.091, 0.27, dark);
      for (const j of [-1, 1]) {
        g.box(x + 0.56 * k, 0.196, z + j * 0.174, 0.16, 0.06, 0.056, iron);
        g.box(x + 0.56 * k, 0.224, z + j * 0.174, 0.12, 0.011, 0.022, steel);
      }
    }
  });
  if (taken) return;
  const key = 'hollow-steel';
  if (!tiles.has(key)) tiles.set(key, bladePicture('honorblade'));
  // Upright enough to see on the approach, with its spine tilted
  // toward the deck so the edge remains visible while looking down.
  g.tile(
    tiles.get(key)!,
    [x - 0.63, 0.32, z - 0.07],
    [x + 0.63, 0.43, z - 0.07],
    [x + 0.63, 0.26, z + 0.104],
    [x - 0.63, 0.15, z + 0.104],
  );
  for (const k of [-1, 1]) {
    g.box(x + 0.604 * k, 0.21, z + 0.23, 0.164, 0.037, 0.036, warm);
    g.glow(x + 0.604 * k, 0.237, z + 0.245, 0.57, warm, (0.36 + 0.1 * sin(t * 3)) * lit);
  }
  g.glow(x - 0.31, 0.3, z, 0.63, '#ed6337', 0.21 * lit);
  roomLight(g, x, 0.87, z + 0.45, warm, (1.08 + 0.19 * sin(t * 3)) * lit, 5.8);
}

function knocks(g: G, since: number, steady: boolean) {
  for (const [i, { side, z, at: onset }] of impacts.entries()) {
    const dt = since - onset;
    if (dt < 0 || dt > 0.64 || steady) continue;
    const at = mount(z, side);
    const pulse = (1 - dt / 0.64) ** 2;
    const { sheet } = fitting(g, at);
    sheet(0, 1.94, 0.43, 0.55, 0.17, hand(i));
    const p = at(0, 2.13, 0.31);
    g.glow(...p, 1.84, '#ee683d', 0.47 * pulse);
    roomLight(g, ...p, '#ff884c', 0.91 * pulse, 7);
    const r = seed(i + 57);
    for (let k = 0; k < 11; k++) {
      const d = 0.11 + dt * (r() + 0.25);
      g.box(...at(r() - 0.5, 3.64 - 7 * dt * dt - r() * 0.27, d), 0.028, 0.064, 0.041, k % 3 ? iron : warm, dt * 7, k);
    }
  }
}

/** The room starts the ward once Hale is lost. The blast has already opened the way to it by then, so the blade and
 *  the first growth wait there from the blast on. The blade's light comes up when it can be taken. */
const ahead: HollowState = {
  taken: false,
  pickup: false,
  canCut: false,
  cuts: 0,
  threats: 0,
  beat: 0,
  since: 0,
  target: { x: -0.55, z: 426.5 },
  seals: [{ x: 0, y: 0, z: 417, w: 3.2, broken: -1 }],
};
const opened = new Set(['blast', 'aid', 'revive']);

type View = Pick<Run, 'hollow' | 't' | 'rescue'>;
export function drawHollow(g: G, { hollow, t, rescue }: View, steady: boolean, likeness?: () => Picture) {
  const ward = hollow ?? (rescue && opened.has(rescue.phase) ? ahead : undefined);
  if (!ward) return;
  const { taken, target, seals, canCut, beat, since } = ward;
  if (g.cam.z > 405) {
    salvage(g, taken ? -0.55 : target.x, taken ? 426.5 : target.z, taken, steady ? 0 : t, Math.min(1, since / 0.6));
    if (beat === 2) knocks(g, since, steady);
  }
  for (const gate of seals) drawGate(g, gate, t, steady, canCut && gate.z === target.z);
  if (Math.abs(g.cam.z - 335) < 20) {
    aperture(g, t, steady);
    // The suit transmits a frame from ahead of the wearer. A fixed pose
    // stays here even when the soldier walks away or circles the glass.
    if (likeness && (beat === 6 || (beat === 7 && since < 4.2))) {
      const image = likeness();
      g.dirty(image);
      g.tile(image, [4.165, 4.21, 334.27], [4.165, 4.21, 335.73], [4.165, 2.26, 335.73], [4.165, 2.26, 334.27]);
      for (let line = 0; line < 20; line++) {
        const y = 2.3 + line * 0.096 + (steady ? 0 : 0.036 * sin(t * 2));
        g.box(4.15, y, 335, 0.012, 0.011, 1.48, black);
      }
    }
  }
}
