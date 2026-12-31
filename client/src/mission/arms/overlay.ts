// The first-person view on the 2D overlay, as The Hollow Orbit's `arms/arms.js` draws it each frame: the weapon cel at
// four times its size with its muzzle flash, the throwing hands, and the HUD panel over them. On a screen of another
// shape the hands keep to its middle and its foot, and the panel's instruments to their edges and its middle.
import { fieldMotion } from '../hudMotion.ts';
import { fieldArt, heldUtility, type FieldUtility } from './fieldUtility.ts';
import { bladeTravel, drawBlade } from './blade.ts';
import { drawFirearm, firearmIcon } from './firearms.ts';
import { canSight } from './firearmMotion.ts';
import { bladeStow, orbitalPose } from './orbitalWrist.ts';
import { wristView } from './wrist.ts';
import { ironView, shotClock } from './kick.ts';
import { eject, flashGrade, rotaryFlash } from './ignition.ts';
import { brace } from './brace.ts';
import { drawThrow } from './throws.ts';
import { artSight } from '../../platform/armory.ts';
import { guns, type WeaponState } from './guns.ts';
import { panelGun } from './weaponSlots.ts';
import { drawAlight } from './alight.ts';
import { ordnanceArt, ordnanceIcon } from './ordnanceArt.ts';
import type { Spares } from './ordnanceHud.ts';
import { TURN } from './lobber.ts';
import { drawOrdnance } from './ordnanceHeld.ts';
import { isHeavy, type HeavyGun } from '../../rules/ordnance.ts';
import {
  drawCompactGun,
  fieldLayout,
  fieldVitals,
  type Identity,
  hub,
  reticle,
  type HudState,
  type Slot,
} from './hud.ts';
import { C, clamp, painter } from './painter.ts';
import { drawBuffs, type FieldBuffs } from './weaponBuffs.ts';
import { muzzle, pose, ports, rotaryIndex } from './pose.ts';
import { bladeGrip, grip, windFrame } from './traversal.ts';
import { ARMORY, getTone, iconAtlas, live, page, prepare } from './sheets.ts';
import { edges, REF_SCREEN, type Edges } from '../scene/screen.ts';

const round = Math.round;

const blastCel = page(192, 108);
function flare(ctx: OffscreenCanvasRenderingContext2D, s: WeaponState, age: number) {
  const h = ports[s.gun!]!;
  if (age < 0 || age > 0.235 || s.steady) return;
  const [x, y] = muzzle(s),
    aim = s.aim > 0.5,
    rgb = h.colors[0]!;
  const u = clamp(age / 0.096),
    power = (1 - u) ** 2,
    q = rotaryIndex(s.ammo);
  const c = blastCel;
  c.clearRect(0, 0, 192, 108);
  c.save();
  c.translate(x / 4, y / 4);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, h.radius);
  const k = power * (aim ? 0.44 : 0.75);
  glow.addColorStop(0, 'rgba(' + rgb + ',' + k + ')');
  glow.addColorStop(0.48, 'rgba(' + rgb + ',' + k * 0.37 + ')');
  glow.addColorStop(1, 'rgba(' + rgb + ',0)');
  c.fillStyle = glow;
  c.fillRect(-38, -38, 76, 76);
  rotaryFlash(c, x / 4, y / 4, q, flashGrade(age));
  // Low-resolution ion/combustion fragments with fixed shot seeds. All
  // emissions sit behind the receiver and its baked effects.
  for (let j = 0; j < 12; j++) {
    const p = age / (0.075 + ((q * 7 + j * 19) % 8) * 0.01);
    if (p >= 1) continue;
    const diag = Math.atan2(216 - y, 384 - x) + Math.sin(j * 8.71 + q * 11.3) * 1.17;
    const d = 6 + ((q + j) % 7) + (9 + ((j * 7 + q * 5) % 15)) * p;
    const px = round(Math.cos(diag) * d),
      py = round(Math.sin(diag) * d + 4 * p * p);
    c.globalAlpha = 1 - p * 0.9;
    c.fillStyle = h.colors[p > 0.63 ? 3 : j % 2 ? 1 : 2]!;
    c.fillRect(px, py, 1, 1);
    if (p < 0.38) c.fillRect(px - round(Math.cos(diag)), py - round(Math.sin(diag)), 1, 1);
  }
  if (age > 0.033) {
    for (let j = 0; j < 10; j++) {
      const p = (age - 0.033) / 0.203,
        v = round(-p * 15 - j * 0.4),
        d = round(-3 - (j % 3) - Math.sin(j + q) * p * 7);
      c.globalAlpha = 0.105 * (1 - p);
      c.fillStyle = '#b8bec8';
      c.fillRect(d, v, 2 + (j % 3), 2);
    }
  }
  c.restore();
  const [mx, my] = grip(s);
  c.save();
  c.translate(mx, my);
  eject(c, age, q, aim);
  c.restore();
  // Keep the eight-pixel centre clear of the flash, smoke and sparks, including when braced.
  c.clearRect(92, 50, 8, 8);
  ctx.drawImage(c.canvas, 0, 0, 768, 432);
}

