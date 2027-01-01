import { lootColor } from '../../platform/loot.ts';
import { oreState } from '../findSource.ts';
import { fieldKeys } from '../../platform/keyBindings.ts';
import { amber, cap, cut, glow, marker, muted, night, paper } from './watchInk.ts';
import { yardPlan } from './yardPlan.ts';
import { fieldPlan, fieldView, scan } from './fieldPlan.ts';
import { fleetImpact } from './battleOrders.ts';
import { exposed } from '../ordnance/observer.ts';
import { uphill } from './strataPlan.ts';
import { promptArrow } from './prompt.ts';
import { heading } from './compass.ts';
import { activeStop, orders, type Stop } from './watchOrders.ts';
import { rescueStep } from './rescueGuide.ts';
// North-up plot of the same room, damage state and collision strips used for movement.
// All distances alongside numbered destinations use their walkable route through the hull.
import { firstContact } from './contactHud.ts';
import { projection, type Wrist } from '../wrist.ts';
import { rect, text, white, ice, gold, red } from './draw.ts';
import { ctx, field, near, outside, padMode, prefs, profile, run, touchMode } from './frame.ts';
import { wristActor } from './wristArt.ts';
import { frameName } from '../../rules/vehicles.ts';
import { hullPercent, mountOf, withGear } from '../mount.ts';
import { vehiclePlan } from './calledHud.ts';
import { handsOf } from '../squad.ts';
import { relay, strikeRadius, supportCue } from './supportCue.ts';
import { wayOut } from './strikeCue.ts';
import { bays, ringRadius, ringZ } from './guidance.ts';
import { campNest } from './nests.ts';
import { landingAt } from './landing.ts';
import { onFloor } from './deckContact.ts';
import { campMark } from '../../platform/campMark.ts';
import { findInk, mapFinds } from './finds.ts';
import { squadTint } from './squadHud.ts';
import { breachRadius } from '../operations/shiftLimits.ts';
import { elevation, floors, lift, tier } from '../operations/shiftStrata.ts';
import { breachCue } from './expeditionHud.ts';
import { clock } from './wayHud.ts';
import { missionOf, tracking } from './missionHud.ts';
import { compartment, pin, shipPlan, view } from './shipPlan.ts';
import { stores } from './shared.ts';
import { stageOf } from '../../platform/introStage.ts';

const blue = '#77a8ff',
  mint = '#83e9ae';
function disc(x: number, y: number, r: number, col: string, ring = false) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (ring) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 1;
    ctx.stroke();
  } else {
    ctx.fillStyle = col;
    ctx.fill();
  }
}

// Only an intact deposit gets the silver hexagon. Broken rock can still hold an ordinary find.
const silver = lootColor({ kind: 'alloy', tier: 0 });
function oreMark(x: number, y: number) {
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.lineTo(x - 2.5, y - 4.5);
  ctx.lineTo(x + 2.5, y - 4.5);
  ctx.lineTo(x + 5, y);
  ctx.lineTo(x + 2.5, y + 4.5);
  ctx.lineTo(x - 2.5, y + 4.5);
  ctx.closePath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = night;
  ctx.stroke();
  ctx.fillStyle = silver;
  ctx.fill();
  rect(x - 2.5, y - 1, 5, 2, night);
}

function cacheMark(x: number, y: number, searched = false) {
  if (searched) {
    rect(x - 3.5, y - 3.5, 7, 7, amber);
    rect(x - 2, y - 4, 4, 5.5, night);
    return;
  }
  rect(x - 3.5, y - 3.5, 7, 7, glow);
  rect(x - 2, y - 2, 4, 4, night);
}

