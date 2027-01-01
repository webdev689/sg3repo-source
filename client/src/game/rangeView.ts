import { boreLook } from '../mission/bore.ts';
import { drawPracticeArms } from '../mission/arms/overlay.ts';
import { canSight } from '../mission/arms/firearmMotion.ts';
import { scopeGlass, scopeZoom, firearmIcon } from '../mission/arms/firearms.ts';
import { sightFov } from '../mission/arms/sightFov.ts';
import { kickOf, recoilLens, recoilPixels, shotsFor } from '../mission/arms/kick.ts';
import { C, type Signal } from '../mission/arms/painter.ts';
import { surfaceBrush } from '../mission/ordnance/marks.ts';
import { drawRangeHall } from '../mission/scene/rangeHall.ts';
import { laneActor, rangePlate, rangeImpact } from '../mission/scene/rangeTargets.ts';
import { edges, type Screen } from '../mission/scene/screen.ts';
import { fieldPen, gearPlate } from '../mission/scene/gear.ts';
import { drawPrompt } from '../mission/scene/prompt.ts';
import { fieldMotion } from '../mission/hudMotion.ts';
import type { G } from '../mission/render/g.ts';
import type { Prefs } from '../platform/messages.ts';
import { label } from './courtControls.ts';
import { EYE, crewTarget, neighbour } from './rangeDrills.ts';
import { rangeButtons, type RangeControls } from './rangeControls.ts';
import type { RangeSession } from './rangeSession.ts';

type Ink = OffscreenCanvasRenderingContext2D;
export class RangeView {
  private actor: ReturnType<typeof laneActor> | undefined;

  draw(
    world: G,
    ctx: Ink,
    screen: Screen,
    prefs: Prefs,
    session: RangeSession,
    controls: RangeControls,
    signal: Signal,
    coat = 0,
  ) {
    const { width: w, height: h } = screen;
    const { gun, drills, partner, arm } = session;
    const { steady } = prefs;
    const { aim, t, action, act } = gun.state;
    const sighted = canSight(action, false);
    const fov = sightFov(aim, sighted ? scopeZoom(arm.foundry, arm) : 1);
    const glass =
      sighted && aim > 0.5
        ? scopeGlass(arm.foundry, arm, h, 2 * aim - 1, steady ? undefined : gun.state.kick?.power)
        : undefined;
    const shots = shotsFor(gun.effects);
    const held = {
      gun: arm.foundry,
      armory: arm,
      age: act,
      action,
      time: t,
      ...(gun.state.kick && { power: gun.state.kick.power }),
      ammo: arm.rounds,
      steady,
      aim,
      tone: session.tone,
      bloom: kickOf(shots, t, aim).bloom,
    };
    const bore = boreLook(controls, gun.state.kick);
    const recoil = recoilLens(bore.pitch, fov, recoilPixels(held, shots, t, prefs.shake ?? 1));
    const cam = {
      x: 0,
      y: EYE,
      z: 0,
      yaw: bore.yaw + recoil.yaw,
      pitch: recoil.pitch,
      fov,
      drill: true,
      ...(glass && { glass }),
    };
    world.begin(cam, false);
    const plates = drills.plates;
    drawRangeHall(world, coat, plates);
    const last = drills.last;
    for (const plate of plates) {
      const recent = last?.hit;
      const hit =
        recent && recent.plate === plate ? { x: recent.x, y: recent.y, age: drills.age - last.at } : undefined;
      rangePlate(world, plate, hit, steady);
    }
    if (drills.phase === 'live' && last?.hit) {
      const { x, y, plate } = last.hit;
      rangeImpact(world, plate.depth, { x, y, age: drills.age - last.at }, steady);
    }
    if (partner) {
      const shot = partner.snapshot();
      const impact = shot.trace ? { x: shot.trace.x, y: shot.trace.y, age: shot.t - shot.trace.born } : undefined;
      rangePlate(world, crewTarget, impact, steady);
      (this.actor ??= laneActor())(world, partner.look, shot, steady);
    }
    if (drills.holes.count || partner?.holes.count) {
      const brush = surfaceBrush(world);
      if (brush) {
        drills.holes.draw(brush, undefined, drills.age, steady);
        partner?.holes.draw(brush, undefined, partner.time, steady);
      }
    }
    if (!steady && arm.shot >= 0 && arm.shot < 0.09)
      world.light(0.14, 1.46, -0.61, '#ffbf7a', 1 - arm.shot / 0.09, 3, 'player');
    const tag = partner && world.project(neighbour.x, 2.14, neighbour.z);
    world.end();
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    drawPracticeArms(ctx, held, edges(screen), controls.mode);
    if (
      tag &&
      partner &&
      tag.depth > 0.5 &&
      tag.x > screen.safe[3] + 70 &&
      tag.x < w - screen.safe[1] - 70 &&
      tag.y > screen.safe[0] + 90 &&
      tag.y < h - screen.safe[2] - 108 &&
      aim < 0.1
    ) {
      const x = Math.round(tag.x),
        y = Math.round(tag.y);
      ctx.fillStyle = C.glass;
      ctx.fillRect(x - 60, y - 11, 120, 22);
      label(ctx, partner.member.call + '  /  ' + partner.rounds, x, y, 12, C.teal, 112, 'Space', 'center');
    }
    hud(ctx, screen, controls, session, signal, steady);
    ctx.restore();
  }
}

