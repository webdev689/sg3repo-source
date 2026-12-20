import { recorder } from './recorder.ts';
// North-up plot of the same room, damage state and collision strips used for movement.
// All distances alongside numbered destinations use their walkable route through the hull.
import { rescueGuide, rescueStep, rescueStop } from './rescueGuide.ts';
import { firstContact } from './contactHud.ts';
import { projection, type Wrist } from '../wrist.ts';
import { rect, text, white, ice, gold, red } from './draw.ts';
import { ctx, near, outside, padMode, prefs, profile, run, touchMode } from './frame.ts';
import { wristActor } from './wristArt.ts';
import { passage, routeLength } from './passage.ts';
import { bays, launchZ, powerExit, relayGuard, rifleZ, ringRadius, ringZ, transmatGuide, transit } from './guidance.ts';
import { pin, shipPlan, view } from './shipPlan.ts';
import { lostTeam, stores } from './shared.ts';

type Point = [number, number];
type Stop = {
  x: number;
  z: number;
  title: string;
  hint: string;
  done: boolean;
  path: Point[];
  distance: number;
  hostile?: boolean;
};
const blue = '#77a8ff',
  mint = '#7be3ae',
  dim = '#aac4d1';
function stop(x: number, z: number, title: string, hint: string, done = false): Stop {
  const path = done ? [] : profile.drill ? [[x, z] as Point] : passage(run, x, z);
  const distance = routeLength(run, path);
  return { x, z, title, hint, path, done, distance };
}
function orders(): [string, Stop[], string, string] {
  const phase = rescueStep(run);
  if (phase) {
    const { order, action, hint } = rescueGuide(phase, touchMode, padMode);
    const target = rescueStop(phase, run.p);
    const stops: Stop[] = target ? [{ ...target, path: [[target.x, target.z]], done: false }] : [];
    return [order, stops, action, hint];
  }
  const { step, sites, host, thrown } = run;
  const live = host.filter((h) => h.hp > 0 && h.t >= 0),
    enemy = live.sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0];
  const bulk = live.find((h) => h.kind === 'bulwark');
  const interact = touchMode ? 'Use' : padMode ? 'A' : 'E';
  const frag = touchMode ? 'Frag' : padMode ? 'RB' : 'G';
  const hop = touchMode ? 'Jump' : padMode ? 'LB' : 'Space';
  const sealed = run.walls.some((w) => w.kind === 'frag' && w.broken < 0);
  const contact = firstContact(run);
  if (contact)
    return [contact[1], [], contact[0], run.contactClosed ? 'Keep clear of the pressure door.' : 'Clear the passage.'];
  const travel = transit(
    step,
    run.p.z,
    sites.every((site) => site.linked),
    !enemy,
    run.furthestZ,
  );
  if (travel) {
    const tag = lostTeam.find((member) => near(member.x, member.z) < 12);
    const kept = tag && profile.tags & (1 << (tag.id - 1));
    const action = !tag
      ? 'Follow the amber route.'
      : kept
        ? near(tag.x, tag.z) < 5
          ? 'Move clear to play the log.'
          : interact + '   Play recovered log'
        : interact + '   Recover the tag up close';
    const hint = tag ? (kept ? 'Transcript in Pause / Squad.' : 'Recovery is optional.') : 'Arrows point uphill.';
    return [travel.title, [stop(0, travel.z, travel.destination, travel.name + ' passage')], action, hint];
  }
  if (step === 'breach' || step === 'survivors' || step === 'pad') {
    const power = step === 'breach',
      log = step === 'survivors';
    if (sites.some((s) => !s.linked)) {
      const stops = sites.map((s) => {
        const west = s.x < 0,
          zone = west ? 'West ' : 'East ';
        const detail = power
          ? west
            ? sealed
              ? 'Blast the striped seal'
              : 'Seal destroyed'
            : 'Mantle the rail'
          : log
            ? recorder(s, near(s.x, s.z))
            : 'Link the ground relay';
        return stop(
          s.x,
          s.z,
          zone + (power ? 'breaker' : log ? 'archive' : 'relay'),
          s.linked ? 'Complete' : detail,
          s.linked,
        );
      });
      return [
        power ? 'Restore power' : log ? 'Recover recordings' : 'Link both relays',
        stops,
        power && sealed
          ? frag + '   Throw from the yellow line'
          : log
            ? 'West   Climb     East   Follow'
            : power
              ? hop + '   Mantle the rail'
              : 'Move between bursts.',
        power && sealed
          ? 'Refill by the west locker.'
          : log
            ? 'Stay in range for 5 seconds.'
            : interact + '   Activate inside the ring',
      ];
    }
    if (step === 'pad' && relayGuard(host)) {
      if (!enemy) return ['Watch the flanks', [], 'Dorset patrol inbound.', 'Stay near cover.'];
      return [
        'Clear the relay yard',
        [{ ...stop(enemy.x, enemy.z, 'Dorset rifleman', live.length + ' detected'), hostile: true }],
        'Clear the remaining riflemen.',
        'Then start the transmat.',
      ];
    }
    if (enemy)
      return [
        'Clear the area',
        [stop(enemy.x, enemy.z, 'Nearest contact', live.length + ' detected')],
        'Neutralize the remaining',
        'Lattice to open the route.',
      ];
    if (power || log)
      return [
        log ? 'Reach the drop zone' : 'Reach quarantine',
        [stop(0, log ? launchZ : powerExit, log ? 'Drop zone' : 'Central lock', 'Both stations online')],
        'Return to the main passage.',
        log ? 'Follow it into the ossuary.' : 'Follow it to the next deck.',
      ];
  }
  const one = (
    title: string,
    x: number,
    z: number,
    label: string,
    hint: string,
    a: string,
    b: string,
  ): [string, Stop[], string, string] => [title, [stop(x, z, label, hint)], a, b];
  if (step === 'search')
    return one(
      'Recover your weapon',
      0,
      rifleZ,
      'Supply rack',
      'Primary weapon',
      interact + '   Pick up the rifle',
      'The rack is in the intake.',
    );
  if (step === 'throw')
    return one(
      'Deploy the beacon',
      0,
      profile.drill ? -14 : -50,
      'Drop zone',
      'Orbital support',
      run.support?.selected ? 'Aim down the open lane.' : 'Select Gatling below.',
      run.support?.selected
        ? (touchMode ? 'Cast' : padMode ? 'D-pad up' : 'Q') + '   Throw the beacon'
        : 'Arm the Gatling beacon.',
    );
  if (thrown && (step === 'inbound' || step === 'heavy'))
    return one(
      step === 'heavy' ? 'Collect the Gatling' : 'Track the drop',
      thrown.x,
      thrown.z,
      'Gatling',
      step === 'heavy' ? 'Ready for pickup' : 'Inbound',
      'Keep clear of the landing.',
      interact + '   Collect the support gun',
    );
  if (step === 'vault')
    return one(
      'Enter the vault',
      0,
      -55,
      'Vault threshold',
      'Lower pressure gate',
      'Reload both weapons.',
      'Check the walls for first aid.',
    );
  if (bulk)
    return one(
      'Stop the Bulwark',
      bulk.x,
      bulk.z,
      'Bulwark',
      bulk.mask === 3 ? 'Core exposed' : 'Break the shoulders',
      'Leave the marked lanes',
      'before the strike lands.',
    );
  if (step === 'exit')
    return one(
      'Leave the frigate',
      0,
      -84,
      'Pressure gate',
      'Outskirts of Raum',
      'Cross the central chamber.',
      'Follow the exit lights.',
    );
  const guide = transmatGuide(run, touchMode, padMode);
  return one(
    guide.order,
    0,
    ringZ,
    'Transmat',
    step === 'siege' ? 'Wave 0' + run.wave : 'Ground platform',
    guide.action,
    guide.hint,
  );
}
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
// The passage overview would put Hale and the pilot under the same icon.
// Show the whole compartment, with a second scale centred on the pilot.
function compartment(zoom: boolean) {
  const scale = zoom ? 34 : 22;
  const cx = zoom ? run.p.x : 0,
    cz = zoom ? run.p.z : 430;
  const gutter = zoom ? 84 : 0;
  const across = (x: number) => 264 + gutter / 2 + (x - cx) * scale;
  const down = (z: number) => 188 + (z - cz) * scale;
  return { scale, cx, cz, across, down, gutter };
}

