// First person samples the passenger pass of the paired rescue at the same
// distance and time. There is no second pose clock to restart on a view change.
import { canvas, type Pen } from '../crew/pen.ts';
import type { Projected } from '../render/g.ts';
import type { Tone } from './sheets.ts';
import type { Run } from '../run.ts';
import { liftSeconds, releaseWeight, takeWeight, type CarryAction } from '../recovery.ts';
import { clamp, ease, hypot, mix, sin } from '../scene/shared.ts';
import { cradle, floor, loadedStep, pickupFrame, type Contacts } from './carryBody.ts';

type State = Pick<Run, 't'> & { p: Pick<Run['p'], 'vx' | 'vz' | 'bob'> };
export function carryMotion({ t, p }: State, steady: boolean, action: CarryAction | undefined) {
  if (!action) return;
  const { phase, age } = action;
  const lower = phase === 'lower';
  const carry = phase === 'carry';
  const at = carry ? liftSeconds : lower ? takeWeight + (releaseWeight - age) * (1.68 / 1.54) : age;
  const moving = carry && !steady && hypot(p.vx, p.vz) > 0.09;
  const slot = moving ? 32 + loadedStep(p.bob) : at >= 1.8 ? 44 : pickupFrame(age, lower);
  // Fingers pass the near silhouette before the wrists turn. A small delay
  // between hands lets the right forearm settle under his upper back first.
  const reach = ease((at - 0.09) / 0.4);
  const slide = ease((at - 0.37) / 0.32);
  const pass = ease((at - takeWeight) / 0.64);
  // The native rig bends his knees during the lift. Pull him closer from
  // first contact so he grows even as the head-to-boot span shortens.
  const fold = ease((at - takeWeight) / 0.96);
  const settle = ease((at - 1.25) / 0.47);
  const breath = steady ? 0 : sin(t * 2.4) * settle;
  return { slot, reach, slide, pass, fold, settle, breath };
}
type Motion = NonNullable<ReturnType<typeof carryMotion>>;
export function carryPlane(m: Motion, deck: Projected, w: number, h: number, pitch: number, contacts: Contacts) {
  const k = (deck.k * floor.unit) / 4;
  // Preserve the apparent distance from the chest on wide and tall screens.
  const unit = Math.min(w / 192, h / 108);
  const zoom = unit * (1 + 0.055 * clamp((w / h - 16 / 9) * 1.5) * m.fold);
  // Contact projects at ~2.16 px per rig texel on the 192 x 108 hand
  // layer. At the chest the face and shoulder patch are the scale cues.
  const held = mix(2.6, 5.87, m.fold) * zoom;
  const scale = mix(k, held, m.pass);
  // As the player stands, the forearms pass below the lens together with
  // the load. Leave the centre clear even on the high step of a stride.
  // Compensate for the extra height of the wide-screen projection.
  const drop = (37.5 * zoom + 50 * (zoom - unit)) * mix(m.fold, m.settle, 0.62);
  const seat = h + drop - zoom * (mix(27, 2, m.fold) - clamp(pitch * 9, -3, 1) - m.breath * 0.64);
  // Follow the shared motion of the two wrists relative to the paired
  // idle cell. Leave the small difference between them in the stride.
  const [knee, back] = contacts;
  const rise = (knee[1] - 38.242 + (back[1] - 34.975)) * 0.5;
  const wrist = mix(knee[1], 38.242 + 0.8 * rise, m.settle);
  const sway = (knee[0] - 38.2) * m.settle * 0.55;
  const centre = w / 2 - (58 * m.fold + 6 * m.settle) * zoom - sway * held;
  return {
    bank: 0.11 * m.pass + 0.241 * m.fold,
    x: mix(deck.x / 4 - floor.centre * k, centre - 46.5 * held, m.pass),
    y: mix(deck.y / 4 - floor.foot * k, seat - wrist * held, m.pass),
    scale,
    zoom,
  };
}

