import { deckSection, DECK_SECTIONS } from '../keel/sections.ts';
import { recorder } from './recorder.ts';
import { besideFallen, replaySite } from '../records.ts';
// The HUD in play (`paint.js`): the arms and their panel, the frag's readout, the objective and its marker, the
// Bulwark's meter, the siege's wave, the lost team's markers and the hint line. Each moves to its edge of the screen
// (`edge`); a marker keeps to the screen's edges.
import {
  fieldClock,
  roadBearing,
  launchZ,
  powerExit,
  relayGuard,
  rifleZ,
  ringOrder,
  ringRadius,
  ringZ,
  routeMarker,
  sector,
  transit,
} from './guidance.ts';
import { rescueStep } from './rescueGuide.ts';
import { rescueHud } from './rescueHud.ts';
import { firstContact } from './contactHud.ts';
import { chartLabel } from '../../platform/skyCatalog.ts';
import type { Gun, Step } from '../run.ts';
import { gold, ice, ink, rect, red, text, white } from './draw.ts';
import { damageFilm, feedback } from './feedback.ts';
import { Arms } from './elsewhere.ts';
import { fieldBuffs } from '../arms/weaponBuffs.ts';
import { ctx, edge, g, near, outside, padMode, profile, readTag, run, touchMode } from './frame.ts';
import { angle, atan2, clamp, fragClock, fragSteps, lostTeam, pi, stampMask } from './shared.ts';
import { passage, passageHint, routeFloor, routeLength } from './passage.ts';
import { castKey, supportHud } from './supportHud.ts';
import { callClock } from './supportCue.ts';
import { Vault } from './vault.ts';
import { weaponState } from './weapon.ts';
import { traversalHud } from './traversal.ts';

