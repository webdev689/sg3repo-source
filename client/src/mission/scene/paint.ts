// A frame of the mission (`paint.js` `paint`): the world through `g`, then the 2D layer over it in ChatGPT's order:
// the vignette, the meeting's close-up, the films' bars, fades and title cards, the eyelids, the vault's card, the
// HUD, the touch controls, the caption, the comlink, the threat ticks and the last fades. The title and the crossing
// draw only the 2D layer (`title`). On a screen of another shape the films' bars and the fades cover it whole, the
// title's poster and film show whole in its middle, and each piece of the HUD moves to its edge (`edge`).
import { camera } from './camera.ts';
import { eyelids, hoverDeck, rangeTicks, receiver } from './director.ts';
import { fade, gold, ice, rect, text, vignette, white } from './draw.ts';
import { Crew, Keel } from './elsewhere.ts';
import { ctx, edge, poster, prefs, profile, run, saved, setFrame, touchMode, video, type Frame } from './frame.ts';
import { hud } from './hud.ts';
import { abs, clamp, ease, lostTeam, manual, mix, sin } from './shared.ts';
import { touchHud } from './touch.ts';
import { Vault } from './vault.ts';
import { paintWorld } from './world.ts';

/** What the page shows beside the layers drawn: which canvases are hidden, the pointer, and whether the menu's
 *  portrait is redrawn (`drawPortrait`). */
export interface Shown {
  bridgeHidden: boolean;
  screenHidden: boolean;
  cursor: 'pointer' | 'crosshair' | 'default';
  portrait: boolean;
}

