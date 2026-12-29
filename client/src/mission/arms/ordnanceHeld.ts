// The ordnance weapons in the hands, frame by frame: which of the gun kit's pictures shows and how far it is moved, the
// gauges that run on the mission's clock, and where each muzzle stands on the view.
import { isHeavy, type HeavyGun } from '../../rules/ordnance.ts';
import { LEFT_PAD, prepareWeaponCel, VIEW_STRIDE } from './cel.ts';
import { frame, gait } from './firearmMotion.ts';
import { drawTorch, tremble } from './flamethrower.ts';
import { drawGatling } from './gatling.ts';
import { guns, type WeaponState } from './guns.ts';
import { flashGrade } from './ignition.ts';
import { finishCarrySight } from './lobberSight.ts';
import { drawDrum, drawLadder, finishDrumCounter } from './lobber.ts';
import { Board, DARK, type OrdnanceArt, ordnanceArt, type Place, type Port } from './ordnanceArt.ts';
import { changeLoad, type Loose } from './ordnanceReload.ts';
import { trimOrdnance } from './ordnanceFinish.ts';
import { refineReady } from './readyEdges.ts';
import { grip, lowered } from './traversal.ts';

const { floor, min, max, round } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));

/** When, in a change of magazine, the old one comes away. The new one locks at the gun's `commit`. */
export const OFF = 0.64;
const LONG_AGO = 9;
/** How long the kit's reloads are, in the milliseconds of their own pictures. */
const REEL = 1800;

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
    return s.action === 'fire' && s.gun !== 'Flamethrower' ? (s.age ?? 0) : clamp(this.at - this.shot, 0, LONG_AGO);
  }
  step(s: WeaponState): void {
    const now = s.time ?? 0;
    const gap = now - this.at;
    this.at = now;
    if (gap < 0) this.burnt = 0;
    const age = s.age ?? 0;
    const { mag, commit } = guns[s.gun!]!;
    const level = clamp((s.ammo ?? 0) / mag);
    const seated = s.action !== 'reload' || age < OFF || age >= commit;
    if (gap < 0 || gap > 0.5 || s.gun !== this.gun) {
      this.needle = seated ? level : 0;
      this.swing = this.pilot = 0;
      this.heat = gap > 0 && s.gun === this.gun ? max(0, this.heat - gap * 0.16) : 0;
      this.shot = now - LONG_AGO;
      this.gun = s.gun!;
    }
    if (s.gun !== 'Flamethrower' && s.action === 'fire' && now - age > this.shot + 0.1) {
      this.shot = now - age;
      if (s.gun === 'Lobber') this.heat = min(1, this.heat + 0.3);
    }
    const press = s.action === 'reload' ? 0 : (s.heavy?.press ?? 0);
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

/** What shows of a weapon this frame. */
export interface Stand {
  /** The pictures of it in these hands, which of them shows, where that one's parts are, and how far it is moved. */
  readonly cels: Readonly<Record<string, Place>>;
  readonly view: string;
  readonly port: Port;
  readonly aimed: boolean;
  readonly dx: number;
  readonly dy: number;
  /** Seconds since its last shot, and the clock its gauges tremble by. */
  readonly since: number;
  readonly time: number;
  /** Seconds into a change of magazine, if it is in one, and whether the picture has the new one in it. */
  readonly reload: number | undefined;
  readonly fresh: boolean;
  readonly loose?: Loose | undefined;
}

/** How far a shot throws each weapon, in steps of so many seconds. */
const KICK: Readonly<Partial<Record<HeavyGun, readonly [number, ...(readonly (readonly [number, number])[])[]]>>> = {
  Gatling: [
    0.04,
    [
      [3, 1],
      [1, 0],
    ],
    [
      [4, 1],
      [1, 0],
    ],
  ],
  Lobber: [
    0.036,
    [
      [4, -1],
      [8, -6],
      [9, -8],
      [8, -8],
      [6, -7],
      [4, -5],
      [2, -3],
      [1, -1],
      [0, 1],
      [0, 1],
    ],
    [
      [1, -1],
      [2, -4],
      [2, -6],
      [2, -6],
      [1, -4],
      [1, -3],
      [0, -1],
      [0, 1],
      [0, 1],
    ],
  ],
};
/** The pictures run on this many rows below the cel, which is as far as anything may lift them. */
const SPARE = 8;

/** Which picture shows for `act`, `t` seconds in, and how far the tread, the sight and the shot have moved it. */
export function stand({ guns: drawn }: OrdnanceArt, s: WeaponState, act: string, t: number, tone = 0): Stand {
  const gun = s.gun as HeavyGun;
  const weapon = drawn[gun];
  const since = gauges.since(s);
  // Where the player keeps the picture still, the gauges tremble four times a second.
  const time = s.steady ? floor((s.time ?? 0) * 4) / 4 : (s.time ?? 0);
  const cels = weapon.cels[tone === 6 ? 'steel' : 'skin'];
  if (act === 'Reload') {
    const spec = guns[gun]!;
    const layers = changeLoad(gun, weapon, cels, t, OFF, spec.commit, spec.reload);
    if (layers) return { cels, ...layers, aimed: false, since, time, reload: t };
    const n = frame({ ms: weapon.ms, total: REEL }, (t / guns[gun]!.reload) * REEL);
    const view = 'load' + n;
    const [port, fresh] = [weapon.ports[view]!, n >= weapon.full];
    return { cels, view, port, aimed: false, dx: 0, dy: 0, since, time, reload: t, fresh };
  }
  // Down the sight, or braced.
  const aimed = act.startsWith('A');
  const view = aimed ? 'aim' : 'ready';
  const { ready, aim } = weapon.ports;
  const way =
    gun === 'Lobber' ? (aimed ? [-24, -24] : [-28, 10]) : [0, 1].map((i) => aim!.mouth[i]! - ready!.mouth[i]!);
  const share = aimed ? s.aim - 1 : min(0.5, s.aim);
  const tread = aimed ? [0, 0] : gait(s);
  const [step, ...thrown] = KICK[gun] ?? [1];
  const jolt =
    gun === 'Flamethrower' ? tremble(s.heavy?.press ?? 0, time, aimed) : thrown[aimed ? 1 : 0]?.[floor(since / step)];
  const kick = (!s.steady && jolt) || [0, 0];
  const [dx, low] = [0, 1].map((i) => round(way[i]! * share) + tread[i]! + kick[i]!) as [number, number];
  const port = weapon.ports[view]!;
  const dy = max(-SPARE, low + lowered(act, t));
  return { cels, view, port, aimed, dx, dy, since, time, reload: undefined, fresh: false };
}

const draws = { Gatling: drawGatling, Flamethrower: drawTorch, Lobber: drawDrum } as const;

function plate(w: number, h: number) {
  const pen = new OffscreenCanvas(w, h).getContext('2d')!;
  return { pen, image: pen.createImageData(w, h) };
}
let ready: ReturnType<typeof plate> | undefined;
let wide: ReturnType<typeof plate> | undefined;
let refined: ReturnType<typeof plate> | undefined;
const wideMask = new Uint8Array(VIEW_STRIDE * board.high).fill(1);

// Extend the original cropped edges first. Keep the padded strips and any hand
// or gauge meeting them intact when resolving the moving metal at twice the pitch.
function fineWide(native: Uint8ClampedArray) {
  const fine = (refined ??= plate(VIEW_STRIDE * 2, board.high * 2));
  for (let y = 0; y < board.high; y++) {
    const start = y * board.wide;
    wideMask.set(board.protectedMask.subarray(start, start + board.wide), y * VIEW_STRIDE + LEFT_PAD);
  }
  refineReady(native, VIEW_STRIDE, board.high, fine.image.data, wideMask);
  return fine;
}

/** The ready pictures sit entirely inside the cel. The reload can sweep off either side of it. */
export function drawOrdnance(
  ctx: OffscreenCanvasRenderingContext2D,
  s: WeaponState,
  act: string,
  t: number,
  tone: number,
  art = ordnanceArt(),
) {
  if (!art || !isHeavy(s.gun)) return;
  gauges.step(s);
  const at = stand(art, s, act, t, tone);
  board.out.fill(0);
  board.protectedMask.fill(0);
  board.material.fill(255);
  board.tone = tone;
  board.spill = s.spill ?? DARK;
  board.reloading = at.reload !== undefined;
  const flash = s.gun === 'Gatling' && !s.steady && at.reload === undefined ? flashGrade(at.since) * 0.4 : 0;
  board.glow = (s.heavy?.lit ?? 0) + flash;
  draws[s.gun](board, art, at, s, gauges);
  const [mx, my] = grip(s);
  if (at.view === 'ready') {
    const { pen, image } = (ready ??= plate(384, 216));
    refineReady(board.out, board.wide, board.high, image.data, board.protectedMask);
    trimOrdnance(board, image.data, 384, 0);
    if (s.gun === 'Lobber') {
      finishCarrySight(image.data, 384, 0, at, art);
      finishDrumCounter(image.data, 384, 0, at, board, s.ammo ?? 0);
    }
    pen.putImageData(image, 0, 0);
    ctx.drawImage(pen.canvas, mx * 4, my * 4, 768, 432);
  } else {
    const native = (wide ??= plate(VIEW_STRIDE, 108));
    prepareWeaponCel(board.out, native.image.data);
    const { pen, image } = fineWide(native.image.data);
    trimOrdnance(board, image.data, VIEW_STRIDE * 2, LEFT_PAD);
    if (s.gun === 'Lobber' && !at.aimed) {
      finishCarrySight(image.data, VIEW_STRIDE * 2, LEFT_PAD, at, art);
      finishDrumCounter(image.data, VIEW_STRIDE * 2, LEFT_PAD, at, board, s.ammo ?? 0);
    }
    pen.putImageData(image, 0, 0);
    ctx.drawImage(pen.canvas, (mx - LEFT_PAD) * 4, my * 4, VIEW_STRIDE * 4, 432);
    if (s.gun === 'Lobber' && at.aimed) drawLadder(ctx, at, s);
  }
}

/** Where the drawn muzzle is, on the cel. */
export function ordnanceMouth(s: WeaponState, act: string, t: number): readonly [number, number] | undefined {
  const art = ordnanceArt();
  if (!art) return;
  const { port, dx, dy } = stand(art, s, act, t);
  return [port.mouth[0] + dx, port.mouth[1] + dy];
}
/** How far ahead of the eye the drawn muzzle is, in the view's own depth, and how wide it is on the cel. */
export const ordnancePort = (gun: HeavyGun, aimed: boolean) => ordnanceArt()?.guns[gun].ports[aimed ? 'aim' : 'ready'];
