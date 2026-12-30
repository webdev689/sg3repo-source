// A guardian has a single pose in the room. The player's eye never enters its transform.
import { gestureAssault } from '../hostiles/guardianAssault.ts';
import { GuardianBalance } from '../hostiles/guardianBalance.ts';
import { anticipate, playback, guardianFlash } from '../hostiles/guardianPlayback.ts';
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
import { cos, sin, enemySize, clamp, ease } from './shared.ts';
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
  private readonly balance = new GuardianBalance();
  private key = '';
  private stamp = -1;
  private rig?: ReturnType<typeof sculpt>;
  get vertices() {
    return this.mesh.vertices();
  }
  awaken(t: number) {
    const track = articulatedFrame('awaken', t, 0);
    const key = 'awaken/' + track.frame;
    if (!this.rig || this.key !== key) {
      this.rig = sculpt(this.mesh, track, 'bulwark', 0, 0, 0);
      this.stream.revision++;
      this.key = key;
    }
    return this.rig;
  }
  pose(e: Host, action: string, age: number) {
    const form = e.form ?? 'bulwark',
      track = articulatedFrame(action, age, e.mask);
    const phase = e.volley?.phase ?? 0;
    const attack = e.hp > 0 ? e.assault : undefined;
    const movement = playback(attack ? { ...e, age, dealt: attack.beat > 0 } : e, track);
    const key = [
      form,
      e.strain,
      attack?.move,
      attack?.age,
      attack?.beat,
      track.action,
      track.frame,
      e.mask,
      phase,
      movement.time,
      movement.travel,
      movement.rush,
      movement.lead,
      movement.strideTime,
      movement.action,
      e.pursuit,
      e.graft?.x,
      e.graft?.z,
      e.volley?.start,
      e.bearing,
    ].join('/');
    if (!this.rig || this.key !== key || (this.balance.moving && e.t !== this.stamp)) {
      this.stamp = e.t;
      this.rig = sculpt(
        this.mesh,
        {
          ...track,
          ...movement,
          adjust: (m) => {
            if (attack) gestureAssault(attack, m);
            else anticipate(e, m);
            this.balance.apply(e, m);
          },
        },
        form,
        e.mask,
        phase,
        movement.travel,
        e.strain,
      );
      this.stream.revision++;
      this.key = key;
    }
    return this.rig;
  }
}
// Snapshot objects are replaced every tick. Keep the four most recent bodies by
// identity, including their final rest poses, without retaining a mission's frames. Deep Descent can leave three.
const shells = new Map<number, Shell>();
function shellFor(id: number) {
  let shell = shells.get(id);
  if (!shell) {
    if (shells.size >= 4) shells.delete(shells.keys().next().value!);
    shell = new Shell();
    shells.set(id, shell);
  }
  return shell;
}

export function drawGuardian(e: Host, yaw: number, action: string, age: number) {
  const shell = shellFor(e.id);
  draw(shell, shell.pose(e, action, age), yaw, [e.x, bulwarkBase(e), e.z], e);
}

// The dormant shell is visible before the room spawns its combatant. The film's
// lights move with the same sockets that the first shot can hit when control returns.
export function awakenGuardian(t: number, e?: Host) {
  const shell = shellFor(e?.id ?? -1);
  const base: Point = e ? [e.x, bulwarkBase(e), e.z] : [0, 0, -70];
  const yaw = (e?.bearing ?? 0) * ease((t - 0.82) / 0.73);
  const m = shell.awaken(t);
  const palms: Point[] = [];
  draw(shell, m, yaw, base, undefined, palms);
  const points = [m.left, m.right, m.core].map((p) => worldNode(p, base, yaw, scale));
  return { points, palms, yaw };
}

function draw(shell: Shell, m: ReturnType<typeof sculpt>, yaw: number, base: Point, e?: Host, palms?: Point[]) {
  const s = sin(yaw) * scale,
    c = cos(yaw) * scale;
  const hit = e ? guardianFlash(e, prefs.steady) : 0;
  g.model(shell, [c, 0, -s], [0, scale, 0], [s, 0, c], base, [1.1 + 0.54 * hit, 1.09 + 0.21 * hit, 1.1 + 0.16 * hit]);
  if (e && e.appearance < 1) return;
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
    const point = worldNode(p, base, yaw, scale);
    const [x, , z] = point;
    const weight = clamp(1 - height / 28);
    if (weight > 0.09) groundStamp(pad, x, groundAt(x, z) + 0.039, z, w * weight, d * weight, -yaw);
    return point;
  };
  shadow([0, 0, 0], 2.9, 1.83, 0);
  for (const a of m.legs) {
    const at = footPrint(m, a);
    shadow(at, 0.68, 0.64, at[1]);
  }
  for (const a of m.arms) {
    const at = handPrint(m, a);
    const u = shadow(at, 0.9, 0.57, at[1]);
    palms?.push(u);
    if (e && e.hp > 0 && (e.wind || (e.status === 'attack' && !e.dealt))) {
      if (e.mask === (a.s < 0 ? 1 : 2)) continue;
      const color = e.form === 'tyrant' ? '#cf88ff' : e.form === 'ravager' ? '#4fdfe4' : '#ff5734';
      g.glow(...u, 0.79, color, 0.48 * (m.lift + m.drive));
    }
  }
}