/** A marker on the point `x, y, z`: a diamond where it is in view, an arrow at the edge where it is not. */
function marker(x: number, y: number, z: number, hostile = false) {
  const p = run.p;
  const bearing = angle(atan2(x - p.x, p.z - z) - p.yaw);
  const badge = routeMarker(edge, g.project(x, y, z), bearing, {
    touch: touchMode,
    radio: Boolean(run.note),
    armed: Boolean(run.gun && (run.host.length || run.aim > 0.5)),
    hostile,
  });
  const draw = (relay?: 'W' | 'E') => {
    const color = hostile ? red : gold;
    const dy = touchMode ? 0 : 17;
    ctx.save();
    ctx.translate(badge.x, badge.y);
    ctx.beginPath();
    if (badge.off) {
      const direction = bearing < 0 ? -1 : 1;
      ctx.moveTo(3 * direction, -7);
      ctx.lineTo(10 * direction, 0);
      ctx.lineTo(3 * direction, 7);
    } else {
      ctx.moveTo(0, -6);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-6, 0);
      ctx.closePath();
    }
    // Double stroke preserves the bearing against both the bright sky and the wreck.
    ctx.strokeStyle = '#08111e';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    rect(badge.dx - 17, dy - 8, 34, 16, '#07121ee8');
    rect(badge.dx - 17, dy + 7, 34, 1, color);
    const metres = Math.ceil(near(x, z));
    if (relay) {
      // Keep the same west/east identity as the wrist and Venn's directions
      // even when the pilot is facing south and their sides are reversed.
      text(relay, badge.dx - 10, dy + 3, 10, gold, 'center', 'Space');
      text(metres + 'm', badge.dx + 14, dy + 3, 9.5, white, 'right');
    } else text(metres + ' M', badge.dx, dy + 3, 9.5, white, 'center');
    ctx.restore();
  };
  return { ...badge, draw };
}
// The narrow amber rail shows the live fuse. There is no second aim cursor.
/** The frag's readout: its stock, or its fuse while it flies. */
export function fragReadout() {
  const f = run.frag,
    busy = run.action === 'frag' || (f && f.age < fragClock.fuse);
  const live = f && f.age < fragClock.fuse,
    empty = !profile.drill && !run.frags;
  if (!fragSteps.includes(run.step) && !(profile.drill && ['throw', 'heavy'].includes(run.step)) && !busy) return;
  const x = 14 + edge.l,
    y = 343 + edge.b,
    w = 150;
  const tint = busy ? gold : empty ? '#647283' : '#e1c393';
  const state = live ? 'FRAG  LIVE' : busy ? 'FRAG  DRAW' : empty ? 'FRAG  EMPTY' : 'FRAG';
  const count = profile.drill ? '∞' : '0' + run.frags;
  rect(x, y, w, 19, '#07121df0');
  rect(x, y, 2, 19, tint);
  rect(x + 2, y + 18, w - 2, 1, '#344252');
  const glyph = [
    '    xxxx  ',
    '   xx x x ',
    '   xxxx x ',
    '  xxxxxx x',
    ' xx xx xx ',
    ' xxxxxxxx ',
    ' xx xx xx ',
    ' xxxxxxxx ',
    ' xx xx xx ',
    '  xxxxxx  ',
    '   xxxx   ',
  ];
  for (let j = 0; j < glyph.length; j++)
    for (let i = 0; i < 10; i++) if (glyph[j]![i] === 'x') rect(x + 6 + i, y + 3 + j, 1, 1, tint);
  text(state, x + 23, y + 12.5, 9.2, tint);
  text(
    live ? (fragClock.fuse - f.age).toFixed(1) + ' s' : count,
    x + w - 8,
    y + 13,
    profile.drill && !live ? 15 : 10,
    white,
    'right',
    'Space',
  );
  if (live) rect(x + 2, y + 16, (w - 2) * (1 - f.age / fragClock.fuse), 2, f.age > 1.12 ? red : gold);
  else if (!busy && !touchMode) text(padMode ? '[RB]' : '[G]', x + 101, y + 12, 8, '#b4c6cc', 'center');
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
function passageNeedle(end: number) {
  const p = run.p,
    path = passage(run, 0, end);
  const [x, z] = path.find(([u, v]) => near(u, v) > 1.6) ?? path.at(-1)!;
  needle(207, 32, angle(atan2(x - p.x, p.z - z) - p.yaw));
  return Math.ceil(routeLength(run, path)) + ' M';
}

/** The HUD of the steps the player moves in. */
export function hud(target = -1) {
  const phase = rescueStep(run);
  if (phase) return rescueHud(phase);
  const { step: s, age: t, p, host, gun, ammo, thrown: a } = run;
  const contact = firstContact(run);
  const road = s === 'siege' ? roadBearing(t, p) : null;
  const live = host.filter((e) => e.hp > 0 && e.t >= 0),
    e = live.find((h) => h.kind === 'bulwark');
  if (s === 'orbit') {
    const zone = deckSection(p.z);
    ctx.save();
    ctx.translate(edge.l, edge.t);
    rect(14, 14, 280, 41, '#07131eec');
    text('IRON VOW  /  ' + chartLabel(profile.planet) + ' ORBIT', 25, 30, 10, ice);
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
  // Touch reload and swap controls occupy the secondary weapon tile.
  if (touchMode) state.secondary = null;
  const armed = run.ordnance === 'ready';
  const supply = run.support?.crate;
  const collecting = supply && near(supply.x, supply.z) < 2.8;
  damageFilm();
  Arms.draw(ctx, state, edge, fieldBuffs(run, touchMode));
  feedback();
  fragReadout();
  traversalHud();
  supportHud();
  const interact = padMode ? 'A' : 'E';
  const pending = run.sites.filter((site) => !site.linked).sort((a, b) => near(a.x, a.z) - near(b.x, b.z));
  const current = pending.find((site) => near(site.x, site.z) < site.radius);
  const complete = run.sites.length > 0 && !pending.length;
  const defended = s === 'pad' && relayGuard(host);
  let dest: [number, number, number] | null = null;
  const travel = contact ? undefined : transit(s, p.z, complete, !live.length, run.furthestZ);
  if (s === 'search' && !travel) dest = [0, 1.42, rifleZ];
  else if (s === 'heavy') dest = [a!.x, 1.45, a!.z];
  else if (s === 'exit') dest = [0, 1.7, -84];
  else if (s === 'vault') dest = [0, 2, -55];
  else if (s === 'extract' || s === 'strafe' || (s === 'pad' && complete && !defended)) dest = [0, 2.2, ringZ];
  else if (!travel && (s === 'breach' || s === 'survivors') && complete && !live.length) {
    const [x, z] = passage(run, 0, s === 'breach' ? powerExit : launchZ)[0]!;
    dest = [x, routeFloor(run, x, z) + 1.45, z];
  }
  if (!contact && !travel && !dest && !current && pending.length) {
    // Retain both choices unless both would land on the same edge arrow.
    const markers: ReturnType<typeof marker>[] = [];
    const focus = run.sites[target];
    for (const site of focus && !focus.linked ? [focus] : pending) {
      const turn = passage(run, site.x, site.z);
      const [x, z] = turn[0]!;
      const level = routeFloor(run, x, z) + (turn.length > 1 ? 1.16 : 1.88);
      const badge = marker(x, level, z);
      if (!markers.some((m) => m.right + 4 > badge.left && m.left - 4 < badge.right)) {
        badge.draw(s === 'pad' ? (site.x < 0 ? 'W' : 'E') : undefined);
        markers.push(badge);
      }
    }
  }
  const threshold =
    s === 'search' ? 2.65 : s === 'heavy' ? 2.8 : s === 'pad' || s === 'strafe' || s === 'extract' ? ringRadius(s) : 0;
  const reached = dest && near(dest[0], dest[2]) < threshold;
  const ready = reached && s !== 'strafe';
  // Let the player see movement behind the rifle before drawing a range label over it.
  if (
    dest &&
    !reached &&
    !(s === 'search' && (run.scoutAge ?? t) < 3.65) &&
    !(s === 'heavy' && t < 0.42) &&
    !(s === 'exit' && host.length && t < 4.23)
  )
    marker(...dest).draw();
  let label = (
    {
      search: 'Recover your weapon',
      throw: armed ? 'Throw the beacon' : 'Arm the Gatling',
      inbound: t < callClock.land ? 'Acquiring beacon' : 'Gatling inbound',
      heavy: 'Take the Gatling',
      breach: 'Reach quarantine',
      survivors: 'Reach the drop zone',
      vault: 'Enter the vault',
      exit: 'Get out of the frigate',
    } as Partial<Record<Step, string>>
  )[s];
  if (outside()) label = ringOrder(s, near(0, ringZ));
  if (contact) label = contact[1];
  else if (travel) label = travel.title;
  else if (pending.length) {
    const task = s === 'pad' ? 'Link ground relays' : s === 'breach' ? 'Reset breakers' : 'Copy recordings';
    label =
      s === 'pad' && pending.length === 1
        ? 'Link the ' + (pending[0]!.x < 0 ? 'west' : 'east') + ' relay'
        : task + '   ' + (run.sites.length - pending.length) + '/' + run.sites.length;
  } else if (complete && defended)
    label = live.length ? 'Clear the relay yard   ·   ' + live.length : 'Watch the flanks';
  else if (complete && live.length) label = 'Clear the area   ·   ' + live.length + ' left';
  if (profile.drill && s === 'throw' && activeFrag) label = 'Fragmentation grenade';
  if (label && !(s === 'exit' && host.length && t < 4.23)) {
    const top = contact
      ? contact[0]
      : ['throw', 'inbound', 'heavy'].includes(s)
        ? profile.drill
          ? 'DEEP REACH   /   THROW DRILL'
          : 'ORBITAL SUPPORT   /   ' + (s === 'heavy' ? '03' : s === 'throw' && !armed ? '01' : '02') + ' OF 03'
        : road !== null
          ? 'RAUM   /   DORSET   /   WAVE 0' + run.wave
          : outside()
            ? defended || (s === 'pad' && !complete) || s === 'siege'
              ? 'RAUM   /   DORSET RIFLES'
              : 'RAUM   /   EXTRACTION'
            : pending.length
              ? s === 'breach'
                ? 'ENTER THE RING   /   INTERACT'
                : 'HOLD EACH RING   /   5 SEC'
              : 'DEEP REACH   /   SEARCH TEAM 04';
    ctx.save();
    ctx.translate(edge.l, edge.t);
    const grad = ctx.createLinearGradient(12, 0, 250, 0);
    grad.addColorStop(0, '#07121ee8');
    grad.addColorStop(0.74, '#07121eb7');
    grad.addColorStop(1, '#07121e00');
    rect(12, 12, 238, 41, grad);
    rect(12, 12, 2, 41, gold);
    const heading = travel ? sector(p.z, false) + '   /   ' + passageNeedle(travel.z) : top;
    text(heading, 23, 27, 8.8, gold);
    text(label, 23, 45, 14, white, 'left', 'Space');
    if (current && s === 'survivors') {
      rect(12, 53, 208, 3, ink);
      rect(12, 53, 208 * current.progress, 3, ice);
    }
    ctx.restore();
  }
  if (s === 'boss' && e) {
    Vault.meter(e);
    const m = g.project(e.x, 2, e.z);
    if (m.x < 0 || m.x > edge.w || m.depth < 0) marker(e.x, 2, e.z, true).draw();
  }
  if (s === 'siege' || s === 'strafe') {
    ctx.save();
    ctx.translate(edge.r, edge.t);
    const { progress, seconds } = fieldClock(s, t);
    const charging = s === 'strafe';
    const tint = charging ? ice : gold;
    rect(554, 12, 198, 38, '#081320ec');
    // The Panthers stay beyond the fence. Give them a compass bearing,
    // never the target brackets or a waypoint to an unreachable position.
    if (road !== null) {
      needle(570, 24.5, road, 0.79);
      text('PANTHERS / FLETCHER IN', 585, 28, 9.5, tint);
    } else {
      text(charging ? 'FLETCHER  /  RING LIVE IN' : 'WAVE 0' + run.wave + '  /  FLETCHER IN', 566, 29, 9.5, tint);
    }
    text(seconds + ' S', 740, 29, 11, white, 'right', 'Space');
    rect(566, 37, 174, 4, '#35414b');
    rect(566, 37, 174 * progress, 4, tint);
    // These cuts mark the actual reinforcement times, not evenly divided waves.
    if (!charging) for (const at of [10, 21]) rect(566 + (174 * at) / 23 - 1, 36, 2, 6, ink);
    ctx.restore();
  }
  const obstacle = (s === 'breach' || s === 'survivors') && passageHint(run, touchMode, padMode);
  const tag = readTag();
  const nearby = (s === 'breach' || s === 'survivors' || s === 'vault') && besideFallen(run);
  const stranded = s === 'survivors' && pending.find((site) => site.progress > 0 && near(site.x, site.z) < 9);
  if (['survivors', 'breach', 'vault'].includes(s)) {
    for (const m of lostTeam) {
      if (profile.tags & (1 << (m.id - 1)) || near(m.x, m.z) > 9.5) continue;
      const q = g.project(m.x, routeFloor(run, m.x, m.z) + 0.56, m.z);
      if (q.depth < 0.68 || q.x < 15 + edge.l || q.x > 753 + edge.r || q.y < 53 + edge.t || q.y > 361 + edge.b)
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
    const call = castKey(),
      swap = touchMode ? 'HAND' : padMode ? 'D-pad →' : 'H';
    hint(
      (touchMode ? 'FRAG' : padMode ? 'RB' : 'G') +
        '   Frag      ' +
        call +
        (armed ? '   Throw beacon      ' : '   Orbitals      ') +
        swap +
        '   ' +
        (profile.steel ? 'Human hand' : 'Bionic hand'),
    );
  } else if (s === 'breach' && run.bridge && run.bridge < 1) {
    hint('Pump hall    /    Bridge extending');
  } else if (replaySite(run)) {
    hint((touchMode ? 'USE' : interact) + '    /    Replay recorder');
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
  else if (s === 'search' && p.z <= 421 && p.z > 405 && !run.note)
    hint((touchMode ? 'Wrist' : padMode ? 'View' : 'M') + '    /    Check the route on your wrist');
  else if (s === 'throw')
    hint(castKey() + (armed ? '    /    Throw Gatling beacon' : '    Open Orbitals    ·    Select Gatling'));
  else if (s === 'heavy' && !ready && t >= 0.4) hint('Move to the Gatling drop');
  else if (ready)
    hint(
      (touchMode ? 'USE' : interact) +
        '    /    ' +
        (
          {
            search: 'Take ' + Arms.guns[profile.starter as Gun].name,
            heavy: 'Equip Gatling',
            pad: 'Activate transmat',
            extract: 'Return to vessel',
          } as Partial<Record<Step, string>>
        )[s],
    );
  else if (s === 'breach' && t < 4.9 && !run.frag && live.length && !touchMode)
    hint(
      (padMode ? 'RT   Fire    LT   Aim    X   Reload' : 'Hold click   Fire    RMB   Aim    R   Reload') +
        (state.secondary ? (padMode ? '    Y   Swap' : '    X   Swap') : ''),
    );
  else if (s === 'breach' && p.z < 275 && p.z > 258 && !live.length && !run.frag && !p.motion?.ledge && !run.note)
    hint(
      touchMode
        ? 'Drag farther to sprint   ·   Tap SLIDE while running'
        : padMode
          ? 'LB   Jump / climb     L3   Sprint     R3   Crouch / slide'
          : 'Space   Jump / climb     Shift   Sprint     C   Crouch / slide',
    );
  else if (s === 'strafe' && reached) hint('Wait for the ring to light');
  else if (gun && !touchMode && ammo[gun] === 0 && run.action !== 'reload')
    hint(padMode ? 'X    /    Reload' : 'R    /    Reload');
  else if (defended && t >= 7 && t < 12 && !run.note && run.aim < 0.5)
    hint('Amber brackets    /    Sidestep the burst');
  // Active rifles have a directional lock cue. Keep an off-screen range only
  // for the last patrol cleanup when the contact is the player's objective.
  if (s !== 'search' && !['boss', 'strafe', 'siege'].includes(s) && (s !== 'pad' || complete) && live.length) {
    const close = live.filter((e) => e.t > 0).sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0];
    if (close) {
      const a = g.project(close.x, (close.lift ?? 0) + 0.7, close.z);
      if (
        (a.depth < 0 || a.x < 0 || a.x > edge.w || a.y > 392 + edge.b) &&
        (s === 'pad' || near(close.x, close.z) > 7.2)
      )
        marker(close.x, (close.lift ?? 0) + 0.45, close.z, true).draw();
    }
  }
}
/** A line of help at the foot of the screen. */
export function hint(s: string) {
  ctx.save();
  ctx.font = '10.5px DM';
  // Keep room for the health delta and the weapon panel, including on a 16:9 display.
  const left = 231 + edge.l,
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