function plot(w: Wrist, stops: Stop[], active: number, route: string) {
  const { p } = run,
    yard = outside();
  const phase = rescueStep(run);
  const project = phase ? compartment(w.zoom) : view(p.x, p.z, w.zoom, yard, !!profile.drill);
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
  ctx.save();
  ctx.translate(-14, -12);
  ctx.beginPath();
  ctx.rect(60 + gutter, 74, 406 - gutter, 222);
  ctx.clip();
  rect(59, 73, 408, 224, '#0219267b');
  const px = across(p.x),
    py = down(p.z);
  const wash = ctx.createRadialGradient(px, py, 5, px, py, 182);
  wash.addColorStop(0, '#26ebe52d');
  wash.addColorStop(1, '#26ebe500');
  rect(60, 74, 406, 222, wash);
  for (let r = 1; r <= 4; r++) {
    const d = r * 5 * scale;
    disc(px, py, d, '#51edee38', true);
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6;
      rect(px + d * Math.cos(angle) - 0.7, py + d * Math.sin(angle) - 0.7, 1.4, 1.4, '#82ffef83');
    }
  }
  if (!prefs.steady) {
    const sweep = (w.clock * 0.43) % 1;
    disc(px, py, 156 * sweep, 'rgba(89,255,234,' + (1 - sweep) * 0.6 + ')', true);
  }
  if (yard) {
    block(0, -115, 88, 52, '#105e6b4d', '#61e1d6');
    for (const d of run.craters) disc(across(d.x), down(d.z), d.radius * scale, '#0f2029');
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
      if (wall.broken >= 0) continue;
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
  for (let i = Math.floor((cx - 203 / scale) / 5) * 5; i <= cx + 203 / scale; i += 5)
    rect(across(i), 74, 0.6, 222, '#79fff535');
  for (let i = Math.floor((cz - 114 / scale) / 5) * 5; i <= cz + 114 / scale; i += 5)
    rect(60, down(i), 406, 0.6, '#79fff535');
  for (const c of profile.drill ? [] : run.cover)
    if (c.hp > 0) block(c.x, c.z, c.side ? 0.68 : 0.96, c.side ? 0.96 : 0.68, '#92aab9');
  const next = stops[active];
  if (next) {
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
  const cache = run.support?.crate;
  if (yard && cache) {
    const u = across(cache.x),
      v = down(cache.z);
    rect(u - 6, v - 6, 12, 12, mint);
    text('+', u, v + 4, 13, '#091420', 'center', 'Space');
  }
  const flight = run.support?.flight ?? run.support?.target;
  if (yard && flight) {
    disc(
      across(flight.x),
      down(flight.z),
      scale * ((run.support?.flight?.slot ?? run.support?.selected) === 3 ? 8 : 2.8),
      (run.support?.flight?.slot ?? run.support?.selected) === 3 ? red : mint,
      true,
    );
  }
  for (const s of stores)
    if (!profile.drill && s.out === yard && s.type === 'aid' && run.used[s.id] === undefined) {
      const x = across(s.x),
        y = down(s.z);
      rect(x - 4, y - 1.25, 8, 2.5, mint);
      rect(x - 1.25, y - 4, 2.5, 8, mint);
    }
  if (!yard && !profile.drill)
    for (const m of lostTeam)
      if (!(profile.tags & (1 << (m.id - 1))) && near(m.x, m.z) < 12)
        disc(across(m.x), down(m.z), 3.3, '#d4c2ff', true);
  if (run.step === 'breach' && !firstContact(run)) {
    if (!profile.boostPack) {
      disc(across(-6), down(bays[0].station), 6, blue);
      text('B', across(-6), down(bays[0].station) + 3, 9, '#091420', 'center', 'Space');
    }
    if (run.walls.some((a) => a.kind === 'frag' && a.broken < 0)) disc(across(-17), down(bays[0].station), 3, gold);
  }
  for (const h of run.host)
    if (h.t >= 0 && h.hp > 0 && h.contact !== 'scout') {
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
      disc(x, y, 3.3, '#361623');
      disc(x, y, 2.5, '#ff7a6f');
    }
  stops.forEach((s, i) => {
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
    const col = s.done ? mint : route;
    if (i === active) disc(x, y, 11.5, col, true);
    // Leave the rifleman's heading and contact visible inside the route ring.
    if (s.hostile) return;
    disc(x, y, 8, i === active ? col : '#0e1925');
    disc(x, y, 8, col, true);
    text(s.done ? '✓' : String(i + 1), x, y + 3.4, 10, i === active ? '#091420' : col, 'center', 'Space');
  });
  ctx.save();
  ctx.translate(across(p.x), down(p.z));
  ctx.rotate(p.yaw);
  ctx.fillStyle = '#8ededa36';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 36, -2.2, -0.94);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -8);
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
  ctx.restore();
  ctx.save();
  ctx.translate(-14, -12);
  if (w.zoom) {
    // The position readout carries the native third-person pose. The arrow stays
    // at the measured position and faces the same heading on either scale.
    const cell = wristActor(w.progress, w.clock, w.tap, !w.raised);
    ctx.save();
    rect(60, 74, 82, 222, '#051e2eb8');
    rect(141, 74, 0.7, 222, '#7ef9f18e');
    ctx.globalAlpha *= 0.94;
    ctx.drawImage(cell, 9, 8, 72, 69, 53, 111, 86, 82);
    ctx.restore();
    text('YOU', 101, 208, 9, '#99fff9', 'center', 'Space');
    text(
      (Math.round(((((p.yaw * 180) / Math.PI) % 360) + 360) % 360) % 360) + '°',
      101,
      228,
      13,
      white,
      'center',
      'Space',
    );
  }
  const metres = phase ? 1 : 5;
  const bar = w.zoom ? 68 : 65;
  if (!w.zoom) rect(61, 271, metres * scale + 36, 19, '#062332eb');
  rect(bar, 283, metres * scale, 1, dim);
  rect(bar, 280, 1, 4, dim);
  rect(bar - 1 + metres * scale, 280, 1, 4, dim);
  text(metres + ' M', w.zoom ? 101 : bar + 5 + metres * scale, w.zoom ? 274 : 285, 8, dim, w.zoom ? 'center' : 'left');
  disc(450, 90, 8, '#04232e');
  text('N', 450, 94, 10, ice, 'center', 'Space');
  ctx.restore();
  const key = phase
    ? phase === 'aid'
      ? []
      : [[red, 'CONDUIT']]
    : run.step === 'search'
      ? [[ice, 'UPHILL']]
      : yard
        ? [
            [mint, 'AID'],
            [blue, 'TRANSMAT'],
            [red, 'DORSET'],
          ]
        : [
            [ice, 'CLIMB'],
            [red, 'SEAL'],
            ['#c8addf', 'TAG'],
            [mint, 'AID'],
            [red, 'HOSTILE'],
          ];
  let left = 51;
  for (const [color, label] of [[white, 'YOU'], [route, 'ROUTE'], ...key]) {
    rect(left, 295, 5, 5, color!);
    text(label!, left + 9, 301, 8.9, dim);
    left += 26 + 5.4 * label!.length;
  }
}
export function chart(w: Wrist) {
  const [title, stops, action, hint] = orders();
  const active =
    w.target >= 0 && stops[w.target] && !stops[w.target]?.done
      ? w.target
      : stops.reduce((best, s, i) => (s.done || (best >= 0 && stops[best]!.distance <= s.distance) ? best : i), -1);
  const phase = rescueStep(run);
  const route = phase === 'carry' || phase === 'aid' ? ice : gold;
  plot(w, stops, active, route);

  const focused = w.focus === 'map';
  const x = projection.slots;
  const tag = w.zoom ? 'AREA MAP' : 'ZOOM TO POSITION';
  const key = touchMode || !focused ? '' : padMode ? '[A]  ' : '[E]  ';
  const color = focused ? '#80fff5' : '#85cacc';
  text(key + tag, 451, 44, 10, color, 'right', 'Space');
  text(title, x + 5, 70, 15.6, white, 'left', 'Space');
  stops.forEach((s, i) => {
    const y = projection.tasks + i * projection.taskHeight,
      sel = active === i,
      tone = s.done ? mint : sel ? route : dim;
    rect(x + 2, y, 239, 38, sel ? '#f9ba4d19' : '#31c8c90c');
    rect(x + 2, y, 2, 38, tone);
    text('0' + (i + 1), x + 11, y + 22, 11.3, tone);
    text(s.title, x + 37, y + 15, 12.5, white, 'left', 'Space');
    text(
      s.done ? 'OK' : (phase ? s.distance.toFixed(1) : Math.ceil(s.distance)) + ' M',
      706,
      y + 15,
      10.5,
      tone,
      'right',
    );
    text(s.hint, x + 37, y + 30, 10.2, tone);
  });
  if (stops.length <= 1) {
    text(action, x + 7, 138, 10.5, white);
    text(hint, x + 7, 152, 10.2, dim);
  }
  if (phase) {
    rect(x + 3, 174, 234, 1, '#80fff644');
    text('FIELD CARE', x + 7, 198, 11, ice, 'left', 'Space');
    const lines =
      phase === 'aid'
        ? [
            'Stay close until the bar fills.',
            'You can still look around.',
            '',
            'If you move out of reach,',
            'the revive starts over.',
          ]
        : [
            'Carry a downed squadmate away',
            'from danger before giving aid.',
            '',
            'You walk more slowly under load.',
            'Set them down on safe ground.',
          ];
    lines.forEach((line, i) => text(line, x + 7, 223 + 18 * i, 11, white));
  }
  const msg = stops.length === 2 ? action : active >= 0 ? stops[active]!.title : title;
  text(msg, 51, 326, 10.6, '#f6d494');
  text(stops.length === 2 ? hint : w.zoom ? 'LOCAL VIEW' : 'AREA VIEW', 451, 326, 9.7, '#b9eeee', 'right');
}
