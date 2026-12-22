// A frame of the mission (`paint.js` `paint`): the world through `g`, then the 2D layer over it in ChatGPT's order:
// the vignette, the meeting's close-up, the films' bars, fades and title cards, the eyelids, the vault's card, the
// HUD, the touch controls, the caption, the comlink, the threat ticks and the last fades. The title and the crossing
// use the 2D title with the crossing hull above it. The films' bars and fades cover the whole screen.
// The title's poster and film cover its middle, cut only a little, with a soft, dim copy of them around, and each
// piece of the HUD moves to its edge (`edge`).
import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import { vesselName } from '../../platform/vesselName.ts';
import { captionAt } from '../../platform/directions.ts';
import { recorderRange } from '../records.ts';
import { captionRows } from '../captions.ts';
import { radioMouth } from '../crew/speech.ts';
import { drawFlightLine } from '../dialogue.ts';
import { rescueStep, rescueFree } from './rescueGuide.ts';
import { rescuePaint, rescueCaption } from './rescuePaint.ts';
import { drawDeckPlayer, missionView } from './perspective.ts';
import { viewControl, viewControlLeft } from './viewControl.ts';
import { hashFloat } from './effects.ts';
import type { Camera } from '../render/g.ts';
import { onDeck } from './boarding.ts';
import { camera } from './camera.ts';
import { eyelids, hoverDeck, rangeTicks, receiver } from './director.ts';
import { fade, gold, ice, rect, surround, text, titleBox, vignette, white } from './draw.ts';
import { Crew, Keel } from './elsewhere.ts';
import {
  ctx,
  edge,
  outsideView,
  poster,
  prefs,
  profile,
  run,
  saved,
  setFrame,
  touchMode,
  video,
  type Frame,
} from './frame.ts';
import { drawFieldUnit, rescueMapButton } from './fieldUnit.ts';
import { drawPickups, drawWristPickups } from './pickups.ts';
import { hud } from './hud.ts';
import { orbitalLayout } from './quickOrbitals.ts';
import { abs, clamp, ease, lostTeam } from './shared.ts';
import { touchHud } from './touch.ts';
import { Vault } from './vault.ts';
import { paintWorld } from './world.ts';
import { stageOf } from '../../platform/introStage.ts';

/** What the page shows beside the layers drawn: which canvases are hidden, the pointer, and whether the menu's
 *  portrait is redrawn (`drawPortrait`). */
export interface Shown {
  crossing: boolean;
  bridgeHidden: boolean;
  screenHidden: boolean;
  cursor: 'pointer' | 'crosshair' | 'default';
  portrait: boolean;
  /** The exact orbit lens, including the resolved third-person boom. */
  deckCamera?: Camera;
}

