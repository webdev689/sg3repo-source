// The ordnance weapons in the hands, frame by frame: their gauges, which run on the mission's clock, the picture that
// makes of them, and where each muzzle stands on the view.
import { detached } from './reload.ts';
import { drawTorch, torchPose } from './flamethrower.ts';
import { guns, type WeaponState } from './guns.ts';
import { drawDrum, drumPose } from './lobber.ts';
import { Board, ordnanceArt } from './ordnanceArt.ts';

const { ceil, min, max } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));

/** The drum starts to turn this long after a shot and is round by the second. */
export const TURN = [0.1, 0.42] as const;
const LONG_AGO = 9;

/** What the weapon shows that the rules do not keep: how far its needle has swung, how hot and burnt its metal is. */
export class Gauges {
  needle = 0;
  pilot = 0;
  heat = 0;
  burnt = 0;
  private swing = 0;
  private gun = '';
  private at = 0;
  private shot = -LONG_AGO;

  /** Seconds since the last shot. */
  since(s: WeaponState): number {
    if (s.gun !== this.gun && s.action !== 'fire') return LONG_AGO;
    return s.action === 'fire' && s.gun === 'Lobber' ? (s.age ?? 0) : clamp(this.at - this.shot, 0, LONG_AGO);
  }
  step(s: WeaponState, clip: string, frame: number): void {
    const now = s.time ?? 0;
    const gap = now - this.at;
    this.at = now;
    const reset = gap < 0 || s.gun !== this.gun;
    const level = clamp((s.ammo ?? 0) / guns[s.gun!]!.mag);
    const seated = !detached(clip, frame);
    if (reset || gap > 0.5) {
      this.needle = seated ? level : 0;
      this.swing = this.pilot = 0;
      if (reset) this.burnt = this.heat = 0;
      else this.heat = max(0, this.heat - gap * 0.16);
      this.shot = now - LONG_AGO;
      this.gun = s.gun!;
    }
    const age = s.age ?? 0;
    if (s.gun === 'Lobber' && s.action === 'fire' && now - age > this.shot + 0.1) {
      this.shot = now - age;
      this.heat = min(1, this.heat + 0.3);
    }
    const press = clip === 'Reload' ? 0 : (s.heavy?.press ?? 0);
    for (let left = clamp(gap, 0, 0.1); left > 0; left -= 1 / 60) {
      const dt = min(left, 1 / 60);
      this.swing += (((seated ? level : 0) - this.needle) * 190 - this.swing * 13) * dt;
      this.needle += this.swing * dt;
      this.pilot = clamp(this.pilot + dt * (seated && level > 0 ? 2.1 : -9));
      this.burnt = min(1, this.burnt + (dt * press) / 30);
      this.heat = clamp(this.heat + dt * (press > 0.2 ? 0.34 * press : -0.16));
    }
  }
}
const gauges = new Gauges();
const board = new Board();

/** The clock the gauges tremble by: four beats a second where the player keeps the picture still. */
const beat = ({ time = 0, steady }: WeaponState) => (steady ? Math.floor(time * 4) / 4 : time);
const torchAt = (s: WeaponState, clip: string, frame: number) =>
  ({
    clip,
    frame,
    time: beat(s),
    aim: s.aim,
    press: clip === 'Reload' ? 0 : (s.heavy?.press ?? 0),
    steady: !!s.steady,
  }) as const;

/** Paints the weapon as frame `frame` of `clip` has it, in hands of `skin`. Its pixels, or none until its pictures
 *  are here. */
export function paintOrdnance(s: WeaponState, clip: string, frame: number, skin: Board['skin']) {
  const art = ordnanceArt();
  if (!art) return;
  gauges.step(s, clip, frame);
  const { heat, needle, pilot, burnt } = gauges;
  board.out.fill(0);
  board.skin = skin;
  board.glow = s.heavy?.lit ?? 0;
  const { ammo = 0, aim } = s;
  if (s.gun === 'Flamethrower') {
    const { mag } = guns['Flamethrower']!;
    const lean = s.heavy?.lean ?? 0;
    drawTorch(board, art, { ...torchAt(s, clip, frame), level: ammo / mag, needle, pilot, heat, burnt, lean });
  } else {
    const since = gauges.since(s);
    const u = (since - TURN[0]) / (TURN[1] - TURN[0]);
    const phase = u <= 0 || u >= 1 ? 0 : clamp(ceil(6 * (1 - u * u * (3 - 2 * u))), 0, 5);
    const sight = s.heavy?.sight;
    drawDrum(board, art, { clip, frame, aim, since, rounds: ammo, phase, heat, steady: !!s.steady, sight });
  }
  return board.out;
}

/** Where the drawn muzzle is, on the cel. */
export function ordnanceMouth(s: WeaponState, clip: string, frame: number): readonly [number, number] | undefined {
  const art = ordnanceArt();
  if (!art) return;
  const { view, dx, dy } =
    s.gun === 'Flamethrower'
      ? torchPose(art, torchAt(s, clip, frame))
      : drumPose(art, { clip, frame, aim: s.aim, since: gauges.since(s), steady: !!s.steady });
  const [x, y] = art.ports[view]!.mouth;
  return [x + dx, y + dy];
}
/** How far ahead of the eye the drawn muzzle is, in the view's own depth, and how wide it is on the cel. */
export function ordnancePort(gun: string, aimed: boolean) {
  const view = gun === 'Flamethrower' ? (aimed ? 'torchSight' : 'torch') : aimed ? 'lobSight' : 'lob';
  return ordnanceArt()?.ports[view];
}
