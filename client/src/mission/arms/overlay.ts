// The first-person view on the 2D overlay, as The Hollow Orbit's `arms/arms.js` draws it each frame: the weapon cel at
// four times its size with its muzzle flash, the throwing hands, and the HUD panel over them. On a screen of another
// shape the hands keep to its middle and its foot, and the panel's instruments to their edges and its middle.
import { fieldArt, heldUtility, type FieldUtility } from './fieldUtility.ts';
import { bladeTravel, drawBlade } from './blade.ts';
import { drawFirearm, firearmIcon } from './firearms.ts';
import { equip } from './firearmMotion.ts';
import { orbitalPose } from './orbitalWrist.ts';
import { wristView } from './wrist.ts';
import { ironView, shotClock } from './kick.ts';
import { eject, flashGrade, lightCel } from './ignition.ts';
import { brace } from './brace.ts';
import { drawThrow } from './throws.ts';
import { LEFT_PAD, VIEW_STRIDE, fluid, prepareWeaponCel } from './cel.ts';
import { weaponClass } from '../../platform/armory.ts';
import { guns, type Gun, type WeaponState } from './guns.ts';
import { drawAlight } from './alight.ts';
import { isOwn, ordnanceIcon } from './ordnanceArt.ts';
import type { Spares } from './ordnanceHud.ts';
import { paintOrdnance, TURN } from './ordnanceHeld.ts';
import { isHeavy, type HeavyGun } from '../../rules/ordnance.ts';
import {
  drawCompactGun,
  fieldLayout,
  fieldVitals,
  type Identity,
  hub,
  reticle,
  vitals,
  type HudState,
  type Layout,
  type Slot,
} from './hud.ts';
import { C, clamp, painter } from './painter.ts';
import { drawBuffs, type FieldBuffs } from './weaponBuffs.ts';
import { frame, muzzle, pose, ports } from './pose.ts';
import { grip, windFrame } from './traversal.ts';
import { ARMORY, getTone, iconAtlas, live, page, prepare, shown } from './sheets.ts';
import { edges, REF_SCREEN, type Edges } from '../scene/screen.ts';

const round = Math.round;
const viewCel = page(VIEW_STRIDE, 108);
const pixels = viewCel.createImageData(VIEW_STRIDE, 108);
/** The held weapon's cel, copied whole out of its sheet and read back each time it changes. */
const heldCel = page(192, 108, true);