export function scoop(
  m: Motion,
  plane: { x: number; y: number; scale: number; bank: number; zoom: number },
  contacts: Contacts,
  h: number,
  right: boolean,
) {
  const [u, v] = contacts[+right]!;
  const side = right ? -1 : 1;
  const reach = right ? m.reach : ease((m.reach - 0.08) / 0.92);
  const tuck = right ? m.slide : ease((m.slide - 0.16) / 0.84);
  const size = clamp(plane.scale * (0.31 + 0.113 * m.fold), 0.56 * plane.zoom, 2.95 * plane.zoom);
  // Fold the wrists inboard under the thighs and shoulder blades. The visible
  // support moves from the cupped palms to the inside of each forearm.
  const deep = mix(1.2, right ? -1.1 : -3.5, m.pass) - m.fold * (right ? 5.6 : 3.3);
  const out = (1 - reach) * 21 + (1 - tuck) * 12 + 2 * tuck;
  const inward = (right ? 12 : 68) * m.fold;
  const x = plane.x + plane.scale * u + (m.pass * 3.2 + side * (inward - out)) * plane.zoom;
  const y = plane.y + plane.scale * (v + deep) + (1 - tuck) * 19 * plane.zoom;
  return {
    x,
    y: mix(h + 24, y, reach),
    cutoff: plane.y + (v - 6.15) * plane.scale,
    size,
    side,
    angle: side * (mix(-0.14, 0.24, tuck) + (right ? 0.4 : 0.44) * m.fold) - plane.bank,
    cup: tuck > 0.77,
    reach,
  };
}
let layer: Pen | undefined;
export function drawCarryView(
  ctx: Pen,
  run: State & { p: Pick<Run['p'], 'pitch'> },
  action: CarryAction,
  hands: Tone | undefined,
  deck: Projected,
  steady: boolean,
  width: number,
  height: number,
  heat = 0,
) {
  const m = carryMotion(run, steady, action);
  if (!m || !m.reach || !cradle) return;
  const w = Math.ceil(width / 4),
    h = Math.ceil(height / 4);
  if (layer?.canvas.width !== w || layer.canvas.height !== h) layer = canvas(w, h).getContext('2d')!;
  const g = layer;
  g.clearRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  const anchors = cradle.contacts[m.slot]!;
  const plane = carryPlane(m, deck, w, h, run.p.pitch, anchors);
  // Whole pixels, so the load breathes and sways as one picture: between two, its turned pixels crawl.
  plane.x = Math.round(plane.x);
  plane.y = Math.round(plane.y);
  g.save();
  const cx = plane.x + plane.scale * 46.5,
    cy = plane.y + plane.scale * 38;
  g.translate(cx, cy);
  g.rotate(plane.bank);
  g.translate(-cx, -cy);
  // Both palms go BEHIND the passenger. His knees rest in the crook of
  // the left arm and his own free hand hangs in front of the right wrist.
  if (hands)
    for (const right of [false, true]) {
      const pose = scoop(m, plane, anchors, h, right);
      if (!pose.reach) continue;
      g.save();
      // Curl the far fingers out of sight behind the upper contour.
      if (m.fold > 0) {
        g.beginPath();
        g.rect(-w, pose.cutoff, 3 * w, h * 3);
        g.clip();
      }
      g.translate(Math.round(pose.x), Math.round(pose.y));
      g.rotate(pose.angle);
      g.scale(pose.side * pose.size, pose.size);
      g.drawImage(cradle.palms, 128 * Number(pose.cup), 108 * hands.tone, 128, 108, -96, -20, 128, 108);
      g.restore();
    }
  const passenger = (source: OffscreenCanvas | ImageBitmap, down: number) => {
    g.drawImage(
      source,
      288 * (m.slot % 8),
      240 * Math.floor(m.slot / 8),
      288,
      240,
      plane.x + sin(plane.bank) * down,
      plane.y + Math.cos(plane.bank) * down,
      96 * plane.scale,
      80 * plane.scale,
    );
  };
  if (m.slide > 0) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.23 * m.slide;
    passenger(cradle.shade, plane.scale * 3);
    g.globalAlpha = 0.38 * m.slide;
    passenger(cradle.shade, plane.scale * 1.3);
    g.restore();
  }
  g.save();
  g.globalAlpha = ease((m.reach - 0.45) / 0.55);
  passenger(cradle.page, 0);
  g.restore();
  g.restore();
  g.save();
  g.globalCompositeOperation = 'source-atop';
  if (heat > 0) {
    const light = g.createLinearGradient(w / 2 - 96, 0, w / 2 + 96, 0);
    g.globalAlpha = heat * (1 - 0.65 * m.settle);
    light.addColorStop(0, '#ffc47612');
    light.addColorStop(1, '#ff7e4137');
    g.fillStyle = light;
    g.fillRect(0, 0, w, h);
  }
  g.globalAlpha = 0.075 * (1 - heat);
  g.fillStyle = '#376480';
  g.fillRect(0, 0, w, h);
  g.restore();
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(g.canvas, 0, 0, w * 4, h * 4);
  ctx.restore();
}
