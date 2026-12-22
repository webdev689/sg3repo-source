import { deckSection, DECK_SECTIONS } from '../keel/sections.ts';
import { recorder } from './recorder.ts';
import { rescueStep } from './rescueGuide.ts';
import { rescueHud } from './rescueHud.ts';
import { fieldClock, roadBearing, relayGuard, ringRadius, ringZ, routeMarker } from './guidance.ts';
import { besideFallen, replaySite } from '../records.ts';
import { navigation, drawCompass } from './compass.ts';
import { briefingZ } from '../../platform/briefings.ts';
import { chartLabel } from '../../platform/skyCatalog.ts';
import type { Gun, Step } from '../run.ts';
import { gold, ice, ink, rect, red, text, white } from './draw.ts';
import { drawUtilityEffect } from '../arms/utilityEffects.ts';
import { damageFilm, feedback } from './feedback.ts';
import { Arms } from './elsewhere.ts';
import { drawFieldArms } from './fieldArms.ts';
import { compactRange } from './compactRange.ts';
import { ctx, edge, g, near, padMode, prefs, profile, readTag, run, touchMode } from './frame.ts';
import { angle, atan2, clamp, fragClock, lostTeam, pi, stampMask } from './shared.ts';
import { passageHint, routeFloor } from './passage.ts';
import { supportHud } from './supportHud.ts';
import { Vault } from './vault.ts';
import { dustClears, intakeGuide, swapAction } from './intake.ts';
import { weaponState } from './weapon.ts';
import { clearPickups } from './pickups.ts';
import { ARMORY, iconAtlas } from '../arms/sheets.ts';
import { drawOrbitals } from './quickOrbitals.ts';
import { drawGear } from './gear.ts';
import { traversalHud } from './traversal.ts';
import { vesselName } from '../../platform/vesselName.ts';
import { stageOf } from '../../platform/introStage.ts';

/** A marker on the point `x, y, z`: a diamond where it is in view, an arrow at the edge where it is not. */
function mark(x: number, y: number, z: number, open: boolean) {
  const color = red;
  const a = g.project(x, y, z),
    p = run.p,
    d = Math.ceil(near(x, z)),
    dir = angle(atan2(x - p.x, p.z - z) - p.yaw);
  const {
    off,
    x: X,
    y: projected,
    dx,
  } = routeMarker(edge, a, dir, {
    touch: touchMode,
    radio: Boolean(run.note),
    armed: Boolean(run.gun && (run.host.length || run.aim > 0.5)),
    hostile: true,
  });
  // The expanded Orbital list covers the camera shortcut and the upper-right corner.
  const Y = open && X > 535 + edge.r ? Math.max(projected, (touchMode ? 148 : 116) + edge.t) : projected;
  ctx.save();
  const feed = !run.dead && stageOf(run.step).screen !== 'hub' && run.loot?.receipts;
  const resolvedY = feed ? clearPickups(X, Y, feed, run.t, edge, touchMode) : Y;
  if (touchMode && resolvedY !== Y) {
    compactRange(ctx, edge, X, resolvedY, d, off, color);
    ctx.restore();
    return;
  }
  ctx.translate(X, resolvedY);
  if (off) {
    text(dir < 0 ? '‹' : '›', 0, 5, 24, color, 'center');
  } else {
    ctx.rotate(pi / 4);
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = color;
    ctx.strokeRect(-4.3, -4.3, 9, 9);
    ctx.rotate(-pi / 4);
  }
  const dy = touchMode ? -7 : 10;
  rect(dx - 16, dy, 32, 15, '#09111bcc');
  text(d + ' M', dx, dy + 11, 9, white, 'center');
  ctx.restore();
}
// Keep bearings on the rails, clear of the rifle sights and touch controls.
function needle(x: number, y: number, bearing: number, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, pi * 2);
  ctx.fillStyle = '#04111cc9';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#a0cece8c';
  ctx.stroke();
  ctx.rotate(bearing);
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(-5, 6);
  ctx.lineTo(0, 3.5);
  ctx.lineTo(5, 6);
  ctx.closePath();
  ctx.fillStyle = gold;
  ctx.fill();
  ctx.restore();
}