const blastCel = page(192, 108);
function flare(ctx: OffscreenCanvasRenderingContext2D, s: WeaponState, age: number) {
  const h = ports[s.gun!]!;
  if (age < 0 || age > 0.235 || s.steady) return;
  const [x, y] = muzzle(s),
    aim = s.aim > 0.5,
    heavy = s.gun === 'Gatling',
    rgb = h.colors[0]!;
  const u = clamp(age / 0.096),
    power = (1 - u) ** 2,
    q = (s.ammo ?? 0) % 7;
  const c = blastCel;
  c.clearRect(0, 0, 192, 108);
  c.save();
  c.translate(x / 4, y / 4);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, h.radius);
  const k = power * (aim && !heavy ? 0.44 : 0.89);
  glow.addColorStop(0, 'rgba(' + rgb + ',' + k + ')');
  glow.addColorStop(0.48, 'rgba(' + rgb + ',' + k * 0.37 + ')');
  glow.addColorStop(1, 'rgba(' + rgb + ',0)');
  c.fillStyle = glow;
  c.fillRect(-38, -38, 76, 76);
  if (heavy && age < 0.065) {
    // Three transient tongues originate just in front of the turning barrel.
    const delta = 0.15 * Math.sin(q * 4),
      a = -2.56 + delta;
    for (const j of [-1, 1, 0]) {
      const len = round(((j ? 8 : 16) + (q % 4)) * (1 - age / 0.075)),
        head = a + 0.86 * j;
      for (let i = 0; i < len; i++) {
        const w = Math.max(1, round((1 - i / len) * (j ? 3 : 7)));
        const py = round(Math.sin(head) * i - w / 2),
          px = round(Math.cos(head) * i - w / 2);
        c.fillStyle = h.colors[i > len * 0.74 ? 3 : 2]!;
        c.fillRect(px, py, w, w);
        if (w >= 3) {
          c.fillStyle = h.colors[1]!;
          c.fillRect(px + 1, py + 1, w - 2, w - 2);
        }
      }
    }
  }
  if (!aim || heavy) {
    // Low-resolution ion/combustion fragments with fixed shot seeds. All
    // emissions sit behind the receiver and its baked effects.
    for (let j = 0; j < (heavy ? 12 : 6); j++) {
      const p = age / (0.075 + ((q * 7 + j * 19) % 8) * 0.01);
      if (p >= 1) continue;
      const diag = -2.5 + Math.sin(j * 8.71 + q * 11.3) * 1.17;
      const d = 6 + ((q + j) % 7) + (9 + ((j * 7 + q * 5) % 15)) * p;
      const px = round(Math.cos(diag) * d),
        py = round(Math.sin(diag) * d + 4 * p * p);
      c.globalAlpha = 1 - p * 0.9;
      c.fillStyle = h.colors[p > 0.63 ? 3 : j % 2 ? 1 : 2]!;
      c.fillRect(px, py, 1, 1);
      if (p < 0.38) c.fillRect(px - round(Math.cos(diag)), py - round(Math.sin(diag)), 1, 1);
    }
    if (s.gun !== 'Saturnian' && age > 0.033) {
      for (let j = 0; j < 10; j++) {
        const p = (age - 0.033) / 0.203,
          v = round(-p * 15 - j * 0.4),
          d = round(-3 - (j % 3) - Math.sin(j + q) * p * 7);
        c.globalAlpha = 0.105 * (1 - p);
        c.fillStyle = '#b8bec8';
        c.fillRect(d, v, 2 + (j % 3), 2);
      }
    }
  }
  c.restore();
  if (heavy) {
    const [mx, my] = grip(s);
    c.save();
    c.translate(mx, my);
    eject(c, age, q, aim);
    c.restore();
  }
  ctx.drawImage(c.canvas, 0, 0, 768, 432);
}

/** An ordnance weapon is put together anew each frame, as its fire, its gauges and its heat never stand still. */
function heldOrdnance(ctx: OffscreenCanvasRenderingContext2D, s: WeaponState, [act, t]: [string, number]) {
  const tone = getTone(s.tone ?? s.skin);
  const skin = tone === 6 ? null : ARMORY.beacon.colors[tone]!;
  const cel = paintOrdnance(s, act, frame(guns[s.gun!]!.clips[act]!, t), skin);
  if (!cel) return;
  prepareWeaponCel(cel, pixels.data, false);
  viewCel.putImageData(pixels, 0, 0);
  shown.last = '';
  const [mx, my] = grip(s);
  ctx.drawImage(viewCel.canvas, (mx - LEFT_PAD) * 4, my * 4, VIEW_STRIDE * 4, 432);
}

function held(ctx: OffscreenCanvasRenderingContext2D, s: WeaponState) {
  const p = pose(s);
  if (!p) return;
  if (isOwn(s.gun)) return heldOrdnance(ctx, s, p);
  if (s.gun !== 'Gatling') return drawFirearm(ctx, s, getTone(s.tone ?? s.skin), p[0], p[1]);
  const [act, t] = p,
    gun = guns[s.gun]!,
    clip = gun.clips[act]!,
    cel = frame(clip, t),
    src = live!.sheets[s.gun + act]!;
  const shot = !s.steady && (act === 'Fire' || act === 'AimFire') ? shotClock(s) : undefined;
  const grade = shot ? flashGrade(shot.elapsed) : 0;
  const ref = clip.fluid?.[cel],
    key = s.gun + act + cel + '-' + (ref ? s.ammo : 0) + '-' + grade;
  if (shown.last !== key) {
    heldCel.clearRect(0, 0, 192, 108);
    heldCel.drawImage(src, 192 * (cel % clip.columns), 108 * Math.floor(cel / clip.columns), 192, 108, 0, 0, 192, 108);
    const a = heldCel.getImageData(0, 0, 192, 108).data;
    if (ref) fluid(a, ref, (s.ammo! / gun.mag) * 100);
    if (grade) lightCel(a, s.gun, grade);
    prepareWeaponCel(a, pixels.data, false);
    viewCel.putImageData(pixels, 0, 0);
    shown.last = key;
  }
  if (shot) flare(ctx, s, shot.elapsed);
  const [mx, my] = grip(s);
  ctx.drawImage(viewCel.canvas, (mx - LEFT_PAD) * 4, my * 4, VIEW_STRIDE * 4, 432);
}

