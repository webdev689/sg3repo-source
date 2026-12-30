// Deaths v2 uses a 256 × 128 full cell at pivot 128,96. The rifle, travelling body, fragments
// and deposits are already in the cell. The same 60 native pixels as the standing soldier equal 1.85 m.
import { scavenged } from './scavenger.ts';
import type { Army } from '../../rules/enemies.ts';
import type { G, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { beneath, laid } from '../scene/level.ts';
import { bloodCel } from './blood.ts';
import { interrupt } from './aftermathFinish.ts';
import { dressed } from './aftermathLook.ts';
import { pose, short } from './aftermathPack.ts';
import { FallSet } from './aftermathSet.ts';
import { Cels } from './cels.ts';
import { soldierLook, TAKES } from './soldierLooks.ts';

const scale = 1.85 / 60;
const armies: Partial<Record<Army, FallSet>> = {};
// The relay's 128 dead can all lie in one view, each in a cell of its own.
const cels = new Cels<number>(256, 128, 144);

/** Loads an army's falls as the player's blood setting has them. */
export async function loadAftermath(blood: boolean, army: Army = 'Dorset') {
  const falls = (armies[army] ??= new FallSet(army));
  if (!falls.shown) await falls.load(blood);
}
export const dropAftermath = (army: Army) => delete armies[army];
/** Follows the setting, each frame a soldier of the army is drawn, and first has the army's other looks fetched. No
 *  mission waits for those, and they are large: what waits on the falls has the rest it waits for before it asks. */
export const followBlood = (blood: boolean, army: Army) => armies[army]?.follow(blood);

// Project the contact under the travelled boots, knees or torso. A detached
// weapon or a blood trail should never drag the shadow across the landing.
function contact(rgba: Uint32Array) {
  let weight = 0,
    sum = 0;
  for (let i = 80 * 256; i < 101 * 256; i++) {
    const c = rgba[i]!;
    if (!c || (c & 255) > ((c >>> 16) & 255) * 1.3) continue;
    const x = (i % 256) - 128;
    if (Math.abs(x) > 68) continue;
    weight++;
    sum += x;
  }
  return weight ? sum / weight : 0;
}

// Turned left for right about the pivot's own column.
function turn(rgba: Uint32Array) {
  for (let y = 0; y < 32768; y += 256)
    for (let x = 1; x < 128; x++) {
      const kept = rgba[y + x]!;
      rgba[y + x] = rgba[y + 256 - x]!;
      rgba[y + 256 - x] = kept;
    }
}

/** Whose falls he falls by: his army's, or Dorset's until they are loaded. */
const armyOf = ({ rifle }: Host): Army => (rifle && armies[rifle.faction]?.shown ? rifle.faction : 'Dorset');

/** The cell a fallen soldier shows, and how far his body has travelled from where he stood, in pixels. */
function cell(g: G, shown: NonNullable<FallSet['shown']>, e: Host, dir: number, blood: boolean) {
  const p = pose(e, e.mirror ? (8 - dir) & 7 : dir);
  const look = soldierLook(e.id, e.rifle),
    take = p.index < short ? (e.take ?? 0) : 0;
  const cut = p.elapsed < 0 ? '' : [p.background, p.elapsed, e.finishZone, e.finishSide, blood].join('/');
  const worn = shown.ranks ? `${look}/${take}` : '';
  const army = armyOf(e);
  const data = dressed(shown.pack, shown.ranks, look, TAKES[army], take);
  const sprays = blood && p.elapsed >= 0 && p.elapsed < 16;
  const spray = (ctx: OffscreenCanvasRenderingContext2D) => {
    const side = e.finishSide === 1 ? 0 : 1;
    const site = { head: 0, arm: 3 + 2 * side, leg: 7 + 2 * side, gut: 2, chest: 1, blast: 1 }[e.finishZone!];
    const target = data.anchors(p)[site]!;
    const drops = bloodCel('spray', (e.finishZone === 'blast' ? 6 : 4) + side, p.elapsed, 96);
    ctx.setTransform(e.mirror ? -1 : 1, 0, 0, 1, e.mirror ? 257 : 0, 0);
    ctx.drawImage(drops, Math.round(target.x) - 128, Math.round(target.y) - 50);
    ctx.resetTransform();
  };
  return cels.get(
    g,
    [army, !!e.rifle?.straggler, p.index, !!e.mirror, shown.blood, worn, cut].join(','),
    (rgba) => {
      if (p.elapsed < 0) data.copy(p.index, rgba);
      else interrupt(data, p, e, rgba, blood);
      const drift = p.index >= short && p.elapsed < 0 ? data.anchors(p)[2]!.x - 128 : contact(rgba);
      if (e.rifle?.straggler) scavenged(rgba);
      if (e.mirror) turn(rgba);
      return e.mirror ? -drift : drift;
    },
    sprays ? spray : undefined,
  );
}

/** A single pose sample per frame, independent of client render rate and player position; the shot's spray
 * and any limb it takes off with it where `blood` is shown. */
export function drawAftermath(g: G, e: Host, y: number, dir: number, blood: boolean) {
  const shown = armies[armyOf(e)]?.shown;
  if (!shown) throw Error(`${armyOf(e)}'s falls are still loading`);
  const { ink, note: drift } = cell(g, shown, e, dir, blood);
  const cx = e.x + drift * scale * Math.cos(g.cam.yaw);
  const cz = e.z + drift * scale * Math.sin(g.cam.yaw);
  const w = e.fall === 'gib' ? 0.32 : 0.35 + Math.min(1, e.age * 1.45) * 0.32;
  const bottom = y + 0.018 - 32 * scale;
  const [ground, rise] = beneath(cx, y + 0.018, cz, w);
  g.contact(cx, ground, cz, w, w * 0.68, 0.68, undefined, rise);
  g.cast(ink, e.x, bottom, e.z, 256 * scale, 128 * scale, 'fall');
  g.sprite(ink, e.x, bottom, e.z, 256 * scale, 128 * scale, laid(e.x, e.z, y + 0.046));
}

/** Each drop continues from its world-space release point even if the shooter turns. The
 * simulation retires it at terrain contact and leaves a permanent seep mark there. */
export function drawBleeding(g: G, e: Host, time: number) {
  for (const b of e.drops ?? []) {
    const age = time - b.born;
    if (age < 0) continue;
    const at = (f: number): Point => [b.x + b.vx * f, b.y + b.vy * f - 6.6 * f * f, b.z + b.vz * f];
    const neck = at(Math.max(0, age - 0.021));
    g.rod(at(Math.max(0, age - 0.056)), neck, 0.011, '#73142a', 4);
    g.rod(neck, at(age), 0.021, '#ad2637', 4);
  }
}