/** The HUD of the steps the player moves in. */
export function hud(target = -1, orbitalsOpen = false, orbitalWrist = Number(orbitalsOpen)) {
  const phase = rescueStep(run);
  if (phase) return rescueHud(phase);
  const { step: s, age: t, p } = run;
  const defended = s === 'pad' && relayGuard(run.host);
  if (s === 'orbit') {
    const zone = deckSection(p.z);
    ctx.save();
    ctx.translate(edge.l, edge.t);
    rect(14, 14, 280, 41, '#07131eec');
    ctx.fillStyle = ice;
    ctx.font = '10px DM, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(
      vesselName(profile.intro).toUpperCase() + '  /  ' + chartLabel(profile.planet) + ' ORBIT',
      25,
      30,
      258,
    );
    // Keep all 18 characters of a wide callsign inside the strip, including at the overlook.
    ctx.fillStyle = white;
    ctx.font = '12px Space, sans-serif';
    ctx.fillText(zone + '   ·   ' + profile.alias, 25, 46, 258);
    // Four short segments follow the walk from the bow to the hangar rail.
    DECK_SECTIONS.forEach((name, i) => rect(14 + 71 * i, 55, 67, 2, name === zone ? ice : '#355460'));
    ctx.restore();
    if (t < 10) {
      if (touchMode) hint('Left thumb   Move     Right thumb   Look');
      else if (padMode) hint('Left stick   Move     Right stick   Look     Start   Menu');
      else hint('WASD   Move      Mouse   Look      P   Menu');
    }
    return;
  }
  const activeFrag = run.action === 'frag' || (run.frag && run.frag.age < fragClock.fuse);
  const state = weaponState();
  const supply = run.support?.crate;
  const collecting = supply && near(supply.x, supply.z) < 2.8;
  if (run.utilityConfirmation && !state.outsideView) drawUtilityEffect(ctx, edge, run, run.utilityConfirmation, prefs);
  damageFilm();
  drawFieldArms(state, orbitalWrist);
  feedback();
  const mode = touchMode ? 'touch' : padMode ? 'pad' : 'keys';
  drawGear(ctx, ARMORY, run, profile, edge, mode, orbitalsOpen);
  traversalHud();
  supportHud(orbitalsOpen, orbitalWrist);
  const interact = padMode ? 'A' : 'E';
  const { pending, current, ready, waypoints, live, boss } = navigation(run, target, !!profile.drill);
  if (s === 'boss' && boss) Vault.meter(boss);
  if (!run.dead) drawCompass(ctx, edge, p.yaw, waypoints);
  if (s === 'siege' || s === 'strafe') {
    // Keep the strike cue under the compass, clear of the Orbital tab.
    const { progress, seconds } = fieldClock(s, t);
    const road = s === 'siege' ? roadBearing(t, p) : null;
    const label =
      road !== null
        ? 'PANTHERS / FLETCHER IN'
        : s === 'strafe'
          ? 'FLETCHER / RING LIVE IN'
          : 'WAVE 0' + run.wave + ' / FLETCHER IN';
    ctx.save();
    ctx.translate(384 + (edge.l + edge.r) * 0.5, edge.t + 36);
    rect(-98, 0, 196, 17, '#081320d9');
    if (road !== null) needle(-86, 8, road, 0.63);
    text(label, road !== null ? -74 : -91, 11, 9, ice);
    text(seconds + ' S', 92, 11, 9, white, 'right', 'Space');
    rect(-96, 15, 192, 1, '#363f42');
    rect(-96, 15, 192 * progress, 1, ice);
    if (s === 'siege') for (const at of [10, 21]) rect(-96 + 192 * fieldClock('siege', at).progress, 14, 1, 3, ink);
    ctx.restore();
  }
  drawOrbitals(ctx, ARMORY, run, profile, edge, mode, orbitalsOpen, iconAtlas.small);
  const obstacle = (s === 'breach' || s === 'survivors') && passageHint(run, touchMode, padMode);
  const tag = readTag();
  const swapGun = swapAction(run.rack, touchMode, padMode);
  const nearby = (s === 'breach' || s === 'survivors' || s === 'vault') && besideFallen(run);
  const stranded = s === 'survivors' && pending.find((site) => site.progress > 0 && near(site.x, site.z) < 9);
  if (['survivors', 'breach', 'vault'].includes(s)) {
    for (const m of lostTeam) {
      if (profile.tags & (1 << (m.id - 1)) || near(m.x, m.z) > 9.5) continue;
      const q = g.project(m.x, routeFloor(run, m.x, m.z) + 0.56, m.z);
      if (
        q.depth < 0.68 ||
        q.x < 15 + edge.l ||
        q.x > 753 + edge.r ||
        q.y < 70 + edge.t ||
        q.y > 361 + edge.b ||
        (q.x < 233 + edge.l && q.y > 295 + edge.b)
      )
        continue;
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(pi / 4);
      rect(-4.4, -4.4, 8.8, 8.8, ink);
      rect(-3, -3, 6, 6, gold);
      rect(-1.5, -1.5, 3, 3, ink);
      ctx.restore();
    }
  }
  if (collecting) {
    hint((touchMode ? 'USE' : interact) + '    Resupply    ·    Health + frags');
  } else if (activeFrag || (profile.drill && (run.frag?.age ?? NaN) < 2.42)) {
    // Leave the centre clear for the release, throw and first impact.
  } else if (profile.drill && (s === 'throw' || s === 'heavy') && !ready) {
    const swap = touchMode ? 'HAND' : padMode ? 'D-pad →' : 'H';
    hint(swap + '    /    ' + (profile.steel ? 'Human hand' : 'Bionic hand'));
  } else if (s === 'breach' && run.bridge && run.bridge < 1) {
    hint('Pump hall    /    Bridge extending');
  } else if (replaySite(run)) {
    hint((touchMode ? 'USE' : interact) + '    /    Replay recorder');
  } else if (swapGun && !tag) {
    hint(swapGun);
  } else if (obstacle) {
    hint(obstacle);
  } else if (current) {
    if (s === 'survivors')
      hint(
        (current.x > 0 ? 'Follow carrier' : 'Hold position') +
          '    /    Copying   ' +
          Math.floor(current.progress * 100) +
          '%',
      );
    else hint((touchMode ? 'USE' : interact) + '    /    ' + (s === 'breach' ? 'Reset breaker' : 'Link ground relay'));
  } else if (stranded) {
    hint(
      (stranded.x > 0 ? 'Catch up to carrier' : 'Return to recorder') +
        '    /    ' +
        recorder(stranded, near(stranded.x, stranded.z)),
    );
  } else if (nearby && profile.tags & (1 << (nearby.id - 1)) && !run.note && !live.length) {
    hint('Step away to play recording    /    ' + nearby.name);
  } else if (tag && !run.note?.tag)
    hint(
      (touchMode ? 'USE' : interact) +
        '    /    ' +
        (profile.tags & (1 << (tag.id - 1)) ? 'Play recording' : 'Recover tag') +
        '  ·  ' +
        tag.name +
        '     ' +
        stampMask(profile.tags) +
        '/3',
    );
  else if (s === 'search' && !ready && p.z > 421 && t < 9)
    hint(
      touchMode
        ? 'Left drag   Move      Right drag   Look'
        : padMode
          ? 'LS   Move     RS   Look'
          : 'WASD   Move      Click   Capture mouse      P   Menu',
    );
  else if (s === 'search' && run.rack && p.z <= briefingZ.intake) {
    const order = intakeGuide(run, touchMode, padMode);
    if (order && !run.note && (ready || run.rack.broken < 0 || run.rack.broken >= dustClears)) hint(order.action);
  } else if (ready)
    hint(
      (touchMode ? 'USE' : interact) +
        '    /    ' +
        (
          {
            search: 'Take ' + (run.armory?.weapon ?? Arms.guns[profile.starter as Gun]?.name ?? 'weapon'),
            heavy: 'Equip Gatling',
            pad: 'Activate transmat',
            extract: 'Return to vessel',
          } as Partial<Record<Step, string>>
        )[s],
    );
  else if (s === 'breach' && p.z < 275 && p.z > 258 && !live.length && !run.frag && !p.motion?.ledge && !run.note)
    hint(
      touchMode
        ? 'Drag farther to sprint   ·   Tap SLIDE while running'
        : padMode
          ? 'LB   Jump / climb     L3   Sprint     R3   Crouch / slide'
          : 'Space   Jump / climb     Shift   Sprint     C   Crouch / slide',
    );
  else if (s === 'strafe' && near(0, ringZ) < ringRadius(s)) hint('Wait for the ring to light');
  else if (defended && t >= 7 && t < 12 && !run.note && run.aim < 0.5)
    hint('Amber brackets    /    Sidestep the burst');
  // Only use the direction cue for a hostile not already identified on the compass.
  if (
    s !== 'search' &&
    !['boss', 'strafe', 'siege'].includes(s) &&
    (s !== 'pad' || !pending.length) &&
    live.length &&
    !waypoints.some((w) => w.threat)
  ) {
    const close = live.filter((e) => e.t > 0).sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0];
    if (close) {
      const a = g.project(close.x, (close.lift ?? 0) + 0.7, close.z);
      if ((a.depth < 0 || a.x < 0 || a.x > edge.w || a.y > 392 + edge.b) && near(close.x, close.z) > 7.2)
        mark(close.x, (close.lift ?? 0) + 0.45, close.z, orbitalsOpen);
    }
  }
}
/** A line of help at the foot of the screen. */
export function hint(s: string) {
  ctx.save();
  ctx.font = '10.5px DM';
  // Keep prompts between the loadout and right thumb controls.
  const left = 233 + edge.l,
    right = (touchMode ? 511 : 584) + edge.r,
    width = right - left;
  const line = ctx.measureText(s).width + 25 > width ? s.replace(/ {3,}/g, '  ') : s;
  const natural = ctx.measureText(line).width + 25,
    w = Math.min(width, natural),
    x = clamp(384 + edge.x, left + w / 2, right - w / 2);
  ctx.translate(x, edge.b);
  rect(-w / 2, 367, w, 23, '#080f18eb');
  rect(-w / 2, 367, 2, 23, gold);
  ctx.scale(w / natural, 1);
  text(line, 0, 382, 10.5, white, 'center');
  ctx.restore();
}