const layout: Layout = { cx: 384, cy: 216, foot: 419, x: 13, end: 755, vitals: 151, hub: 164, slim: false };
/** The reference's own screen: nothing moves. */
const still = edges(REF_SCREEN);
function panelGun(key: WeaponState['gun'] | undefined, armory: WeaponState['armory']) {
  const base = key && guns[key];
  if (!base) return;
  const arm = equip(key, armory);
  if (!arm) return base;
  return {
    ...base,
    name: arm.weapon,
    type: weaponClass(arm.variant),
    mag: arm.mag,
    interval: arm.interval,
    reload: arm.reload,
    commit: arm.commit,
  };
}
function panel(ctx: OffscreenCanvasRenderingContext2D, s: WeaponState, e: Edges, pilot?: Identity, buffs?: FieldBuffs) {
  const p = painter(
    {
      rect(x, y, w, h, c) {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, w, h);
      },
      icon(i, x, y) {
        const held = gun?.icon === i ? gun : alt;
        const sight = s.armory && held?.name === s.armory.weapon ? s.armory.sight : 0;
        const name = held?.name;
        const icon = isOwn(name) ? ordnanceIcon(name, true) : held && firearmIcon(held.name, sight, true);
        if (icon) ctx.drawImage(icon, x, y, 64, 28);
        else drawCompactGun(ctx, iconAtlas.small, i, x, y);
      },
    },
    ARMORY,
  );
  const { box, text, mask, bevel } = p;
  const gun = panelGun(s.gun, s.armory),
    alt = panelGun(s.secondary, s.armory),
    age = s.age || 0,
    { maxHp = 100, maxStamina = 100 } = s,
    hp = clamp(s.hp ?? maxHp, 0, maxHp);
  const shooting = s.action === 'fire' && age < (gun?.interval || 0.32);
  const aim = !s.blade && s.aim > 0.5 && s.action !== 'reload' && s.action !== 'throw' && s.action !== 'frag';
  const l: Layout = pilot
      ? fieldLayout(e, pilot.mode)
      : {
          ...layout,
          cx: layout.cx + e.x,
          cy: layout.cy + e.y,
          foot: layout.foot + e.b,
          x: layout.x + e.l,
          end: layout.end + e.r,
        },
    stamina = Number.isFinite(s.stamina);
  const reload = gun && s.action === 'reload' && age < gun.reload ? clamp(age / gun.reload) : null;
  const swap =
    s.action === 'equip' && age < 0.2
      ? clamp(age / 0.2)
      : s.action === 'throw' && age < 1.18
        ? clamp(age / 1.18)
        : s.action === 'frag'
          ? clamp(age / 1.12)
          : null;
  const heavy = isHeavy(s.gun);
  const spareKind: Record<HeavyGun, Spares['kind']> = { Gatling: 'box', Flamethrower: 'tank', Lobber: 'drum' };
  const slot = (g: Gun | undefined, n: number | undefined): Slot | null => {
    const arm = s.armory && g?.name === s.armory.weapon ? s.armory : undefined;
    return g
      ? {
          name: g.name.toUpperCase(),
          type: g.type,
          ammo: g.feed,
          icon: g.icon,
          rounds: arm?.rounds ?? clamp(round(n ?? g.mag), 0, g.mag),
          max: g.mag,
          reserve: arm?.reserve ?? g.mag,
          ...(arm ? { heat: arm.heat } : {}),
          ...(isHeavy(g.name) && s.heavy?.spares !== undefined
            ? {
                spares: {
                  kind: spareKind[g.name],
                  ...{ left: s.heavy.spares, belt: s.heavy.belt, pack: s.heavy.pack, packed: s.heavy.packed },
                  ...(g.name === 'Lobber' ? { fuse: s.heavy.bounce ? 'BOUNCE' : 'HIT' } : {}),
                },
              }
            : {}),
        }
      : null;
  };
  const active = slot(gun, reload !== null && age >= gun!.commit ? gun!.mag : s.ammo),
    other = slot(alt, s.secondaryAmmo);
  const state: HudState = {
    stowed: !!s.blade,
    time: (s.time || 0) * 1000,
    hp,
    maxHp,
    lagHp: clamp(s.lagHp ?? hp, 0, maxHp),
    stamina: clamp(s.stamina ?? maxStamina, 0, maxStamina),
    maxStamina,
    counted: !!s.counted,
    exhausted: s.tired ?? s.stamina === 0,
    slots: heavy ? [other, active] : [active, other],
    slot: +heavy,
    aim,
    sprint: !!s.sprint && !shooting && !aim,
    speed: 5 * (s.walk || 0),
    bloom: s.bloom ?? 0,
    spin: shooting && s.gun === 'Gatling' ? 1 : 0,
    hurt: s.hurt || 0,
    reload,
    swap,
    frag: s.action === 'frag',
    hideStamina: !stamina,
    call: s.action === 'throw',
    contrast: !!s.contrast,
    warning:
      active && (active.rounds === 0 || (active.ammo === 'heat' && active.reserve === 0)) && reload === null
        ? 'EMPTY'
        : '',
    dead: hp <= 0,
    ...((s.alight ?? 0) > 0.15 ? { toast: 'ON FIRE' } : {}),
    aimed: {
      press: s.heavy?.press,
      turn: s.gun === 'Lobber' && s.action === 'fire' ? 1 - age / TURN[1] : 0,
      ticks: s.heavy?.ticks,
      reach: s.heavy?.reach,
    },
  };
  if (pilot) fieldVitals(ctx, p, l, state, pilot);
  else vitals(p, l, state);
  if (gun) {
    hub(p, l, state);
    if (buffs) drawBuffs(ctx, p, e, buffs.touch, !!other, buffs.effects);
    // The marker stays above the progress rail. At the exact authored
    // commitment frame it lights and the counters refresh together.
    if (reload !== null) {
      const w = l.hub - 12,
        x = l.end - l.hub + 6 + round((w * gun.commit) / gun.reload),
        y = l.foot - 8;
      const engaged = age >= gun.commit,
        tint = engaged ? C.teal : C.ice;
      box(x - 2, y - 3, 5, 1, tint);
      box(x - 1, y - 2, 3, 1, tint);
      box(x, y - 1, 1, 5, tint);
      if (engaged && age < gun.commit + 0.135 && !s.steady) box(l.end - l.hub + 6, y + 3, round(reload * w), 1, C.teal);
    }
    if (!s.blade) reticle(p, l, state);
  } else if (hp > 0) {
    box(l.cx - 2, l.cy - 2, 5, 5, C.ink);
    box(l.cx - 1, l.cy - 1, 3, 3, C.ice);
  }
  // Legacy armory previews have no stamina rail. Mission calls use the live
  // slot and countdown in scene/supportHud.ts, away from the grenade stock.
  if (!stamina) {
    const y = l.foot - 20,
      x = l.x,
      w = l.vitals;
    box(x + 3, y, w - 6, 16, '#09121d');
    const active = s.ordnance === 'ready',
      transit = s.ordnance === 'inbound',
      done = s.ordnance === 'spent';
    const tint = active ? C.teal : transit ? C.gold : done ? C.cloud : C.blue;
    bevel(x + 3, y, 21, 16, 3, active ? '#315c57' : C.steel, active ? '#133e3e' : C.night);
    mask(
      x + 8,
      y + 2,
      [
        '.....#.....',
        '....###....',
        '...#.#.#...',
        '..#..#..#..',
        '.#...#...#.',
        '#....#....#',
        '.#...#...#.',
        '..#..#..#..',
        '...#...#...',
        '....#.#....',
        '.....#.....',
      ],
      tint,
    );
    const clock = s.ordnanceAge ?? age;
    const label = active
      ? 'GATLING  READY'
      : transit
        ? clock < 0.66
          ? 'ARMING'
          : clock < 1.39
            ? 'IN FLIGHT'
            : 'TRANSMITTING'
        : done
          ? 'GATLING  DELIVERED'
          : 'ORDNANCE  OFFLINE';
    text(label, x + 29, y + 4, tint);
    if (active && Math.floor(state.time / 450) % 2 === 0) box(x + w - 10, y + 5, 4, 4, C.teal);
    if (transit) box(x + 28, y + 13, Math.max(1, round((w - 36) * clamp((s.ordnanceAge ?? age) / 2.39))), 1, tint);
  }
}