function threat(x: number, y: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - 4.5);
  ctx.lineTo(x + 4.5, y + 3.5);
  ctx.lineTo(x - 4.5, y + 3.5);
  ctx.closePath();
  ctx.strokeStyle = night;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ff796a';
  ctx.fill();
}
function aid(x: number, y: number) {
  rect(x - 5, y - 2, 10, 4, night);
  rect(x - 2, y - 5, 4, 10, night);
  rect(x - 4.5, y - 1.25, 9, 2.5, mint);
  rect(x - 1.25, y - 4.5, 2.5, 9, mint);
}
function plot(w: Wrist, stops: Stop[], active: number, route: string, pair: boolean) {
  w.pins.length = 0;
  const { p } = run,
    yard = outside();
  const phase = rescueStep(run);
  const project = field
    ? fieldView(p.x, p.z, w.zoom)
    : phase
      ? compartment(p, w.zoom)
      : view(p.x, p.z, w.zoom, yard, !!profile.drill);
  const { scale, cx, cz, across, down, gutter } = project;
  function block(x: number, z: number, width: number, depth: number, color: string, line = '') {
    const a = across(x - width / 2),
      b = down(z - depth / 2);
    rect(a, b, width * scale, depth * scale, color);
    if (line) {
      ctx.strokeStyle = line;
      ctx.lineWidth = 1;
      ctx.strokeRect(a, b, width * scale, depth * scale);
    }
  }
  // Fit the native deck chart uniformly so the metre scale and touch pins agree.
  const { mapX, mapY, mapWidth } = projection;
  const fit = mapWidth / 406;
  ctx.save();
  ctx.translate(mapX, mapY);
  ctx.scale(fit, fit);
  ctx.translate(-60, -74);
  ctx.save();
  ctx.beginPath();
  ctx.rect(60 + gutter, 74, 406 - gutter, 222);
  ctx.clip();
  rect(59, 73, 408, 224, '#071726d9');
  const px = across(p.x),
    py = down(p.z);

  const feet = p.motion?.height ?? field?.height(p.x, p.z) ?? 0;
  const shift = field?.shift;
  const level = shift ? elevation(shift, p.z) : 0;
  const landing = field && w.zoom ? landingAt(field, p, feet) : undefined;
  const mapHeight = landing?.height ?? feet;
  if (field) fieldPlan(project, landing);
  else if (yard) {
    yardPlan(project);
    disc(across(0), down(ringZ), ringRadius(run.step) * scale, '#568fff25');
    disc(across(0), down(ringZ), ringRadius(run.step) * scale, blue, true);
  } else {
    shipPlan(block, across, down, !!profile.drill);
    for (const face of profile.drill ? [] : (run.ramps ?? [])) {
      const dz = face.z1 - face.z0 - 2;
      const x = (face.x0 + face.x1) / 2,
        z = (face.z0 + face.z1) / 2;
      const dir = Math.sign(face.y1 - face.y0);
      block(x, z, face.x1 - face.x0, dz, dir ? '#48ace548' : '#66deed82');
      if (!dir) continue;
      ctx.strokeStyle = '#91eaff9c';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let iz = -4; iz <= 4; iz += 2) {
        ctx.moveTo(across(x - dir * 0.45), down(z + iz - 0.54));
        ctx.lineTo(across(x + dir * 0.2), down(z + iz));
        ctx.lineTo(across(x - dir * 0.45), down(z + iz + 0.54));
      }
      ctx.stroke();
    }
    if (phase === 'find' || phase === 'carry') block(0, 425.9, 5.4, 0.23, red);
    if (run.contactClosed && !profile.drill) block(0, 284, 5.4, 0.43, red);
    for (const wall of profile.drill ? [] : run.walls) {
      if (wall.broken >= 0 || wall.base) continue;
      const solid = wall.kind === 'hull';
      block(
        wall.x,
        wall.z,
        wall.w,
        wall.d,
        solid ? '#041d2b' : wall.kind === 'frag' ? red : ice,
        solid ? '#3b9da9' : '',
      );
    }
  }
  const grid = field ? (w.zoom ? 10 : field.chart ? 100 : 50) : 5;
  for (let i = Math.floor((cx - 203 / scale) / grid) * grid; i <= cx + 203 / scale; i += grid)
    rect(across(i), 74, 0.6, 222, '#8cdeef22');
  for (let i = Math.floor((cz - 114 / scale) / grid) * grid; i <= cz + 114 / scale; i += grid)
    rect(60, down(i), 406, 0.6, '#8cdeef22');
  for (const c of profile.drill ? [] : run.cover)
    if (c.hp > 0) block(c.x, c.z, c.side ? 0.68 : 0.96, c.side ? 0.96 : 0.68, '#88a7b3');
  // A quiet radial pulse instead of a moving filter over text or icons.
  const wash = ctx.createRadialGradient(px, py, 4, px, py, 120);
  wash.addColorStop(0, '#52dbcc29');
  wash.addColorStop(1, '#52dbcc00');
  rect(60, 74, 406, 222, wash);
  if (!prefs.steady) {
    const sweep = (w.clock * 0.39) % 1;
    disc(px, py, 16 + 115 * sweep, 'rgba(123,235,223,' + 0.3 * (1 - sweep) + ')', true);
  }
  const next = stops[active];
  if (next?.path.length) {
    ctx.beginPath();
    ctx.moveTo(across(p.x), down(p.z));
    for (const [x, z] of next.path) ctx.lineTo(across(x), down(z));
    ctx.strokeStyle = '#1a1a21';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.setLineDash([5, 3]);
    ctx.lineDashOffset = prefs.steady ? 0 : -w.clock * 10;
    ctx.strokeStyle = route;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const { crate, crates = [] } = run.support ?? {};
  for (const cache of yard && crate ? [crate, ...crates] : []) {
    const u = across(cache.x),
      v = down(cache.z);
    rect(u - 6, v - 6, 12, 12, mint);
    text('+', u, v + 4, 13, '#091420', 'center', 'Space');
  }
  for (const { flight } of yard ? handsOf(run) : []) {
    if (!flight) continue;
    const strike = flight.slot === 3;
    if (strike) disc(across(flight.x), down(flight.z), scale * strikeRadius, '#fa674727');
    disc(across(flight.x), down(flight.z), scale * (strike ? strikeRadius : 2.8), strike ? red : mint, true);
  }
  for (const s of stores)
    if (!profile.drill && !field && s.out === yard && s.type === 'aid' && run.used[s.id] === undefined) {
      const x = across(s.x),
        y = down(s.z);
      aid(x, y);
    }
  for (const cache of run.sortie?.caches ?? [])
    if (cache.opened === null && near(cache.x, cache.z) < scan(run)) aid(across(cache.x), down(cache.z));
  const marks = mapFinds(missionOf(run)?.finds ?? [], mapHeight, field);
  for (const { find, rise } of marks) {
    if (near(find.x, find.z) >= scan(run)) continue;
    const tint = findInk(find);
    const x = across(find.x),
      y = down(find.z);
    const gap = shift ? tier(shift, find.z) - tier(shift, p.z) : rise;
    if (gap) {
      const direction = Math.sign(gap);
      ctx.beginPath();
      ctx.moveTo(x - 3, y + direction * 2);
      ctx.lineTo(x, y - direction * 2);
      ctx.lineTo(x + 3, y + direction * 2);
      ctx.strokeStyle = glow;
      ctx.lineWidth = 1.75;
      ctx.stroke();
    } else if (oreState(find) === 'intact') oreMark(x, y);
    else if (tint) disc(x, y, 4, tint);
    else cacheMark(x, y, find.searched);
  }
  const breach = run.expedition?.warning;
  if (breach) {
    const x = across(breach.x),
      y = down(breach.z),
      radius = Math.max(5, breachRadius * scale);
    disc(x, y, radius, '#ff645541');
    disc(x, y, radius, red, true);
  }
  const rounds = run.soldier?.supply;
  if (rounds) disc(across(rounds[0]), down(rounds[1]), 4, '#9edaff', true);
  if (stageOf(run.step).relay && !firstContact(run)) {
    if (!profile.boostPack) {
      disc(across(relay.x), down(relay.z), 6, blue);
      text('B', across(relay.x), down(relay.z) + 3, 9, '#091420', 'center', 'Space');
    }
    if (run.walls.some((a) => a.kind === 'frag' && a.broken < 0)) disc(across(-17), down(bays[0].station), 3, gold);
  }
  for (const h of run.host)
    if (
      h.t >= 0 &&
      h.hp > 0 &&
      h.contact !== 'scout' &&
      // On a continuous ramp, keep nearby contacts across the midpoint until a full floor separates them.
      (shift
        ? near(h.x, h.z) < scan(run) && Math.abs(elevation(shift, h.z) - level) < lift
        : !field?.chart || near(h.x, h.z) < scan(run) || h.id === run.sortie?.call?.id) &&
      (h.kind !== 'nest' || !campNest(h)) &&
      (!field || onFloor(field, p, mapHeight, h, h.lift ?? 0))
    ) {
      const x = across(h.x),
        y = down(h.z);
      if (h.rifle && h.status === 'attack') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(h.rifle.facing);
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(-3, -4);
        ctx.lineTo(3, -4);
        ctx.fill();
        ctx.restore();
      }
      if (h.kind === 'nest') campMark(ctx, x, y, { size: 'light' }, 0.62);
      else threat(x, y);
    }
  stops.forEach((s, i) => {
    if (!s.done && !s.path.length) return;
    const { x, y, angle } = pin(project, [p.x, p.z], s.done ? [[s.x, s.z]] : s.path);
    if (angle !== undefined) {
      // Only the followed route gets a continuation arrow. Two separate
      // stops often share one narrow doorway and would overlap here.
      if (i !== active) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -6);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.strokeStyle = '#061620';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = route;
      ctx.fill();
      ctx.restore();
      return;
    }

    // Keep Dorset aim and facing visible beneath a tracked hostile.
    if (s.hostile) {
      if (i === active) disc(x, y, 11.5, route, true);
      return;
    }
    marker(x, y, s.mark ?? i + 1, i === active, s.done ? mint : i === active ? route : amber, s.done);
    if (pair && !s.done && w.progress >= 0.97 && w.raised)
      w.pins.push({ x: mapX + (x - 60) * fit, y: mapY + (y - 74) * fit, key: i === 0 ? 'focusA' : 'focusB' });
  });
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(p.yaw);
  const fov = ctx.createRadialGradient(0, 0, 0, 0, 0, 52);
  fov.addColorStop(0, '#b9f8ff65');
  fov.addColorStop(1, '#72dfff03');
  ctx.fillStyle = fov;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 52, -2.2, -0.94);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.strokeStyle = '#091420';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = white;
  ctx.fill();
  ctx.restore();
  if (run.returnToArea && !run.dead && p.hp > 0) {
    // The chart is north-up. The field prompt is relative to the player's view.
    const { bearing, left } = run.returnToArea;
    promptArrow(ctx, px + Math.sin(bearing) * 17, py - Math.cos(bearing) * 17, bearing, left <= 3 ? red : gold);
  }
  ctx.restore();
  const car = run.ride && run.vehicles?.find(({ id }) => id === run.ride?.id);
  const vehicle = car && withGear(car, run.conquest);
  if (w.zoom) {
    // Keep the same heading on either scale. A seat uses the dashboard's own diagram.
    ctx.save();
    rect(60, 74, 82, 222, '#0b2132e0');
    rect(141, 74, 0.7, 222, '#7ef9f18e');
    ctx.globalAlpha *= 0.94;
    if (vehicle) {
      if (vehicle.roam) vehiclePlan(101, 140, { ...vehicle, roam: vehicle.roam });
    } else if (!run.ride) {
      const cell = wristActor(w.progress, w.clock, w.tap, !w.raised);
      ctx.drawImage(cell, 9, 8, 72, 69, 53, 111, 86, 82);
    }
    ctx.restore();
    const storey = shift ? { floor: tier(shift, p.z), count: floors(shift), stairs: false } : landing;
    if (storey) {
      text(storey.stairs ? 'STAIRS' : 'FLOOR', 101, 245, 9, glow, 'center', 'Space');
      text(storey.floor + ' / ' + storey.count, 101, 259, 12, white, 'center');
    }
    text(car ? frameName[car.frame].toUpperCase() : 'YOU', 101, 208, 11, glow, 'center', 'Space');
    text(String(heading(p.yaw)).padStart(3, '0') + '°', 101, 228, 13, white, 'center');
  }

  const metres = phase ? 1 : grid;
  const bar = w.zoom ? 68 : 66;
  if (!w.zoom) rect(62, 274, metres * scale + 36, 20, '#091726ef');
  rect(bar, 285, metres * scale, 1, muted);
  for (const pos of [bar, bar - 1 + metres * scale]) rect(pos, 281, 1, 5, muted);
  text(
    metres + ' m',
    w.zoom ? 101 : bar + 5 + metres * scale,
    w.zoom ? 276 : 288,
    9,
    paper,
    w.zoom ? 'center' : 'left',
  );
  text('N', 451, 89, 10, paper, 'center', 'Space');
  ctx.beginPath();
  ctx.moveTo(451, 92);
  ctx.lineTo(456, 102);
  ctx.lineTo(451, 99);
  ctx.lineTo(446, 102);
  ctx.closePath();
  ctx.fillStyle = glow;
  ctx.fill();
  ctx.restore();
  // Keep the live hull visible even on the overview. The legend below stays free for strike warnings.
  if (vehicle && !shift) {
    const hull = hullPercent(vehicle);
    const hit = (vehicle.roam?.shows ?? 0) > 0;
    const label = (hit ? 'HIT   ' : '') + 'HULL ' + hull + '%';
    text(label, 371, 43, 10.5, hit || hull < 50 ? red : paper, 'right');
  }
  ctx.save();
  ctx.translate(0, 24);
  const legend = phase
    ? phase === 'aid'
      ? []
      : ['CONDUIT']
    : stageOf(run.step).uphill
      ? ['UPHILL']
      : field
        ? [
            ...(shift ? ['UPHILL'] : run.sortie ? ['CAMP'] : run.conquest ? ['ALLY'] : []),
            'ALLOY',
            'CACHE',
            'TRANSMAT',
            'HOSTILE',
          ]
        : yard
          ? ['AID', 'TRANSMAT', 'DORSET']
          : ['CLIMB', 'SEAL', 'AID', 'HOSTILE'];
  // Fit the mission's seven keys between the map edges without shrinking the type.
  const gap = legend.length === 5 ? 29 : legend.length === 4 ? 43 : 67;
  let left = 57;
  for (const key of ['YOU', 'ROUTE', ...legend]) {
    if (key === 'HOSTILE' || key === 'DORSET') threat(left, 298);
    else if (key === 'AID') aid(left, 298);
    else if (key === 'ALLOY') oreMark(left, 298);
    else if (key === 'CACHE') cacheMark(left, 298);
    else if (key === 'UPHILL' && shift) uphill(left, 298, shift.descending);
    else if (key === 'CAMP') campMark(ctx, left, 299, { size: 'light' }, 0.62);
    else if (key === 'ALLY') disc(left, 298, 2.6, squadTint);
    else if (key === 'TRANSMAT') disc(left, 298, 4, blue, true);
    else if (key === 'ROUTE') {
      rect(left - 6, 297, 5, 2, route);
      rect(left + 1, 297, 5, 2, route);
    } else if (key === 'YOU') {
      ctx.beginPath();
      ctx.moveTo(left, 293);
      ctx.lineTo(left + 4, 302);
      ctx.lineTo(left, 300);
      ctx.lineTo(left - 4, 302);
      ctx.closePath();
      ctx.fillStyle = paper;
      ctx.fill();
    } else rect(left - 3, 295, 6, 6, key === 'SEAL' || key === 'CONDUIT' ? red : ice);
    text(key, left + 9, 301.5, 9.4, muted, 'left', 'Space');
    left += key.length * 5.65 + gap;
  }
  ctx.restore();
}