/** An ordnance weapon is put together anew each frame, as its fire, its gauges and its heat never stand still. */
function heldOrdnance(ctx: OffscreenCanvasRenderingContext2D, s: WeaponState, [act, t]: [string, number]) {
  const art = ordnanceArt();
  if (!art) return;
  const shot = s.gun === 'Gatling' && !s.steady ? shotClock(s) : undefined;
  if (shot) flare(ctx, s, shot.elapsed);
  drawOrdnance(ctx, s, act, t, getTone(s.tone), art);
}

function held(ctx: OffscreenCanvasRenderingContext2D, s: WeaponState) {
  const p = pose(s);
  if (!p) return;
  if (isHeavy(s.gun)) heldOrdnance(ctx, s, p);
  else drawFirearm(ctx, s, getTone(s.tone), p[0], p[1]);
}

/** The same raised weapon at the firing point and on deployment. */
function drawHeld(ctx: OffscreenCanvasRenderingContext2D, s: WeaponState, e: Edges, stow = 0, travel = 0) {
  ctx.save();
  const view = ironView(s.aim > 0.5 && canSight(s.action, !!s.blade), e.h, s.gun, s.armory);
  ctx.translate(
    384 + e.x - 384 * view.scale,
    view.y + round(stow * e.h * 0.72) + round(256 * travel * travel * (3 - 2 * travel)),
  );
  ctx.scale(view.scale, view.scale);
  held(ctx, s);
  ctx.restore();
}

