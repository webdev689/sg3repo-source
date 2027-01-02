import { fieldKeys } from '../../platform/keyBindings.ts';
import { recorder } from './recorder.ts';
import { toolUp } from '../repairs.ts';
import { toolPrompt, yardGuide } from '../repairPrompts.ts';
import { foePin, rideHud } from './rideHud.ts';
import { vehicleOptics } from './vehicleOptics.ts';
import { called, gunned, mountOf, withGear, type Mount } from '../mount.ts';
import { rescueStep } from './rescueGuide.ts';
import { rescueHud } from './rescueHud.ts';
import { dropReturn, fieldClock, roadBearing, ringRadius, ringZ, routeMarker, threatRange } from './guidance.ts';
import { takesRows } from '../dialogue.ts';
import { replaySite } from '../records.ts';
import { navigation, drawCompass } from './compass.ts';
import { briefingZ } from '../../platform/briefings.ts';
import type { Gun, Step } from '../run.ts';
import { handsFull } from '../squad.ts';
import { gold, ice, rect, red, text, white } from './draw.ts';
import { drawUtilityEffect } from '../arms/utilityEffects.ts';
import { damageFilm, damageNumbers, feedback, lootDamage } from './feedback.ts';
import { drawPlates, platesOf } from './plates.ts';
import { Arms } from './elsewhere.ts';
import { drawFieldArms } from './fieldArms.ts';
import { strikeFlash } from './strikeScene.ts';
import { compactRange } from './compactRange.ts';
import { drawPrompt, fieldLane, type PromptLook } from './prompt.ts';
import { ctx, edge, field, g, near, padMode, prefs, profile, run, touchMode } from './frame.ts';
import { angle, atan2, pi } from './shared.ts';
import { shrikeBase, shrikeBody } from './level.ts';
import { passageHint } from './passage.ts';
import { supportHud } from './supportHud.ts';
import { calledNames } from './calledVehicles.ts';
import { calledRide, hatchHint } from './calledHud.ts';
import { landedNames } from './landed.ts';
import { landedPrompt, supportCue } from './supportCue.ts';
import { callGuide, FieldGuide } from './fieldGuide.ts';
import { Vault } from './vault.ts';
import { grenadeLesson, intakeHint, swapAction } from './intake.ts';
import { hollowGuide, hollowCaption, hollowSound } from './hollowGuide.ts';
import { weaponState } from './weapon.ts';
import { clearPickups } from './pickups.ts';
import { ARMORY } from '../arms/sheets.ts';
import { ordnanceIcon } from '../arms/ordnanceArt.ts';
import { drawOrbitals } from './quickOrbitals.ts';
import { drawControls, drawGear, fieldPen, fieldStrip } from './gear.ts';
import { traversalHud } from './traversal.ts';
import { strip, stripRow } from './strip.ts';
import { foesOf } from './conquestArmour.ts';
import { gunReadings, markFoes } from './conquestGun.ts';
import { drawPosts } from './conquestHud.ts';
import { missionHint, missionOf, missionPins, missionStrips } from './missionHud.ts';
import { fieldLock } from './lockHud.ts';
import { wayStrip } from './wayHud.ts';
import { drawMates, drawSquad, drawSuccessors, squadHint, squadPins } from './squadHud.ts';
import { RETURN_LABEL, returnReading } from '../../platform/missionAccess.ts';
import { projection, unitOrigin } from '../wrist.ts';
import { strikeDanger, strikeWarnings, strikeBottom } from './strikeHud.ts';
import { callSeconds } from './strikeCue.ts';
import { fleetImpact } from './battleOrders.ts';
import { exposed } from '../ordnance/observer.ts';
import { stageOf } from '../../platform/introStage.ts';
import { liveThrow } from '../demolition.ts';