/** The title's poster and film, the saved file's strip, and the crossing's fly-by of the Keel. */
export function title() {
  // The poster and the film cover the screen in its middle as the opening film does, cut only a little at its edges,
  // and a soft, dim copy of the picture fills what they leave.
  const box = titleBox();
  const film = video.readyState >= 2 && video.currentTime > 0.008;
  const picture = film ? video.image : poster;
  surround(picture, box);
  // The picture has the layer's own size on a 16:9 screen, and is drawn smoothed on any other.
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(picture, box.x, box.y, box.w, box.h);
  ctx.restore();
  if (saved && stageOf(run.step).screen === 'title') {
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
  if (stageOf(run.step).screen === 'crossing') {
    const f = run.age / 2.42;
    if (prefs.steady) {
      fade(run.age / 0.38);
      return;
    }
    // The lit Keel is composited over the movie, not obscured by the 2D title layer.
    // Fade the scenery while solid armour covers the frame, then let the drives clear into black.
    fade(ease((f - 0.4) / 0.17));
    Keel.cross(run.age);
  }
}
/** The channel is audio only until the survivor meets the commander. */
function comlink(mouth: number) {
  if (profile.intro && !profile.intro.commander) return Crew.anonymous();
  return Crew.portrait(profile.intro ? profile.look : Crew.commander, run.t, true, mouth);
}

/** The caption box and the command channel. */
export function annunciate(open = false) {
  if (!run.note) return;
  const { who, text: display, born, end, tag, script } = run.note;
  const alias = fieldIdentity(profile).call || 'Four';
  const line = script ? captionAt(script, alias, end - born, run.t - born) : display;
  if (!line) return;
  ctx.save();
  ctx.globalAlpha = clamp((run.t - born) * 8) * clamp((end - run.t) * 7);
  if (rescueStep(run) || (stageOf(run.step).rescue && run.rescue?.phase === 'loss')) {
    rescueCaption(who, line);
    ctx.restore();
    return;
  }
  if (drawFlightLine(ctx, edge.w, edge.h, run.step, who, line, !!profile.intro)) {
    ctx.restore();
    return;
  }
  const from = who === 'Venn',
    radio = from && !stageOf(run.step).inPerson;
  const mouth = radio ? radioMouth(script ?? line, end - born, run.t - born, alias) : 0;
  // Bound long captions between the upper corners of both equipment groups.
  const onFoot = stageOf(run.step).play && stageOf(run.step).screen !== 'hub';
  // On a phone an expanded list borders the captions on the right, with
  // the portrait above them and the pickup feed on their left.
  const top = onFoot && (touchMode || outsideView);
  const tab = top && open ? orbitalLayout(edge, touchMode) : null;
  const centered = 384 + (edge.l + edge.r) / 2;
  const left = edge.l + (tab ? 163 : 231);
  const right = (tab?.left ?? viewControlLeft()) - 8;
  const corridor = top ? Math.min(460, right - left) : onFoot ? Math.min(460, 768 + edge.r - edge.l - 370) : 460;
  const center = top ? clamp(centered, left + corridor / 2, right - corridor / 2) : centered;
  // Measure with exactly the same font as the final draw. Expand away from controls.
  const size = prefs.largeCaptions ? 14 : 12;
  const leading = size + 2;
  if (stageOf(run.step).boss) {
    // Keep the center clear for the two high targets and the lower core.
    ctx.font = size - 0.5 + 'px Space';
    const w = Math.min(corridor, Math.ceil(ctx.measureText(line).width) + 77),
      rows = captionRows(ctx, line, w - 77),
      height = 23 + leading * (rows.length - 1),
      y = touchMode || outsideView ? 119 + edge.t : (profile.boostPack ? 320 : 335) + edge.b - height,
      x = center - w / 2;
    rect(x, y, w, height, '#070d16ef');
    rect(x, y, 2, height, from ? ice : gold);
    if (from) ctx.drawImage(comlink(mouth), x + 3, y, 23, 23);
    text(from ? (profile.intro ? 'CMDR' : 'VENN') : 'VISOR', x + 30, y + 15, 9.5, from ? ice : gold);
    rows.forEach((row, index) => text(row, x + 65, y + 15.5 + index * leading, size - 0.5, white, 'left', 'Space'));
    ctx.restore();
    return;
  }
  // Over the touch controls the box sits by the top, else by the foot.
  ctx.font = size + 'px Space';
  const width = Math.min(corridor, radio ? 458 : 418),
    rows = captionRows(ctx, line, width - (radio ? 76 : 24)),
    height = 53 + leading * Math.max(0, rows.length - 2),
    x = center - width / 2,
    y =
      stageOf(run.step).screen === 'debrief'
        ? 341 + edge.b - (height - 53)
        : touchMode || outsideView
          ? (tab ? 80 : 67) + edge.t
          : (stageOf(run.step).callFilm ? 306 : 286) + edge.b - (height - 53);
  const grad = ctx.createLinearGradient(x, y, x + width, y);
  grad.addColorStop(0, '#070d16f8');
  grad.addColorStop(1, '#0a111ced');
  rect(x, y, width, height, grad);
  rect(x, y, 2, height, from ? ice : gold);
  const tone = from ? ice : gold;
  rect(x + width - 9, y, 9, 1, tone);
  rect(x + width - 1, y, 1, 7, tone);
  rect(x + width - 1, y + height - 7, 1, 7, tone);
  rect(x, y + height, width * clamp((end - run.t) / (end - born)), 1, from ? '#7dc6c697' : '#e5ad698e');
  if (radio) {
    ctx.drawImage(comlink(mouth), x + 2, y, 53, 53);
    for (let i = 0; i < 17; i++)
      rect(
        x + width - 60 + i * 2.9,
        y + 10,
        1.5,
        2 + radioMouth(script ?? line, end - born, run.t - born - (16 - i) * 0.018, alias) * 1.5,
        ice,
      );
  }
  const l = x + (radio ? 62 : 12);
  text(
    from
      ? (profile.intro ? 'COMMANDER' : 'CMDR  /  VENN') + (radio ? '      07   ·   AIRBORNE' : '')
      : tag
        ? 'PLAYBACK   /   TAG 0' + tag + '   /   ' + who + '   ·   ' + lostTeam[tag - 1]!.role.toUpperCase()
        : who.endsWith('recorder')
          ? 'PLAYBACK   /   ' + who.toUpperCase()
          : who.toUpperCase(),
    l,
    y + 15,
    10,
    tone,
  );
  if (who.endsWith('recorder')) {
    // Playback can continue after stepping off the transfer circle. Give the
    // player time to turn back before leaving the recorder's signal entirely.
    let distance = Infinity;
    for (const site of run.sites) {
      if (site.linked) distance = Math.min(distance, Math.hypot(run.p.x - site.x, run.p.z - site.z));
    }
    if (distance > recorderRange - 4) text('MOVE CLOSER', x + width - 12, y + 15, 10, gold, 'right');
  }
  // Keep the signal strip on the actual caption, including while the orbital list is open.
  if (tag && tag === run.lastTag && end - run.t >= 0.07) {
    for (let i = 0; i < 26; i++) {
      const h = 1 + Math.floor(hashFloat(i + tag * 36) * 6);
      rect(x + width - 62 + i * 2, y + 10, 1, h, i / 26 < (run.t - born) / (end - born) ? gold : '#3e4551');
    }
  }
  const baseline = rows.length === 1 ? 37 : 30;
  rows.forEach((row, index) => text(row, l, y + baseline + index * leading, size, white, 'left', 'Space'));
  ctx.restore();
}
function locationCard(title: string, detail: string, age: number, end: number) {
  if (age <= 0.66 || age >= end) return;
  const short = end < 6;
  ctx.save();
  ctx.globalAlpha = ease((age - 0.66) / (short ? 0.51 : 1.2)) * ease((end - age) / (short ? 0.55 : 1.18));
  ctx.translate(edge.l, edge.b);
  const band = ctx.createLinearGradient(0, 0, 300, 0);
  band.addColorStop(0, '#060e1ad9');
  band.addColorStop(1, '#060e1a00');
  rect(0, 298, 300, 85, band);
  rect(36, 316, 2, 45, gold);
  ctx.font = '31px Barlow';
  const name = title.toUpperCase();
  const size = 31 * Math.min(1, 232 / ctx.measureText(name).width);
  text(name, 49, 341, size, white, 'left', 'Barlow');
  text(detail.toUpperCase(), 50, 360, 10, gold);
  ctx.restore();
}

/** Draws `frame`: the world through its `g` and the 2D layer onto its `ctx`. */
export function paint(frame: Frame): Shown {
  setFrame(frame);
  const s = run.step,
    u = run.age,
    t = run.t;
  ctx.clearRect(0, 0, edge.w, edge.h);
  const bridgeScene = profile.intro && onDeck(s);
  const commission = stageOf(s).form === 'commission';
  const deck = !!bridgeScene || commission || s === 'meeting' || s === 'orbit' || s === 'account';
  const shown: Shown = {
    crossing: s === 'crossing' && !prefs.steady,
    bridgeHidden: !deck && (s !== 'crossing' || prefs.steady),
    screenHidden: deck || s === 'title' || s === 'crossing',
    cursor: s === 'title' ? 'pointer' : stageOf(s).play ? 'crosshair' : 'default',
    portrait: false,
  };
  if (s === 'title' || s === 'crossing') {
    title();
    return shown;
  }
  if (s === 'account' || commission) {
    Keel.ship(commission ? (prefs.steady ? 1.2 : u) : t, commission);
    vignette();
    fade(0.15);
    fade(1 - u * 2, commission ? '#daf5eb' : undefined);
    return shown;
  }
  const c = missionView(camera(), frame);
  if (!bridgeScene) hoverDeck(c, s, u);
  if (stageOf(s).screen === 'hub') shown.deckCamera = c;
  if (deck) Keel.show(c, t);
  else paintWorld(c);
  if (s === 'orbit' && outsideView) drawDeckPlayer(c);
  rescuePaint();
  vignette(deck ? 0.52 : 0.61);
  if (bridgeScene === 'arrival' || bridgeScene === 'portrait') {
    const pilot = fieldIdentity(profile);
    Crew.aboard(ctx, c, edge.w, edge.h, u, pilot.look, profile.look, bridgeScene === 'portrait');
    if (bridgeScene === 'arrival') {
      fade(1 - ease(u / 0.67));
      locationCard(vesselName(profile.intro), 'COMMAND DECK', u, 2.85);
    }
  }
  if (s === 'meeting') {
    const pilot = fieldIdentity(profile);
    const note = run.note;
    const speaking =
      note?.who === 'Venn' && radioMouth(note.script ?? note.text, note.end - note.born, t - note.born, pilot.call) > 0;
    const pair = bridgeScene ? { officer: profile.look, recruit: pilot.look, speaking } : undefined;
    Crew.meet(ctx, c, u, profile.tags, edge.w, edge.h, pilot.call || 'Four', pair);
    if (bridgeScene) fade(1 - ease(u / 0.32));
    else fade(1 - u * 0.79, '#daf5eb');
  }
  if (s === 'survey' || s === 'descent' || s === 'wake' || s === 'emerge' || stageOf(s).inPerson) {
    rect(0, 0, edge.w, 23, '#04080c');
    rect(0, edge.h - 23, edge.w, 23, '#04080c');
  }
  if (s === 'survey' || s === 'descent') {
    const i = s === 'survey';
    fade(1 - u / (i ? 1.9 : 0.85));
    if (i) fade(ease((u - 17.1) / 0.9));
    locationCard(
      i ? 'RAUM' : 'DEEP REACH',
      i ? 'OUTSKIRTS    /    PRESENT DAY' : 'FRIGATE    /    LOWER DECKS',
      i ? u : u + 0.4,
      6.6,
    );
  }
  if (s === 'wake') {
    fade(0.28 * (1 - ease(u / 2)));
    if (u < 1.3) fade(0.36 * (1 - ease(u / 1.3)));
    if (profile.intro) {
      const pilot = fieldIdentity(profile);
      locationCard(pilot.name, 'STARFARER    /    ' + pilot.call, u, 4.9);
    }
  }
  if (s === 'eyes') {
    const a = ease(1 - abs(u - 0.94) * 1.54);
    if (!prefs.steady && a > 0.08) eyelids(a);
    fade(a * 0.97);
  }
  if (s === 'history' && !bridgeScene) fade(0.38);
  if (s === 'emerge') fade(1 - ease(u / 2.72), '#fff6df');
  if (s === 'transit') fade(ease(u / 2), '#daf5eb');
  if (s === 'awaken') Vault.intro(u);
  if (s === 'exit' && run.host[0]?.kind === 'bulwark' && u < 1.2) Vault.meter(run.host[0], 1, u);
  if (stageOf(s).play && frame.wrist?.active) {
    drawFieldUnit(frame.wrist);
    if (run.loot && !run.dead && s !== 'orbit')
      drawWristPickups(ctx, run.loot.receipts, run.t, edge, touchMode, prefs.steady);
    shown.cursor = 'default';
    return shown;
  }
  if (stageOf(s).play) {
    hud(frame.wrist?.tracked(run), frame.orbitalsOpen, frame.orbitalWrist);
    if (run.loot && !run.dead && s !== 'orbit')
      drawPickups(ctx, run.loot.receipts, run.t, edge, touchMode, prefs.steady);
    if (touchMode) touchHud();
    if (!frame.orbitalsOpen) viewControl(!!frame.thirdPerson);
  }
  annunciate(frame.orbitalsOpen);
  const rescue = rescueStep(run);
  if (rescue) {
    shown.cursor = 'default';
    if (rescueFree(rescue)) rescueMapButton();
    return shown;
  }
  if (!outsideView) receiver();
  if (stageOf(s).play) rangeTicks();
  if (s === 'exit') fade(ease((-run.p.z - 82.8) / 2.65), '#fff6df');
  if (s === 'orbit' && !frame.courtArrival) fade(1 - u * 1.1);
  if (s === 'radio' && u < 0.65) text('INCOMING TRANSMISSION', 384 + edge.x, 350 + edge.b, 10, ice, 'center');
  if (s === 'history' || s === 'create') shown.portrait = true;
  return shown;
}

// While borrowing the last rendered deck camera the room keeps ticking. Keep
// the same commander and corner shading until the lens clears the player.
export function deckForeground(eye: Camera) {
  if (outsideView) drawDeckPlayer(eye);
  vignette(0.52);
}