/** Draws the hands, the weapon and the HUD for the snapshot `s` on the overlay `ctx` (768×432 logical pixels at
 *  16∶9), each moved by the screen's edges `e`. */
export function draw(
  ctx: OffscreenCanvasRenderingContext2D,
  s: WeaponState,
  e: Edges = still,
  pilot?: Identity,
  buffs?: FieldBuffs,
  utility?: FieldUtility,
): void {
  const tone = getTone(s.tone ?? s.skin);
  void prepare(tone);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const wind = windFrame(s);
  if (wind !== null && iconAtlas.wind)
    ctx.drawImage(iconAtlas.wind, (wind % 8) * 192, Math.floor(wind / 8) * 108, 192, 108, 0, 0, e.w, e.h);
  const { stow, lift } = orbitalPose(s.orbitalWrist ?? 0, s.action === 'throw');
  const item = heldUtility(utility, s, tone);
  if (item) fieldArt.draw(ctx, e, s, item, tone);
  else if (guns[s.gun!] && live) {
    const travel = s.blade ? bladeTravel(s.blade) : 0;
    if (stow < 1 && travel < 1) {
      ctx.save();
      const view = ironView(
        !s.blade && s.aim > 0.5 && (s.action === 'fire' || s.action === 'idle'),
        e.h,
        s.gun,
        s.armory,
      );
      ctx.translate(
        384 + e.x - 384 * view.scale,
        view.y + round(stow * e.h * 0.72) + round(256 * travel * travel * (3 - 2 * travel)),
      );
      ctx.scale(view.scale, view.scale);
      held(ctx, s);
      ctx.restore();
    }
    if (s.blade && stow < 1) drawBlade(ctx, s, e);
  }
  // Free hands can brace on a ledge or throw a frag before the first firearm.
  if (live) {
    if (s.gripPoint && s.motion && live.hands) {
      ctx.save();
      ctx.translate(e.x, e.h - 432);
      brace(ctx, s.motion, s.gripPoint, live.hands, e);
      ctx.restore();
    }
    if (live.throws && (s.action === 'throw' || s.action === 'frag'))
      drawThrow(ctx, e, live.throws, s.action === 'frag' ? 'frag' : 'beacon', s.age!);
  }
  if (s.alight) drawAlight(ctx, e, s.alight, s.steady ? 0 : (s.time ?? 0));
  if (lift > 0) {
    // Anchor to the foot of the safe area, with room to see the housing.
    const below = e.h - (432 + e.b) + 44;
    ctx.save();
    ctx.translate(round((e.l + e.r) / 2), e.h - 432 - below);
    wristView(ctx, tone, s.yaw ?? 0, lift, s.steady ? 0 : (s.time ?? 0), -1, false, !!s.steady, below, true);
    ctx.restore();
  }
  if (s.hud !== false) panel(ctx, s, e, pilot, buffs);
  ctx.restore();
}