/** A marker on the point `x, y, z`: a diamond where it is in view, an arrow at the edge where it is not. */
function mark(x: number, y: number, z: number, open: boolean, color = red, range = near(x, z)) {
  const a = g.project(x, y, z),
    p = run.p,
    d = Math.ceil(range),
    dir = angle(atan2(x - p.x, p.z - z) - p.yaw);
  const {
    off,
    x: X,
    y: projected,
    dx,
  } = routeMarker(edge, a, dir, {
    touch: touchMode,
    radio: takesRows(run.note),
    armed: Boolean(run.gun && (run.host.length || run.aim > 0.5)),
    hostile: true,
  });
  // The expanded Orbital list covers the upper-right corner.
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
/** The HUD of whoever is at a gun in a fight for command posts. */
function conquestRide(mount: Mount, target: number) {
  drawPosts();
  drawMates(run, () => undefined);
  gunReadings(run.conquest!, mount);
  if (!run.dead) strikeWarnings();
  const foes = foesOf(run.conquest!, 160).map(foePin);
  drawCompass(ctx, edge, run.p.yaw, [...missionPins(run, target), ...squadPins(run), ...foes]);
  missionStrips(run, target);
  // How it is driven and left, while it stands or somebody is on their way out of it.
  const prompt = missionHint(run, touchMode ? 'OUT' : padMode ? 'Y' : 'E'),
    speed = Math.abs(run.vehicles?.find(({ id }) => id === mount.id)?.speed ?? 0);
  const keys = touchMode
    ? 'Stick   Drive'
    : padMode
      ? 'Left stick   Drive     A   Brake'
      : 'W A S D   Drive     Space   Brake';
  if (prompt && (speed < 3 || run.conquest?.use?.held)) {
    const said = speed < 3 ? `${keys}     ${prompt[0]}` : 'Braking to get out';
    hint(said, prompt[1]);
  }
}
const guide = new FieldGuide();

/** The HUD of the steps the player moves in. */
export function hud(target = -1, orbitalsOpen = false, orbitalWrist = Number(orbitalsOpen), ordersOpen = false) {
  fieldHud(target, orbitalsOpen, orbitalWrist, ordersOpen);
  returnWarning(false);
}

/** Even on a short landscape screen the top 46 logical pixels are clear of the grids. */
export function lootWarnings() {
  lootDamage();
  strikeFlash();
  // The card carries its own live return clock. Give a simultaneous blast the directional prompt.
  const lane = { left: 76 + edge.l, right: 506 + edge.r, center: 291 + (edge.l + edge.r) / 2, top: edge.t + 6 };
  const { target, danger, elapsed, remaining } = supportCue(run);
  const strike =
    strikeDanger() ??
    (danger && target && elapsed !== null
      ? { heading: atan2(run.p.x - target.x, target.z - run.p.z) - run.p.yaw, risk: { label: callSeconds(remaining) } }
      : undefined);
  if (strike) {
    drawPrompt(
      ctx,
      'GET CLEAR',
      {
        ...lane,
        touch: touchMode,
        tone: red,
        heading: strike.heading,
        reading: strike.risk?.label ?? 'INCOMING',
      },
      'strike',
    );
  } else returnWarning(false, lane);

  // Move the two regular compass rows (36 and 73) to the clear right corner.
  ctx.save();
  ctx.translate(254 + (edge.r - edge.l) / 2, 2 - 36);
  const exit = missionOf(run)?.exit;
  if (exit && (exit.phase === 'arriving' || exit.phase === 'closing')) wayStrip(run, exit, '');
  ctx.translate(0, 20 - (73 - 36));
  fieldLock();
  ctx.restore();
}

/** Above the sights on foot and in every seat. Keep the warning below the wrist projection when it is raised. */
export function returnWarning(wrist: boolean, lane?: Pick<PromptLook, 'center' | 'left' | 'right' | 'top'>) {
  const clock = run.returnToArea;
  if (!clock || run.dead || run.p.hp <= 0) return;
  const { left, span, bearing } = clock;
  const urgent = left <= 3;
  const [x, y] = unitOrigin(edge);
  // Below the wrist, the right-hand strip belongs to pickup receipts. In the field the plate ends above the arcs
  // that show where a hit came from. A concurrent strike has an arrow that rotates under its plate.
  const strike = run.works?.length || fleetImpact(run.conquest, exposed(run))?.danger;
  const top = Math.max(125 + edge.y, strike ? strikeBottom() + 3 : 0);
  drawPrompt(
    ctx,
    RETURN_LABEL,
    {
      center: x + (wrist ? projection.mapX + projection.mapWidth / 2 : 384),
      left: wrist ? x + projection.mapX : 222 + edge.l,
      right: wrist ? x + projection.divider - 24 : (touchMode ? 514 : 546) + edge.r,
      top: wrist ? Math.min(y + projection.bottom + 12, 432 + edge.b - 36) : top,
      ...lane,
      touch: touchMode,
      size: 14,
      tone: urgent ? red : gold,
      heading: angle(bearing - (wrist ? run.p.yaw : g.cam.yaw)),
      reading: returnReading(left),
      progress: left / span,
    },
    'return',
  );
}

function fieldHud(target: number, orbitalsOpen: boolean, orbitalWrist: number, ordersOpen: boolean) {
  const phase = rescueStep(run);
  if (phase) return rescueHud(phase);
  const mount = mountOf(run);
  if (mount && gunned(mount) && g.cam.gunner === mount.id) {
    const car = run.vehicles?.find(({ id }) => id === mount.id);
    if (car) vehicleOptics(ctx, edge, withGear(car, run.conquest), mount, run.t, prefs.steady);
  }
  if (run.pursuit) return mount && gunned(mount) && rideHud(run.pursuit, mount);
  const mode = touchMode ? 'touch' : padMode ? 'pad' : 'keys';
  if (mount) {
    if (called(mount)) calledRide(target);
    else conquestRide(mount, target);
    if (!run.dead) drawControls(ctx, fieldPen(ctx, ARMORY), fieldStrip(run, profile, edge, mode, false, prefs));
    return;
  }
  const { step: s, age: t, p } = run;
  // The walkable deck shares Sol Court's controls and Signal plates in HomeRoute.
  if (stageOf(s).screen === 'hub') return;
  const activeFrag = liveThrow(run);
  const lesson =
    !profile.drill && !orbitalsOpen && !ordersOpen && !handsFull(run) && !missionOf(run)
      ? grenadeLesson(run, touchMode, padMode, prefs)
      : undefined;
  const state = weaponState();
  const collecting = run.support?.crate?.near && !toolUp(run);
  if (run.utilityConfirmation) drawUtilityEffect(ctx, edge, run, run.utilityConfirmation, prefs);
  const { pending, current, ready, waypoints, live, boss } = navigation(run, target, !!profile.drill);
  const meter = s === 'boss' && boss;
  damageFilm();
  drawPlates(ctx, platesOf(run, g, edge, !!profile.drill));
  drawPosts();
  if (run.conquest) markFoes(run.conquest);
  drawMates(run, (x, y, z, color) => mark(x, y, z, orbitalsOpen, color));
  damageNumbers(!!meter);
  drawFieldArms(state, orbitalWrist);
  strikeFlash();
  const bracketed = feedback();
  const listOpen = orbitalsOpen || (mode === 'keys' && ordersOpen);
  drawGear(ctx, ARMORY, run, profile, edge, mode, !!state.secondary, listOpen, lesson?.light, prefs);
  traversalHud();
  if (run.brought) landedNames();
  if (run.brought || run.front) calledNames();
  // A strike's warning lies over the names in the world.
  supportHud(orbitalsOpen, orbitalWrist);
  const use = touchMode ? 'Use' : padMode ? 'A' : fieldKeys(prefs).interact;
  if (meter) Vault.fight(meter);
  if (!run.dead) drawCompass(ctx, edge, p.yaw, waypoints);
  const message = hollowCaption(run.hollow);
  const sound = hollowSound(run.hollow);
  if (message && !run.dead)
    stripRow(124, 36, sound ? 48 : 33, () => {
      rect(-119, 4, 2, sound ? 39 : 24, gold);
      text(message[0], -110, 13, 10.5, gold, 'left', 'Space');
      text(message[1], -110, 26, 11.5, white, 'left', 'Space');
      if (sound) text(sound, -110, 40, 10.5, ice, 'left', 'Space');
    });
  if (s === 'siege' || s === 'strafe') {
    // Keep the strike cue under the compass, clear of the Orbital tab.
    const { progress, seconds } = fieldClock(s, t);
    const road = s === 'siege' ? roadBearing(t, p) : null;
    const label =
      road !== null
        ? 'PANTHERS / FLETCHER IN'
        : s === 'strafe'
          ? 'FLETCHER / TIME LEFT'
          : 'WAVE 0' + run.wave + ' / FLETCHER IN';
    strip(label, seconds + ' S', progress, {
      ticks: s === 'siege' ? [10, 21].map((at) => fieldClock('siege', at).progress) : [],
      road,
    });
  } else if (missionOf(run)) missionStrips(run, target);
  drawOrbitals(ctx, ARMORY, run, profile, edge, mode, orbitalsOpen, ordnanceIcon('Gatling', true), prefs);
  drawSquad(ARMORY, run, mode, ordersOpen);
  drawSuccessors(ARMORY, run, mode);
  // Nothing below can be done by a soldier who has fallen.
  if (run.dead) return;
  const mission = missionOf(run);
  const carrying = handsFull(run);
  // Last Stand has its own choice of soldier. A casualty cannot loot, board or interact.
  const rescue = squadHint(run, use, mode);
  const missionPrompt = rescue ?? (mission && !carrying && missionHint(run, use));
  const hideUtility = mode === 'keys' && listOpen;
  const yard = s === 'repair' && !hideUtility ? yardGuide(run, touchMode, padMode, prefs) : undefined;
  const obstacle = (s === 'breach' || s === 'survivors') && passageHint(run, touchMode, padMode, prefs);
  // A ledge in reach is the next press; one still to walk to waits for the station the soldier stands at.
  const climb = run.p.motion?.ledge !== 0 && obstacle;
  const swapGun = swapAction(run.rack, touchMode, padMode, prefs);
  const returnHint = dropReturn(s, p.z, !!profile.drill);
  const stranded = s === 'survivors' && pending.find((site) => site.progress > 0 && near(site.x, site.z) < 9);
  // Using a box or launching a drone occupies the hands just like a Medpatch.
  const usingItem = run.utility?.held && run.utility.item.kind !== 'repairTool';
  const full = carrying || usingItem;
  const waiting = full ? undefined : landedPrompt(use, run, profile);
  const door = full ? undefined : hatchHint(hideUtility);
  const tool = full || hideUtility ? undefined : toolPrompt(run, touchMode, padMode, prefs);
  const hollow = hollowGuide(run, touchMode, padMode, prefs);
  const calling = orbitalsOpen || (run.brought && run.action === 'throw' && run.ordnance === 'ready');
  // Do not cover the last boarding call with a crate, a vehicle or a lesson.
  if ((rescue || mission?.exit.phase === 'closing') && missionPrompt) {
    hint(...missionPrompt);
  } else if (usingItem || run.blade?.ready === false || p.motion?.kind === 'climb' || p.motion?.kind === 'mantle') {
    // Wait for the hands to come free before advertising a new interaction.
    if (activeFrag && lesson?.field) hint(lesson.field);
  } else if (calling && !activeFrag && !full && !profile.drill && !profile.practice && !returnHint) {
    const call = callGuide(run, profile, mode, orbitalsOpen, prefs);
    if (call) hint(call);
  } else if (hollow?.field && (!run.note || run.hollow?.canCut || run.hollow?.pickup)) {
    hint(hollow.field);
  } else if (waiting) {
    hint(waiting);
  } else if (collecting && !full) {
    hint(use + '   Resupply · Health, ammo and grenades');
  } else if (tool?.progress !== undefined) {
    hint(tool.prompt, tool);
  } else if (run.tail && !full) {
    hint(`${use}   Resupply · ${run.tail.left} left on the rack`);
  } else if (door) {
    hint(...door);
  } else if (missionPrompt) {
    hint(...missionPrompt);
  } else if (activeFrag || (profile.drill && (run.frag?.age ?? NaN) < 2.42)) {
    // A single warning on the existing plate if the player crosses the west throw line.
    if (lesson?.field) hint(lesson.field);
  } else if (profile.drill && (s === 'throw' || s === 'heavy') && !ready) {
    const swap = touchMode ? 'HAND' : padMode ? 'D-pad →' : 'H';
    hint(swap + '   ' + (profile.steel ? 'Human hand' : 'Bionic hand'));
  } else if (s === 'breach' && run.bridge && run.bridge < 1) {
    hint('Pump hall · Bridge extending', { progress: run.bridge });
  } else if (replaySite(run)) {
    hint(use + '   Replay recorder');
  } else if (swapGun) {
    hint(swapGun);
  } else if (returnHint) {
    hint(returnHint);
  } else if (climb) {
    hint(climb);
  } else if (current) {
    if (s === 'survivors')
      hint((current.x > 0 ? 'Follow carrier' : 'Hold position') + ' · Copying', {
        reading: Math.floor(current.progress * 100) + '%',
        progress: current.progress,
      });
    else hint(use + '   ' + (s === 'breach' ? 'Reset breaker' : 'Link ground relay'));
  } else if (stranded) {
    const [state, reading = ''] = recorder(stranded, near(stranded.x, stranded.z)).split('  ');
    hint((stranded.x > 0 ? 'Catch up to carrier' : 'Return to recorder') + ' · ' + state, {
      reading,
      progress: stranded.progress,
    });
  } else if (lesson?.field) {
    hint(lesson.field);
  } else if (obstacle) {
    hint(obstacle);
  } else if (s === 'search' && run.rack && p.z <= briefingZ.intake) {
    const prompt = intakeHint(run, touchMode, padMode, prefs);
    if (prompt && !run.note) hint(prompt);
  } else if (yard?.prompt) {
    hint(yard.prompt, yard);
  } else if (tool) {
    hint(tool.prompt);
  } else if (ready)
    hint(
      use +
        '   ' +
        (
          {
            search: 'Take ' + (run.armory?.weapon ?? Arms.guns[profile.starter as Gun]?.name ?? 'weapon'),
            heavy: 'Equip Gatling',
            pad: 'Activate transmat',
          } as Partial<Record<Step, string>>
        )[s],
    );
  else if (s === 'strafe' && near(0, ringZ) < ringRadius(s)) hint('Hold until Fletcher clears the yard');
  else if (!ordersOpen && !orbitalsOpen && !full && !takesRows(run.note)) {
    const tip = guide.hint(run, profile, mode, !!state.secondary, target, !!bracketed, prefs);
    if (tip) hint(tip);
  }
  // Only use the direction cue for a hostile not already identified on the compass.
  if (
    s !== 'search' &&
    !['boss', 'strafe', 'siege'].includes(s) &&
    (s !== 'pad' || !pending.length) &&
    live.length &&
    // Over open country nobody is given away before they are seen.
    !field?.shift &&
    !field?.chart &&
    !waypoints.some((w) => w.threat)
  ) {
    const close = live.filter((e) => e.t > 0).sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0];
    if (close) {
      const { x, z, lift = 0, shrike } = close;
      const y = shrike ? shrikeBase(close) + shrikeBody.core : lift + 0.7;
      const range = threatRange(edge, g.project(x, y, z), near(x, z), shrike ? y - p.y : undefined);
      if (range !== undefined) mark(x, shrike ? y : lift + 0.45, z, orbitalsOpen, red, range);
    }
  }
}
/** A line of help at the foot of the screen, between the loadout and the right thumb's controls. */
export function hint(line: string, more?: Pick<PromptLook, 'reading' | 'progress' | 'pilot'>) {
  drawPrompt(ctx, line, {
    ...more,
    ...fieldLane(edge, touchMode),
    top: 365 + edge.b,
    touch: touchMode,
  });
}