/** The reference's own screen: nothing moves. */
const still = edges(REF_SCREEN);
function panel(
  ctx: OffscreenCanvasRenderingContext2D,
  s: WeaponState,
  e: Edges,
  pilot: Identity | Identity['mode'],
  buffs?: FieldBuffs,
) {
  const p = painter(
    {
      rect(x, y, w, h, c) {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, w, h);
      },
      icon(i, x, y) {
        const held = i === 0 ? gun : alt;
        const arm = held?.fitted;
        const name = held?.name;
        const icon = isHeavy(name)
          ? ordnanceIcon(name, true)
          : held && firearmIcon(held.name, artSight(arm), true, arm?.skin);
        if (icon) ctx.drawImage(icon, x, y, 64, 28);
        else if (held) drawCompactGun(ctx, iconAtlas.small, held.icon, x, y);
      },
    },
    ARMORY,
  );
  const { box } = p;
  const gun = panelGun(s.gun, s.armory),
    alt = panelGun(s.secondary, s.secondaryArmory),
    age = s.age || 0,
    { maxHp = 100, maxStamina = 100 } = s,
    hp = clamp(s.hp ?? maxHp, 0, maxHp);
  const shooting = s.action === 'fire' && age < (gun?.interval || 0.32);
  const aim = s.aim > 0.5 && canSight(s.action, !!s.blade);
  const l = fieldLayout(e, typeof pilot === 'string' ? pilot : pilot.mode);
  const reload = gun && s.action === 'reload' && age < gun.reload ? clamp(age / gun.reload) : null;
  const swap =
    s.action === 'equip' && age < 0.2
      ? clamp(age / 0.2)
      : s.action === 'throw' && age < 1.18
        ? clamp(age / 1.18)
        : s.action === 'frag'
          ? clamp(age / 1.12)
          : null;
  const secondary = isHeavy(s.gun) || !!s.armory?.secondaryActive;
  const spareKind: Record<HeavyGun, Spares['kind']> = { Gatling: 'box', Flamethrower: 'tank', Lobber: 'drum' };
  const slot = (g: ReturnType<typeof panelGun>, n: number | undefined): Slot | null => {
    const arm = g?.fitted;
    return g
      ? {
          name: g.name.toUpperCase(),
          type: g.type,
          ammo: g.feed,
          icon: g === gun ? 0 : 1,
          ...(isHeavy(g.name) && { hotkey: 2 as const }),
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
    slots: secondary ? [other, active] : [active, other],
    slot: +secondary,
    aim,
    sprint: !!s.sprint && !shooting && !aim,
    speed: 5 * (s.walk || 0),
    bloom: s.bloom ?? 0,
    spin: shooting && s.gun === 'Gatling' ? 1 : 0,
    hurt: s.hurt || 0,
    reload,
    swap,
    frag: s.action === 'frag',
    call: s.action === 'throw',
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
  if (typeof pilot === 'string') return reticle(p, l, state);
  fieldMotion.draw(ctx, 'vitals', () => fieldVitals(ctx, p, l, state, pilot), 0, -5);
  if (gun) {
    fieldMotion.draw(ctx, 'weapon', () => hub(p, l, state, pilot.prefs));
    if (buffs) fieldMotion.draw(ctx, 'buffs', () => drawBuffs(ctx, p, e, buffs.touch, !!other, buffs.effects), 0, -5);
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
}

/** Draws the hands, the weapon and the HUD for the snapshot `s` on the overlay `ctx` (768×432 logical pixels at
 *  16∶9), each moved by the screen's edges `e`. The HUD is its `pilot`'s: without one there is none. */
export function draw(
  ctx: OffscreenCanvasRenderingContext2D,
  s: WeaponState,
  e: Edges = still,
  pilot?: Identity,
  buffs?: FieldBuffs,
  utility?: FieldUtility,
): void {
  const tone = getTone(s.tone);
  void prepare(tone);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const wind = windFrame(s);
  if (wind !== null && iconAtlas.wind)
    ctx.drawImage(iconAtlas.wind, (wind % 8) * 192, Math.floor(wind / 8) * 108, 192, 108, 0, 0, e.w, e.h);
  const { stow, lift } = orbitalPose(s.orbitalWrist ?? 0, s.action === 'throw');
  const item = heldUtility(utility, s, tone);
  if (item) fieldArt.draw(ctx, e, s, item, tone);
  else if ((guns[s.gun!] || s.blade) && live) {
    const travel = s.blade ? bladeTravel(s.blade) : 0;
    if (guns[s.gun!] && stow < 1 && travel < 1) {
      drawHeld(ctx, s, e, stow, travel);
    }
    const fold = s.blade ? Math.max(stow, bladeGrip(s.motion)) : 1;
    if (fold < 1) {
      ctx.save();
      ctx.translate(0, round(fold * bladeStow(e)));
      drawBlade(ctx, s, e);
      ctx.restore();
    }
  }
  // Free hands can brace on a ledge or throw a frag before the first firearm.
  if (live?.hands) {
    if (s.gripPoint && s.motion) brace(ctx, s.motion, s.gripPoint, live.hands, e);
    if (s.action === 'throw' || s.action === 'frag')
      drawThrow(ctx, e, live.hands, s.action === 'frag' ? (s.grenade ?? 'frag') : 'beacon', s.age!);
  }
  if (s.alight) drawAlight(ctx, e, s.alight, s.steady ? 0 : (s.time ?? 0));
  if (lift > 0) {
    // Anchor to the foot of the safe area, with room to see the housing.
    const below = e.h - (432 + e.b) + 44;
    ctx.save();
    ctx.translate(round((e.l + e.r) / 2), e.h - 432 - below);
    wristView(ctx, tone, s.yaw ?? 0, lift, 0, -1, false, !!s.steady, true);
    ctx.restore();
  }
  if (pilot) panel(ctx, s, e, pilot, buffs);
  ctx.restore();
}

/** In the range, the lane counter takes the place of the deployment's vitals and ammunition panels. */
export function drawPracticeArms(
  ctx: OffscreenCanvasRenderingContext2D,
  s: WeaponState,
  e: Edges,
  mode: Identity['mode'],
) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  drawHeld(ctx, s, e);
  panel(ctx, s, e, mode);
  ctx.restore();
}