function guidance(label: string, x: number, y: number, color: string, step = 15) {
  ctx.font = '11.5px Space,sans-serif';
  let line = '';
  for (const word of label.split(/ +/)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > 196) {
      text(line, x, y, 11.5, color, 'left', 'Space');
      line = word;
      y += step;
    } else line = next;
  }
  if (line) text(line, x, y, 11.5, color, 'left', 'Space');
  return y;
}

/** The size, no more than the `size` the pen is set to, at which `label` keeps to `space`. */
const fitting = (label: string, size: number, space: number) =>
  Math.min(size, (size * space) / Math.max(1, ctx.measureText(label).width));

export function chart(w: Wrist) {
  const tracked = w.tracked(run);
  const [title, stops, action, hint] = orders(tracked);
  // An open mission's jobs and a fight's posts come in order, the one tracked first.
  const follows = tracking(run, tracked),
    ordered = follows !== undefined,
    // Defense can show a gate and the machine together, but neither accepts a pin.
    pair = stops.length === 2 && (ordered || !missionOf(run));
  const { active, pinned } = ordered ? { active: 0, pinned: pair && follows } : activeStop(stops, pair ? tracked : -1);

  const phase = rescueStep(run);
  const route = phase === 'carry' || phase === 'aid' ? ice : pinned ? glow : amber;
  const end = projection.mapX + projection.mapWidth;
  rect(49, 55, end - 49, 0.75, '#81adb451');
  const keys = fieldKeys(padMode || mountOf(run) ? undefined : prefs);
  if (!touchMode) cap(padMode ? 'A' : keys.interact, end - 70, 39, glow);
  text(w.zoom ? 'ZOOM OUT' : 'ZOOM IN', end - 3, 43, 10.5, glow, 'right', 'Space');
  plot(w, stops, active, route, pair);

  const x = projection.divider + 12,
    width = projection.right - 16 - x;
  const right = x + width;
  const completed = stops.filter((s) => s.done).length;
  text(title, x + 3, 86, 16, paper, 'left', 'Barlow');
  if (pair && !ordered) text(completed + ' / 2', right - 3, 86, 11.5, muted, 'right');
  stops.forEach((s, i) => {
    const y = projection.tasks + i * projection.taskHeight;
    const sel = i === active;
    const tone = s.done ? mint : sel ? route : amber;
    cut(x, y, width, projection.taskHeight - 6, 5, sel ? tone + '16' : '#101f31b8', sel ? tone + '89' : '#304858');
    marker(x + 23, y + 29, s.mark ?? i + 1, sel, tone, s.done);
    const keyed = pair && !touchMode && !s.done;
    if (keyed) cap(i === 0 ? keys.lookUp : keys.lookDown, right - 18, y + 19, sel ? tone : muted);
    ctx.font = '14px Space,sans-serif';
    text(s.title, x + 45, y + 24, fitting(s.title, 14, width - (keyed ? 76 : 50)), paper, 'left', 'Space');
    const detail =
      stageOf(run.step).transmat === 'power' && pair && sel
        ? pinned
          ? 'Tracking'
          : completed
            ? 'Remaining'
            : 'Nearest'
        : field?.shift
          ? 'F' + tier(field.shift, s.z) + ' · ' + s.hint
          : s.hint;
    const dist = s.path.length ? (phase ? s.distance.toFixed(1) : Math.ceil(s.distance)) + ' m' : '—';
    ctx.font = '11.5px DM, monospace';
    const space = width - 58 - (s.done ? 0 : ctx.measureText(dist).width + 8);
    ctx.font = '11px Space, sans-serif';
    text(detail, x + 45, y + 44, fitting(detail, 11, space), sel || s.done ? tone : muted, 'left', 'Space');
    if (!s.done) text(dist, right - 11, y + 44, 11.5, sel ? tone : paper, 'right');
  });

  const line = projection.tasks + stops.length * projection.taskHeight + 9;
  rect(x, line, width, 0.75, '#81adb451');
  // A pack with all six classes of find needs three lines, even beside two active orders.
  const dense = pair && !!field && hint.length > 40;
  const last = guidance(action, x + 3, line + (dense ? 17 : 22), paper, dense ? 13 : 15);
  const bottom = hint ? guidance(hint, x + 3, last + (dense ? 17 : 20), muted, dense ? 13 : 15) : last;
  if (phase) {
    const care =
      phase === 'aid'
        ? 'Stay close until the bar fills. You can still look around. Moving out of reach resets the revive.'
        : 'Carry a downed squadmate to safe ground before giving aid. You walk more slowly under load.';
    const label = Math.max(257, bottom + 23);
    text('FIELD CARE', x + 3, label, 11, ice, 'left', 'Space');
    guidance(care, x + 3, label + 17, paper);
  }
  const cue = supportCue(run);
  if (cue.danger && cue.elapsed !== null) {
    cut(47, 308, projection.mapWidth - 2, 26, 3, '#892825fc');
    text('GET CLEAR', 56, 325, 12, paper, 'left', 'Space');
    text(cue.remaining.toFixed(1) + ' s', end - 10, 325, 11, paper, 'right');
    return;
  }
  const player = exposed(run);
  if (run.works?.some((work) => wayOut(work, player)) || fleetImpact(run.conquest, player)?.danger) {
    cut(47, 308, projection.mapWidth - 2, 26, 3, '#892825fc');
    text('GET CLEAR', 56, 325, 12, paper, 'left', 'Space');
    return;
  }
  // Raising the wrist hides both clock strips. Keep the active threat and
  // countdown on the map instead of sending the soldier back out blind.
  const state = run.expedition;
  if (state && !state.outcome && state.warning) {
    const { map } = breachCue(run, state.warning);
    cut(47, 308, projection.mapWidth - 2, 26, 3, '#892825fc');
    const form = state.warning.guardian;
    text(form?.toUpperCase() ?? 'BREACH', 56, 325, form ? 10 : 12, paper, 'left', 'Space');
    text(map, 138, 325, 11, paper, 'left', 'Space');
    text(clock(state.warning.clock), end - 10, 325, 11, paper, 'right');
  }
  if (pair) {
    const help = pinned
      ? touchMode
        ? 'Tap again to unpin'
        : 'Select again to unpin'
      : touchMode
        ? 'Tap a diamond to track'
        : 'Select a task to track';
    text(help, x + 3, dense ? 332 : 325, 10.5, muted, 'left', 'Space');
  }
}