/** The title's poster and film, the saved file's strip, and the crossing's fly-by of the Keel. */
export function title() {
  // The poster and the film show whole in the screen's middle, fitted as the opening film is: the screen always holds
  // the reference's 768×432, and the stage's colour beneath shows in the bars.
  ctx.drawImage(poster, edge.x, edge.y, 768, 432);
  if (video.readyState >= 2 && video.currentTime > 0.008) ctx.drawImage(video.image, edge.x, edge.y, 768, 432);
  if (saved && run.step === 'title') {
    rect(0, 401 + edge.b, edge.w, edge.h - 401 - edge.b, '#050910cd');
    text(
      saved.alias.toUpperCase() +
        '    /    ' +
        (saved.cleared ? saved.planet.toUpperCase() + ' ORBIT' : 'RESUME EXPEDITION'),
      384 + edge.x,
      420 + edge.b,
      9,
      ice,
      'center',
    );
  }
  if (run.step === 'crossing') {
    const f = run.age / 2.42;
    if (prefs.steady) {
      fade(run.age / 0.38);
      return;
    }
    const a = clamp(f / 0.97),
      scale = 0.45 + 2.91 * a ** 2.54;
    ctx.save();
    ctx.translate(mix(950, 216, a) + edge.x, mix(198, 158, a) + edge.y);
    ctx.rotate(0.085 - a * 0.17);
    ctx.scale(scale, scale);
    ctx.drawImage(Keel.mask, -384, -147);
    for (let j = 0; j < 48; j++) {
      if (j % 9 === 4) continue;
      rect(-316 + j * 6, 14, 3, 1.75, j % 4 ? '#43596a' : '#65839a');
    }
    for (let j = 0; j < 3; j++) rect(258 + j * 4, -23, 2, 1.6, '#bd7147');
    ctx.restore();
    fade(ease((f - 0.68) / 0.32));
  }
}
/** The caption box, with Venn's face on the radio. */
export function annunciate() {
  if (!run.note) return;
  const { who, text: line, born, end, tag } = run.note;
  ctx.save();
  ctx.globalAlpha = clamp((run.t - born) * 8) * clamp((end - run.t) * 7);
  const from = who === 'Venn',
    radio = from && run.step !== 'meeting';
  if (run.step === 'boss') {
    // Keep the center clear for the two high targets and the lower core.
    const y = touchMode ? 82 + edge.t : 344 + edge.b;
    ctx.font = '11.5px Space';
    const w = Math.ceil(ctx.measureText(line).width) + 77,
      x = 384 + edge.x - w / 2;
    rect(x, y, w, 23, '#070d16ef');
    rect(x, y, 2, 23, from ? ice : gold);
    if (from) ctx.drawImage(Crew.portrait(Crew.commander, run.t, true), x + 3, y, 23, 23);
    text(from ? 'VENN' : 'VISOR', x + 30, y + 15, 9.5, from ? ice : gold);
    text(line, x + 65, y + 15.5, 11.5, white, 'left', 'Space');
    ctx.restore();
    return;
  }
  // Over the touch controls the box sits by the top, else by the foot.
  const width = radio ? 458 : 418,
    x = (768 - width) / 2 + edge.x,
    y =
      run.step === 'meeting'
        ? 341 + edge.b
        : touchMode
          ? ((run.step as string) === 'boss' ? 83 : 67) + edge.t
          : (run.step === 'radio' ? 306 : 286) + edge.b;
  const grad = ctx.createLinearGradient(x, y, x + width, y);
  grad.addColorStop(0, '#070d16f8');
  grad.addColorStop(1, '#0a111ced');
  rect(x, y, width, 53, grad);
  rect(x, y, 2, 53, from ? ice : gold);
  const tone = from ? ice : gold;
  rect(x + width - 9, y, 9, 1, tone);
  rect(x + width - 1, y, 1, 7, tone);
  rect(x + width - 1, y + 46, 1, 7, tone);
  rect(x, y + 53, width * clamp((end - run.t) / (end - born)), 1, from ? '#7dc6c697' : '#e5ad698e');
  if (radio) {
    ctx.drawImage(Crew.portrait(Crew.commander, run.t, true), x + 2, y, 53, 53);
    for (let i = 0; i < 17; i++)
      rect(x + width - 60 + i * 2.9, y + 10, 1.5, 2 + abs(sin(run.t * 11 + i * 4.4)) * 6, ice);
  }
  const l = x + (radio ? 62 : 12);
  text(
    from
      ? 'CMDR  /  VENN' + (radio ? '      07   ·   AIRBORNE' : '')
      : tag
        ? 'REC  0' + tag + '    /    ' + who + '    ·    ' + lostTeam[tag - 1]!.role.toUpperCase()
        : who.toUpperCase(),
    l,
    y + 15,
    9,
    from ? ice : gold,
  );
  ctx.font = '12px Space';
  let out = '',
    j = 0;
  for (const word of line.split(' ')) {
    if (ctx.measureText(out + ' ' + word).width > width - (radio ? 76 : 24)) {
      text(out, l, y + 31 + j * 14, 12, white, 'left', 'Space');
      out = '';
      j++;
    }
    out += (out ? ' ' : '') + word;
  }
  text(out, l, y + 31 + j * 14, 12, white, 'left', 'Space');
  ctx.restore();
}
/** Draws `frame`: the world through its `g` and the 2D layer onto its `ctx`. */
export function paint(frame: Frame): Shown {
  setFrame(frame);
  const s = run.step,
    u = run.age,
    t = run.t;
  ctx.clearRect(0, 0, edge.w, edge.h);
  const deck = s === 'meeting' || s === 'orbit' || s === 'account';
  const shown: Shown = {
    bridgeHidden: !deck,
    screenHidden: deck || s === 'title' || s === 'crossing',
    cursor: s === 'title' ? 'pointer' : manual.includes(s) ? 'crosshair' : 'default',
    portrait: false,
  };
  if (s === 'title' || s === 'crossing') {
    title();
    return shown;
  }
  if (s === 'account') {
    Keel.ship(t);
    vignette();
    fade(0.15);
    fade(1 - u * 2);
    return shown;
  }
  const c = camera();
  hoverDeck(c, s, u);
  if (deck) Keel.show(c, t);
  else paintWorld(c);
  vignette(deck ? 0.52 : 0.61);
  if (s === 'meeting') {
    const size = 340 + ease(u / 6) * 38;
    const [x, y] = [384 + edge.x - size / 2, edge.h - 23 - size];
    if (Crew.meet) ctx.drawImage(Crew.meet(u, profile.tags), x, y, size, size);
    else ctx.drawImage(Crew.portrait(Crew.commander, t, true), x, y, size, size);
    fade(1 - u * 0.79, '#daf5eb');
  }
  if (s === 'survey' || s === 'descent' || s === 'wake' || s === 'emerge' || s === 'meeting') {
    rect(0, 0, edge.w, 23, '#04080c');
    rect(0, edge.h - 23, edge.w, 23, '#04080c');
  }
  if (s === 'survey' || s === 'descent') {
    const i = s === 'survey';
    fade(1 - u / (i ? 1.9 : 0.85));
    if (i) fade(ease((u - 17.1) / 0.9));
    const a = i ? u : u + 0.4;
    if (a < 6.7) {
      ctx.save();
      ctx.globalAlpha = ease((a - 0.66) / 1.2) * ease((6.6 - a) / 1.18);
      ctx.translate(edge.l, edge.b);
      const l = ctx.createLinearGradient(0, 0, 300, 0);
      l.addColorStop(0, '#060e1ad9');
      l.addColorStop(1, '#060e1a00');
      rect(0, 298, 300, 85, l);
      rect(36, 316, 2, 45, gold);
      text(i ? 'RAUM' : 'DEEP REACH', 49, 341, 31, white, 'left', 'Barlow');
      text(i ? 'OUTSKIRTS    /    PRESENT DAY' : 'FRIGATE    /    LOWER DECKS', 50, 360, 10, gold);
      ctx.restore();
    }
  }
  if (s === 'wake') {
    fade(0.28 * (1 - ease(u / 2)));
    if (u < 1.3) fade(0.36 * (1 - ease(u / 1.3)));
  }
  if (s === 'eyes') {
    const a = ease(1 - abs(u - 0.94) * 1.54);
    if (!prefs.steady && a > 0.08) eyelids(a);
    fade(a * 0.97);
  }
  if (s === 'history') fade(0.38);
  if (s === 'emerge') fade(1 - ease(u / 2.72), '#fff6df');
  if (s === 'transit') fade(ease(u / 2), '#daf5eb');
  if (s === 'awaken') Vault.intro(u);
  if (s === 'exit' && run.host[0]?.kind === 'bulwark' && u < 1.2) Vault.meter(run.host[0], 1, u);
  if (manual.includes(s)) {
    hud();
    if (touchMode) touchHud();
  }
  annunciate();
  receiver();
  if (manual.includes(s)) rangeTicks();
  if (s === 'exit') fade(ease((-run.p.z - 82.8) / 2.65), '#fff6df');
  if (s === 'orbit') fade(1 - u * 1.1);
  if (s === 'radio' && u < 0.65) text('INCOMING TRANSMISSION', 384 + edge.x, 350 + edge.b, 10, ice, 'center');
  if (s === 'history' || s === 'create') shown.portrait = true;
  return shown;
}
