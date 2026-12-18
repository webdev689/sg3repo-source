// The HUD in play (`paint.js`): the arms and their panel, the frag's readout, the objective and its marker, the
// Bulwark's meter, the siege's wave, the lost team's markers and the hint line. Each moves to its edge of the screen
// (`edge`); a marker keeps to the screen's edges.
import type { Gun, Step } from '../run.ts';
import { gold, ice, ink, rect, red, text, white } from './draw.ts';
import { Arms } from './elsewhere.ts';
import { ctx, edge, g, near, outside, padMode, profile, readTag, run, touchMode } from './frame.ts';
import { abs, angle, atan2, clamp, fragClock, fragSteps, lostTeam, pi, stampMask } from './shared.ts';
import { Vault } from './vault.ts';
import { weaponState } from './weapon.ts';

/** A marker on the point `x, y, z`: a diamond where it is in view, an arrow at the edge where it is not. */
export function mark(x: number, y: number, z: number) {
  const a = g.project(x, y, z),
    p = run.p,
    d = Math.ceil(near(x, z)),
    dir = angle(atan2(x - p.x, p.z - z) - p.yaw);
  const off = a.depth <= 0 || a.x < 30 + edge.l || a.x > 738 + edge.r;
  const X = off ? (dir < 0 ? 32 + edge.l : 736 + edge.r) : a.x,
    Y = off ? 216 + edge.y : clamp(a.y, 78 + edge.t, 265 + edge.b);
  ctx.save();
  ctx.translate(X, Y);
  if (off) {
    text(dir < 0 ? '‹' : '›', 0, 5, 24, gold, 'center');
  } else {
    ctx.rotate(pi / 4);
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = gold;
    ctx.strokeRect(-4.3, -4.3, 9, 9);
    ctx.rotate(-pi / 4);
  }
  rect(-16, 10, 32, 15, '#09111bcc');
  text(d + ' M', 0, 21, 9, white, 'center');
  ctx.restore();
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
/** The HUD of the steps the player moves in. */
export function hud() {
  const { step: s, age: t, p, host, gun, ammo, thrown: a } = run;
  const live = host.filter((e) => e.hp > 0),
    e = live.find((h) => h.kind === 'bulwark');
  if (s === 'orbit') {
    if (t < 10 || run.paused) {
      ctx.save();
      ctx.translate(edge.l, edge.t);
      rect(14, 14, 250, 41, '#07131eec');
      text('IRON VOW   /   ' + profile.planet.toUpperCase() + ' ORBIT', 25, 30, 10, ice);
      text('Command bay   ·   ' + profile.alias, 25, 46, 12, white, 'left', 'Space');
      ctx.restore();
    }
    if (t < 10 && !touchMode) hint('WASD   Move      Mouse   Look      P   Menu');
    return;
  }
  const activeFrag = run.action === 'frag' || (run.frag && run.frag.age < fragClock.fuse);
  const state = weaponState();
  if (profile.drill && s === 'throw') state.ordnance = 'drill';
  Arms.draw(ctx, state, edge);
  fragReadout();
  const interact = padMode ? 'A' : 'E',
    dest: [number, number, number] | null =
      s === 'search'
        ? [0, 1.42, -6]
        : s === 'heavy'
          ? [a!.x, 1.45, a!.z]
          : s === 'exit'
            ? [0, 1.7, -84]
            : s === 'vault'
              ? [0, 2, -55]
              : s === 'pad' || s === 'extract'
                ? [0, 2.2, -101]
                : s === 'breach' && !live.length
                  ? [0, 1.45, -26]
                  : s === 'survivors' && !live.length
                    ? [0, 1.45, -48]
                    : null;
  const ready =
    dest &&
    near(dest[0], dest[2]) <
      (({ search: 2.65, heavy: 2.8, pad: 3.45, extract: 2.38 } as Partial<Record<Step, number>>)[s] || 0);
  if (dest && !ready && !(s === 'heavy' && t < 0.42) && !(s === 'exit' && host.length && t < 4.23)) mark(...dest);
  let label = (
    {
      search: 'Recover your weapon',
      throw: 'Call in the Gatling',
      inbound: 'Transmat inbound',
      heavy: 'Take the Gatling',
      breach: live.length ? 'Clear the passage' : 'Find the search team',
      survivors: live.length ? 'Fight through the Lattice' : 'Reach the vault',
      vault: 'Enter the vault',
      exit: 'Get out of the frigate',
      pad: 'Power the transmat',
      siege: 'Defend the transmat',
      strafe: 'Fletcher on approach',
      extract: 'Step into the transmat',
    } as Partial<Record<Step, string>>
  )[s];
  if (profile.drill && s === 'throw') label = activeFrag ? 'Fragmentation grenade' : 'Test your throw';
  if (label && !(s === 'exit' && host.length && t < 4.23)) {
    const top =
      profile.drill && ['throw', 'inbound', 'heavy'].includes(s)
        ? 'DEEP REACH   /   THROW DRILL'
        : outside()
          ? 'RAUM   /   EXTRACTION'
          : 'DEEP REACH   /   SEARCH TEAM 04';
    ctx.save();
    ctx.translate(edge.l, edge.t);
    const grad = ctx.createLinearGradient(12, 0, 250, 0);
    grad.addColorStop(0, '#07121ee8');
    grad.addColorStop(0.74, '#07121eb7');
    grad.addColorStop(1, '#07121e00');
    rect(12, 12, 238, 41, grad);
    rect(12, 12, 2, 41, gold);
    text(top, 23, 27, 8.8, gold);
    text(label, 23, 45, 14, white, 'left', 'Space');
    ctx.restore();
  }
  if (s === 'boss' && e) {
    Vault.meter(e);
    const m = g.project(e.x, 2, e.z);
    if (m.x < 0 || m.x > edge.w || m.depth < 0) mark(e.x, 2, e.z);
    if (run.hitKind === 'guard' && run.hit > 0) text('ARMORED', 384 + edge.x, 244 + edge.y, 9, gold, 'center');
  }
  if (s === 'siege' || s === 'strafe') {
    ctx.save();
    ctx.translate(edge.r, edge.t);
    rect(554, 12, 198, 38, '#081320db');
    text(
      'WAVE  0' + run.wave + '    /    ' + (s === 'strafe' ? 'FLETCHER' : Math.ceil(23 - t) + ' S'),
      566,
      29,
      10,
      ice,
    );
    rect(566, 37, 174, 4, '#363f42');
    rect(566, 37, 174 * (s === 'strafe' ? 1 : t / 23), 4, ice);
    ctx.restore();
  }
  const tag = readTag();
  if (['survivors', 'breach', 'vault'].includes(s)) {
    for (const m of lostTeam) {
      if (profile.tags & (1 << (m.id - 1)) || near(m.x, m.z) > 9.5) continue;
      const q = g.project(m.x, 0.56, m.z);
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
  if (activeFrag || (profile.drill && (run.frag?.age ?? NaN) < 2.42)) {
    // Leave the centre clear for the release, throw and first impact.
  } else if (profile.drill && (s === 'throw' || s === 'heavy') && !ready) {
    const call = touchMode ? 'CAST' : padMode ? 'LB + Y' : 'Q',
      swap = touchMode ? 'HAND' : padMode ? 'D-pad →' : 'H';
    hint(
      (touchMode ? 'FRAG' : padMode ? 'RB' : 'G') +
        '   Frag      ' +
        call +
        '   Beacon      ' +
        swap +
        '   ' +
        (profile.steel ? 'Human hand' : 'Bionic hand'),
    );
  } else if (tag && !run.note?.tag)
    hint(
      (touchMode ? 'USE' : interact) +
        '    /    ' +
        (profile.tags & (1 << (tag.id - 1)) ? 'Replay' : 'Recover') +
        '  ·  ' +
        tag.name +
        '     ' +
        stampMask(profile.tags) +
        '/3',
    );
  else if (touchMode && s === 'search' && !ready) hint('Left drag   Move      Right drag   Look');
  else if (touchMode && s === 'throw') hint('CAST    /    Throw transmat beacon');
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
  else if (s === 'search')
    hint(padMode ? 'LS   Move     RS   Look' : 'WASD   Move      Click   Capture mouse      P   Menu');
  else if (s === 'throw') hint(padMode ? 'Hold LB  +  Y    /    Throw beacon' : 'Q    /    Throw transmat beacon');
  else if (s === 'breach' && t < 4.9 && !run.frag && live.length && !touchMode)
    hint(
      padMode
        ? 'RT   Fire    LT   Aim    X   Reload    Y   Swap'
        : 'Hold click   Fire    RMB   Aim    R   Reload    X   Swap',
    );
  else if (s === 'strafe' && t < 4.4 && abs(p.yaw) > 1) mark(0, 4, -122);
  else if (gun && !touchMode && ammo[gun] === 0 && run.action !== 'reload')
    hint(padMode ? 'X    /    Reload' : 'R    /    Reload');
  if (!['boss', 'strafe'].includes(s) && live.length) {
    const close = live.filter((e) => e.t > 0).sort((a, b) => near(a.x, a.z) - near(b.x, b.z))[0];
    if (close) {
      const a = g.project(close.x, 0.7, close.z);
      if ((a.depth < 0 || a.x < 0 || a.x > edge.w || a.y > 392 + edge.b) && near(close.x, close.z) > 7.2)
        mark(close.x, 0.45, close.z);
    }
  }
}
/** A line of help at the foot of the screen. */
export function hint(s: string) {
  ctx.font = '10.5px DM';
  const w = ctx.measureText(s).width + 25;
  ctx.save();
  ctx.translate(edge.x, edge.b);
  rect(384 - w / 2, 367, w, 23, '#080f18eb');
  rect(384 - w / 2, 367, 2, 23, gold);
  text(s, 384, 382, 10.5, white, 'center');
  ctx.restore();
}
