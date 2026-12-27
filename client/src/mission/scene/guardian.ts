// A guardian has a single pose in the room. The player's eye never enters its transform.
import { articulatedFrame } from '../hostiles/hostiles.ts';
import { handPrint, footPrint } from '../hostiles/guardianDigits.ts';
import { sculpt } from '../hostiles/guardianMesh.ts';
import { worldNode } from '../hostiles/guardianNodes.ts';
import { Sculpt, type V } from '../hostiles/guardianSculpt.ts';
import type { Model, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { g, prefs } from './frame.ts';
import { groundStamp } from './groundStamp.ts';
import { bulwarkBase, groundAt } from './level.ts';
import { cos, sin, enemySize, clamp } from './shared.ts';
import { floorStamp, hashFloat } from './smoke.ts';

const scale = enemySize.bulwark / 172;
function grain() {
  return floorStamp('guardianStone', 64, 64, (b) => {
    for (let i = 0; i < 4096; i++) {
      const n = hashFloat(i + 1427),
        k = n < 0.055 ? 142 : n < 0.25 ? 201 : n < 0.53 ? 228 : 255;
      b.fillStyle = 'rgb(' + k + ',' + k + ',' + k + ')';
      b.fillRect(i % 64, Math.floor(i / 64), 1, 1);
    }
  });
}

class Shell implements Model {
  readonly texture = grain();
  readonly stream = { revision: 0, low: [-160, 0, -160] as Point, high: [160, 210, 180] as Point };
  private readonly mesh = new Sculpt();
  private key = '';
  private rig?: ReturnType<typeof sculpt>;
  get vertices() {
    return this.mesh.vertices();
  }
  pose(e: Host, action: string, age: number) {
    const form = e.form ?? 'bulwark',
      track = articulatedFrame(action, age, e.mask);
    const phase = e.volley?.phase ?? 0;
    // A tiny change in steering should not rebuild every triangle on a held sample.
    const turn = action === 'walk' ? Math.round((e.travel ?? 0) * 64) / 64 : 0;
    const key = [form, track.action, track.frame, e.mask, phase, turn].join('/');
    if (!this.rig || this.key !== key) {
      this.rig = sculpt(this.mesh, track, form, e.mask, phase, turn);
      this.stream.revision++;
      this.key = key;
    }
    return this.rig;
  }
}
// Snapshot objects are replaced every tick. Keep the two most recent bodies by
// identity, including their final rest poses, without retaining a mission's frames.
const shells = new Map<number, Shell>();
export function drawGuardian(e: Host, yaw: number, action: string, age: number) {
  let shell = shells.get(e.id);
  if (!shell) {
    if (shells.size >= 2) shells.delete(shells.keys().next().value!);
    shell = new Shell();
    shells.set(e.id, shell);
  }
  const m = shell.pose(e, action, age),
    base: Point = [e.x, bulwarkBase(e), e.z];
  const s = sin(yaw) * scale,
    c = cos(yaw) * scale;
  const hit = prefs.steady ? 0 : clamp(e.hurt * 6);
  g.model(shell, [c, 0, -s], [0, scale, 0], [s, 0, c], base, [1.1 + 0.54 * hit, 1.09 + 0.21 * hit, 1.1 + 0.16 * hit]);
  if (e.appearance < 1) return;
  const pad = floorStamp('guardianFoot', 48, 36, (b) => {
    for (let i = 0; i < 48 * 36; i++) {
      const x = i % 48,
        y = Math.floor(i / 48),
        r = ((x - 23.5) / 24) ** 2 + ((y - 17.5) / 18) ** 2;
      if (r > 0.23 + 0.77 * hashFloat(i + 973)) continue;
      b.fillStyle = r < 0.35 ? '#07090f' : '#17161c';
      b.fillRect(x, y, 1, 1);
    }
  });
  const shadow = (p: V, w: number, d: number, height: number) => {
    const [x, , z] = worldNode(p, base, yaw, scale);
    const weight = clamp(1 - height / 28);
    if (weight > 0.09) groundStamp(pad, x, groundAt(x, z) + 0.039, z, w * weight, d * weight, -yaw);
  };
  shadow([0, 0, 0], 2.9, 1.83, 0);
  for (const a of m.legs) {
    const at = footPrint(m, a);
    shadow(at, 0.68, 0.64, at[1]);
  }
  for (const a of m.arms) {
    const at = handPrint(m, a);
    shadow(at, 0.9, 0.57, at[1]);
    if (e.wind || (e.status === 'attack' && !e.dealt)) {
      if (e.mask === (a.s < 0 ? 1 : 2)) continue;
      const u = worldNode(at, base, yaw, scale);
      const color = e.form === 'tyrant' ? '#cf88ff' : e.form === 'ravager' ? '#4fdfe4' : '#ff5734';
      g.glow(...u, 0.79, color, 0.48 * (m.lift + m.drive));
    }
  }
}