function hud(
  ctx: Ink,
  screen: Screen,
  controls: RangeControls,
  session: RangeSession,
  signal: Signal,
  steady: boolean,
) {
  const {
    width: w,
    height: h,
    safe: [top, right, , left],
  } = screen;
  const { arm, drills } = session;
  const { phase, courseInfo, age } = drills;
  const { mode } = controls;
  const touch = mode === 'touch',
    free = phase === 'free',
    done = phase === 'result',
    count = phase === 'count';
  const pen = fieldPen(ctx, signal);
  const x = left + 12,
    y = top + 11,
    mid = (w + left - right) / 2;
  const title = free ? 'FREE PRACTICE' : courseInfo.name.toUpperCase();
  const time = Math.ceil(drills.remaining * 10) / 10;
  const boxes = rangeButtons(screen, mode, session);
  const foot = boxes[0]!.y;
  const small = w - left - right < 735;
  const card = small ? 144 : 174;
  const scoreX = mid + (small ? -12 : 0);
  pen.bevel(x, y, card, 49, 5, C.ink, C.glass, true);
  pen.box(x + 7, y + 1, 39, 2, C.gold);
  label(ctx, 'FIRING RANGE   /   02', x + 10, y + 12, 10, C.gold, card - 19, 'DM');
  label(ctx, title, x + 10, y + 32, 21, C.hot, card - 19, 'Barlow');
  const sighted = session.gun.state.aim > 0.1;
  if (free && session.partner && !sighted)
    label(ctx, '‹  ' + session.partner.member.call + ' is practicing', x + 6, y + 61, 12, C.teal, card + 5);
  const wide = Math.min(318, w - left - right - 2 * (small ? 197 : 191));
  pen.bevel(scoreX - wide / 2, y, wide, 44, 6, C.ink, C.glass, true);
  const cells = free
    ? [
        ['HITS', drills.hits + '/' + drills.shots],
        ['ACCURACY', drills.accuracy + '%'],
        ['CENTERS', drills.centers],
      ]
    : [
        ['POINTS', drills.points],
        [
          drills.course === 0 ? 'SHOTS' : drills.course === 1 ? 'STREAK' : 'SHIELDS',
          drills.course === 0 ? drills.shots + '/10' : drills.course === 1 ? drills.streak : drills.protectedHits,
        ],
        [done ? 'USED' : 'TIME', count ? '—' : (done ? age : time).toFixed(1) + ' s'],
      ];
  cells.forEach(([name, value], i) => {
    const column = scoreX + ((i - 1) * wide) / 3;
    label(ctx, String(name), column, y + 11, 10, C.cloud, wide / 3 - 8, 'Space', 'center');
    label(
      ctx,
      String(value),
      column,
      y + 29,
      17,
      i === 2 && phase === 'live' && time < 5 ? C.warn : C.hot,
      wide / 3 - 7,
      'DM',
      'center',
    );
  });
  if (phase === 'live')
    pen.box(scoreX - wide / 2 + 5, y + 42, ((wide - 10) * drills.remaining) / courseInfo.seconds, 2, C.teal);
  const info = foot - 58;
  const ammoX = x;
  const icon = firearmIcon(arm.weapon, arm.sight, true, undefined);
  pen.bevel(ammoX, info, 202, 49, 5, C.ink, C.glass, true);
  pen.box(ammoX + 7, info + 1, 29, 2, C.teal);
  if (icon) ctx.drawImage(icon, ammoX + 6, info + 10, 60, 27);
  label(ctx, arm.weapon, ammoX + 71, info + 15, 18, C.hot, 68, 'Barlow');
  label(ctx, session.sights[arm.sight] ?? '', ammoX + 71, info + 34, 11, C.cloud, 76);
  label(ctx, String(arm.rounds), ammoX + 190, info + 17, 21, arm.rounds ? C.ice : C.warn, 44, 'DM', 'right');
  label(
    ctx,
    session.action === 'reload' ? (session.foundry === 'Crimson' ? 'VENTING' : 'LOADING') : '/ ' + arm.mag,
    ammoX + 191,
    info + 35,
    10,
    C.teal,
    47,
    'DM',
    'right',
  );
  if (count || (free && !sighted && !session.interlock)) {
    const span = Math.min(w - left - right - 32, 452);
    const banner = top + (touch ? 81 : 73);
    pen.bevel(mid - span / 2, banner, span, 46, 5, C.ink, C.glass, true);
    label(
      ctx,
      (free ? 'NEXT   /   ' : '') +
        courseInfo.name.toUpperCase() +
        '     ·     ' +
        courseInfo.seconds +
        ' S     ·     BEST ' +
        drills.record,
      mid,
      banner + 13,
      12,
      C.gold,
      span - 16,
      'DM',
      'center',
    );
    label(ctx, courseInfo.brief, mid, banner + 31, 12, C.ice, span - 15, 'Space', 'center');
  }
  fieldMotion.begin(session.gun.state.t, steady);
  if (done) {
    const detail = [
      drills.centers +
        ' centers  ·  ' +
        (drills.hits - drills.centers) +
        ' outer  ·  ' +
        (10 - drills.shots) +
        ' unused',
      'Best streak  ' + drills.peak + '  ·  ' + (drills.shots - drills.hits) + ' misses',
      drills.hits +
        ' clear  ·  ' +
        drills.protectedHits +
        ' shields  ·  ' +
        (12 - drills.hits - drills.protectedHits) +
        ' passed',
    ][drills.course]!;
    const y = Math.max(top + 66, Math.min(h / 2 - 66, info - 143));
    pen.bevel(mid - 158, y, 316, 132, 8, C.ink, C.glass, true);
    pen.box(mid - 126, y + 66, 252, 1, C.teal);
    label(ctx, drills.newBest ? 'PERSONAL BEST' : 'DRILL COMPLETE', mid, y + 15, 13, C.gold, 275, 'DM', 'center');
    label(ctx, drills.points + ' PTS', mid, y + 43, 37, C.hot, 280, 'Barlow', 'center');
    label(ctx, detail, mid, y + 84, 14, C.ice, 287, 'Space', 'center');
    label(
      ctx,
      drills.hits + '/' + drills.shots + ' hits   ·   ' + drills.accuracy + '% accuracy   ·   Best ' + drills.record,
      mid,
      y + 109,
      13,
      C.teal,
      287,
      'Space',
      'center',
    );
  } else if (count) {
    const y = Math.max(top + 126, h / 2 - 39);
    pen.bevel(mid - 91, y, 182, 78, 7, C.ink, C.glass, true);
    label(ctx, String(Math.ceil(drills.remaining)), mid, y + 30, 36, C.hot, 156, 'Barlow', 'center');
    label(ctx, 'Get ready', mid, y + 61, 13, C.teal, 156, 'Space', 'center');
  } else if (session.interlock) {
    drawPrompt(
      ctx,
      session.interlock,
      { center: w / 2, left, right: w - right, top: h / 2 - 61, touch, tone: C.gold },
      'rangeLock',
    );
  } else if (drills.last && age - drills.last.at < 0.43) {
    const tone = drills.last.hit && drills.last.hit.plate.face !== 'shield' ? C.teal : C.warn;
    drawPrompt(
      ctx,
      drills.last.text,
      { center: w / 2, left, right: w - right, top: h / 2 - 61, touch, tone },
      'rangeContact',
    );
  }
  if (free && !drills.shots && !sighted && !session.interlock && age < 9) {
    const hint = touch
      ? 'Drag to look. Hold Fire to shoot.'
      : mode === 'pad'
        ? 'Aim with the right stick.'
        : 'RMB to aim. Arrow keys to look.';
    drawPrompt(
      ctx,
      session.shooter + ' · ' + hint,
      { center: mid + 92, left: x + 211, right: w - right - 10, top: info + 11, touch },
      'rangeHelp',
    );
  }
  fieldMotion.end();
  for (const b of boxes) {
    const hot = b.action === 'start' || (b.action === 'fire' && controls.fire) || (b.action === 'aim' && controls.aim);
    const color = b.action === 'leave' ? C.gold : hot ? C.teal : C.ice;
    const h = b.h;
    gearPlate(pen, b.x, b.y, b.w, h, color);
    if (hot) pen.box(b.x + 5, b.y + h - 4, b.w - 10, 2, C.teal);
    const caption = b.key ? b.key + '  ' + b.name : b.name;
    label(ctx, caption, b.x + b.w / 2, b.y + h / 2, touch ? 15 : 12, color, b.w - 10, 'Space', 'center');
  }
}
