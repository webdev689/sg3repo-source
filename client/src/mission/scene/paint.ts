// A frame of the mission (`paint.js` `paint`): the world through `g`, then the 2D layer over it in ChatGPT's order:
// the vignette, the vessel's cast, the films' bars, fades and title cards, the eyelids, the vault's card, the
// HUD, the touch controls, the caption, the comlink, the threat ticks and the last fades. The title and the crossing
// use the 2D title with the crossing hull above it. The films' bars and fades cover the whole screen.
// The title's poster and film cover its middle, cut only a little, with a soft, dim copy of them around, and each
// piece of the HUD moves to its edge (`edge`).
import { beginFieldMotion, fieldMotion } from '../hudMotion.ts';
import { uiEnvelope, uiPaint } from '../../platform/uiMotion.ts';
import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import { fieldIdentity as dressedIdentity, worn } from '../../platform/uniformIdentity.ts';
import { coatFor } from '../../platform/unionWear.ts';
import { style } from '../../../../shared/crew/look.ts';
import { captionAt } from '../../platform/directions.ts';
import { recorderRange } from '../records.ts';
import { deploymentTop } from './deploymentHud.ts';
import { drawCaption, type CaptionSpace } from './dialogueHud.ts';
import { even } from '../crew/even.ts';
import { mouthOf } from '../crew/speech.ts';
import { reading } from '../crew/reading.ts';
import { rescueStep, rescueFree } from './rescueGuide.ts';
import { rescuePaint } from './rescuePaint.ts';
import { missionView } from './perspective.ts';
import type { Camera } from '../render/g.ts';
import { aboard as aboardVessel, fromSpace, marksLit, vesselCast, vesselFade, woundOf } from './vesselFilm.ts';
import { marks } from './marks.ts';
import { camera } from './camera.ts';
import { eyelids, rangeTicks } from './director.ts';
import { fade, gold, ice, rect, surround, text, titleBox, vignette, white } from './draw.ts';
import { Crew, Keel } from './elsewhere.ts';
import {
  ctx,
  edge,
  field,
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
import { hud, lootWarnings, returnWarning } from './hud.ts';
import { orbitalLayout, orbitalSlots } from './quickOrbitals.ts';
import { abs, clamp, ease, lostTeam } from './shared.ts';
import { missionOf } from './missionHud.ts';
import { touchHud } from './touch.ts';
import { axisFades } from './axisFilm.ts';
import { departBars } from './departFilm.ts';
import { Vault } from './vault.ts';
import { fieldLockBottom } from './lockHud.ts';
import { squadLayout, standTop, successors } from './squadHud.ts';
import { mountOf } from '../mount.ts';
import { paintWorld } from './world.ts';
import { reels, stageOf } from '../../platform/introStage.ts';

/** What the page shows beside the layers drawn: which canvases are hidden, the pointer, and whether the menu's
 *  portrait is redrawn (`drawPortrait`). */
export interface Shown {
  crossing: boolean;
  bridgeHidden: boolean;
  screenHidden: boolean;
  cursor: 'pointer' | 'crosshair' | 'default';
  portrait: boolean;
  /** The exact orbit lens. */
  deckCamera?: Camera;
  /** The lens of a mission's own ground. */
  fieldCamera?: Camera;
}

/** Whether the film of the drive out was watched to its end. */
let drivenOut = false;

/** The title's poster and film, the saved file's strip, and the crossing's fly-by of the Keel. */
export function title() {
  // The poster and the film cover the screen in its middle as the opening film does, cut only a little at its edges,
  // and a soft, dim copy of the picture fills what they leave.
  const box = titleBox();
  const film = video.readyState >= 2 && video.currentTime > 0.008;
  surround(film ? video.image : poster, box);
  even(ctx, poster, box.x, box.y, box.w, box.h);
  if (film) even(ctx, video.image, box.x, box.y, box.w, box.h);
  if (saved && stageOf(run.step).screen === 'title') {
    const { alias, cleared, planet } = saved;
    fieldMotion.draw(
      ctx,
      'resume',
      () => {
        rect(0, 401 + edge.b, edge.w, edge.h - 401 - edge.b, '#050910cd');
        text(
          alias.toUpperCase() + '    /    ' + (cleared ? planet.toUpperCase() + ' ORBIT' : 'RESUME EXPEDITION'),
          384 + edge.x,
          420 + edge.b,
          9,
          ice,
          'center',
        );
      },
      6,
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
  const sigil = coatFor();
  const own = sigil ? worn(style(profile.look), { outfit: true, headgear: 0, sigil }) : profile.look;
  return Crew.portrait(profile.intro ? own : Crew.commander, run.t, true, mouth);
}

// Fit the actual safe viewport, leaving the compass, quick calls, pickup feed
// and Pause accessible. On the ground a caption grows away from the sights.
function captionSpace(open: boolean, flight: boolean, rescue: boolean, elapsed: number): CaptionSpace {
  const stage = stageOf(run.step);
  const center = 384 + (edge.l + edge.r) / 2;
  const size = (prefs.largeCaptions ? 15.5 : 13) + (flight || rescue || stage.inPerson ? 1 : 0);
  const span = { left: Math.max(edge.l + 12, center - 230), right: Math.min(756 + edge.r, center + 230), center, size };
  if (rescue)
    return { ...span, anchor: edge.t + (run.rescue?.phase === 'loss' ? 39 : 12), above: false, compact: true };
  if (flight) {
    // Keep the location and skip control out of the subtitle.
    const slug = stage.squadRadio && run.age - elapsed < (stage.firstFilm ? 6.6 : 6.2);
    return {
      ...span,
      left: Math.max(span.left, edge.l + (slug ? 286 : 92)),
      right: Math.min(span.right, 676 + edge.r),
      anchor: 401 + edge.b,
      above: true,
    };
  }
  if (!stage.play || stage.screen === 'hub')
    return { ...span, anchor: (stage.inPerson ? 393 : 360) + edge.b, above: true };
  const vault = stage.boss || !!Vault.falling();
  if (touchMode || (stage.combat && !vault)) {
    const lock = fieldLockBottom();
    const top = vault ? 119 : missionOf(run) || stage.mounted ? 75 : 56;
    const tab = open ? orbitalLayout(edge, touchMode, orbitalSlots({ ...run, profile })) : null;
    // The tally, Fleetfall escape arrow and return warning share the upper
    // center in Conquest. Keep speech between the sticks, above deployments.
    if (run.conquest) {
      return {
        left: edge.l + 174,
        right: Math.min((tab?.left ?? Infinity) - 8, (touchMode ? 526 : 576) + edge.r),
        center,
        size,
        anchor: successors(run.squad).length ? standTop + edge.y : deploymentTop - 6 + edge.b,
        above: true,
      };
    }
    const left = edge.l + 231;
    // A touch screen's Pause begins at 715.
    const right = Math.min((tab?.left ?? Infinity) - 8, (touchMode ? 707 : 576) + edge.r);
    const width = Math.min(460, right - left);
    const mid = clamp(center, left + width / 2, right - width / 2);
    return {
      left: mid - width / 2,
      right: mid + width / 2,
      center,
      size,
      compact: vault || !!lock,
      anchor: edge.t + Math.max(top, lock + 4),
      above: false,
    };
  }
  const width = Math.min(460, 768 + edge.r - edge.l - 382);
  return {
    left: center - width / 2,
    right: center + width / 2,
    center,
    size,
    compact: vault,
    above: true,
    anchor: (vault && profile.boostPack ? 320 : 335) + edge.b,
  };
}

/** A single presentation of the same take heard on the voice channel. */
export function annunciate(open = false) {
  if (!run.note) return;
  const { who, text: display, born, end, script } = run.note;
  const alias = run.note.alias || fieldIdentity(profile).call || 'Four';
  const duration = end - born,
    elapsed = run.t - born;
  if (elapsed < 0 || elapsed >= duration) return;
  const line = script ? captionAt(script, alias, duration, elapsed) : display;
  if (!line) return;
  const stage = stageOf(run.step);
  const rescue = !!rescueStep(run) || (stage.rescue && run.rescue?.phase === 'loss');
  const flight = stage.squadRadio || (stage.outside && !stage.play);
  const fieldCall = !!run.note.voice;
  const officer = !fieldCall && who === 'Venn';
  const radio = officer && !stage.inPerson;
  const link = radio && !flight && !rescue;
  const playback = run.note.channel === 'recording';
  const recorder = !fieldCall && who.endsWith('recorder');
  const [person = who, site = ''] = recorder ? who.split('/').map((v) => v.trim()) : [who];
  const member = fieldCall ? undefined : lostTeam.find((m) => m.name.endsWith(' ' + person.toUpperCase()));
  const name = officer ? (profile.intro ? 'Commander' : 'Cmdr Venn') : (member?.name ?? who);
  const spoken = radio ? reading(run, run.note) : null;
  const level = (offset: number) => (spoken ? mouthOf(spoken, elapsed - offset) : 0);
  let detail = '';
  if (fieldCall) detail = run.note.ai ? '' : 'Squad';
  else if (playback) detail = 'Recorder';
  else if (recorder) detail = 'Playback  /  ' + site;
  else if (radio) detail = 'Orbital link  /  07';
  else if (member) detail = 'Search 04  /  ' + member.role;
  else if (who === 'You') detail = 'Search 04';
  const fading =
    recorder &&
    !run.sites.some((site) => site.linked && Math.hypot(run.p.x - site.x, run.p.z - site.z) <= recorderRange - 4);
  const warning = recorder ? fieldMotion.marker('recorder-range', fading) : 0;
  ctx.save();
  ctx.globalAlpha = clamp(elapsed * 8) * clamp((end - run.t) * 7);
  drawCaption(ctx, captionSpace(open, flight, rescue, elapsed), {
    name,
    ...(run.note.ai && { ai: true }),
    line,
    detail,
    ...((radio || run.note.channel === 'radio') && { channel: 'radio' as const }),
    ...(link && { face: comlink(level(0)) }),
    ...(radio && !prefs.steady && { level }),
    ...((recorder || playback) && { channel: 'playback' as const, progress: clamp(elapsed / duration) }),
    ...(warning > 0 && { warning: 'Move closer', warningAlpha: warning }),
  });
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

/** The vessel over the planet, or its deck. */
function aboardFilm(c: Camera, { film, u }: { film: string; u: number }) {
  if (fromSpace(film, u)) Keel.over(c, run.t, woundOf(film));
  else Keel.show(c, run.t, woundOf(film));
}

/** The commander and the recruit on the deck, and the Foundries' marks over its table as they talk them over. */
function vesselPeople(c: Camera, { film, u }: { film: string; u: number }) {
  const pilot = dressedIdentity(profile),
    { note, t } = run;
  const spoken = note && reading(run, note);
  const said = note
    ? { who: note.who, t: t - note.born, open: !!spoken && mouthOf(spoken, t - note.born) > 0 }
    : undefined;
  if (film === 'foundries') marks(c, marksLit(u), t);
  const officer = profile.intro ? profile.look : Crew.commander;
  Crew.meet(ctx, c, edge.w, edge.h, [officer, pilot.look], vesselCast(film, u, said, !stageOf(run.step).film));
}

/** Draws `frame`: the world through its `g` and the 2D layer onto its `ctx`. */
export function paint(frame: Frame): Shown {
  setFrame(frame);
  beginFieldMotion(frame);
  const s = run.step,
    u = run.age,
    t = run.t;
  ctx.clearRect(0, 0, edge.w, edge.h);
  const vessel = aboardVessel(s, u, !!profile.intro);
  const commission = stageOf(s).form === 'commission';
  const deck = !!vessel || commission || s === 'orbit' || s === 'account';
  const shown: Shown = {
    crossing: s === 'crossing' && !prefs.steady,
    bridgeHidden: !deck && (s !== 'crossing' || prefs.steady),
    screenHidden: deck || s === 'title' || s === 'crossing',
    cursor: s === 'title' ? 'pointer' : stageOf(s).play ? 'crosshair' : 'default',
    portrait: false,
  };
  if (s === 'title' || s === 'crossing') {
    title();
    fieldMotion.end();
    return shown;
  }
  if (s === 'account' || commission) {
    Keel.ship(commission ? (prefs.steady ? 1.2 : u) : t, commission);
    vignette();
    fieldMotion.end();
    fade(0.15);
    fade(1 - u * 2);
    return shown;
  }
  const c = missionView(camera(), frame);
  if (stageOf(s).screen === 'hub') shown.deckCamera = c;
  if (vessel) aboardFilm(c, vessel);
  else if (deck) Keel.show(c, t);
  else paintWorld(c);
  if (field) shown.fieldCamera = c;
  rescuePaint();
  vignette(deck ? 0.52 : 0.61);
  if (frame.looting && run.paused && missionOf(run) && !run.dead && !run.squad?.fall) {
    // The world and immediate dangers stay visible. No weapon, interaction hints or touch controls under the grids.
    lootWarnings();
    rangeTicks();
    fieldMotion.end();
    shown.cursor = 'default';
    return shown;
  }
  if (vessel) {
    if (!fromSpace(vessel.film, vessel.u)) vesselPeople(c, vessel);
    if (stageOf(s).inPerson) fade(vesselFade(vessel.film, u));
    if (s === 'boarding') locationCard('RAUM', 'ORBIT    /    COMMAND VESSEL', u, 3.6);
  }
  if (s === 'survey' || s === 'descent' || s === 'wake' || s === 'emerge' || s === 'axis' || stageOf(s).inPerson) {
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
  if (s === 'history' && !vessel) fade(0.38);
  if (s === 'emerge') fade(1 - ease(u / 2.72), '#fff6df');
  if (s === 'depart') departBars(u);
  // The film gives the turret over as it is. Skipped or resumed past, it opens from the dark.
  if (s === 'chase' && !drivenOut) fade(1 - u / 0.8);
  drivenOut = s === 'depart' ? u > reels[s]! - 0.2 : drivenOut && s === 'chase';
  if (s === 'axis') axisFades(u);
  if (s === 'awaken') Vault.intro(u);
  const falling = Vault.falling();
  if (falling) Vault.meter(falling, 1, u);
  if (stageOf(s).play && frame.wrist?.active) {
    const boss = stageOf(s).boss && run.host.find((host) => host.kind === 'bulwark' && host.hp > 0 && host.t >= 0);
    if (boss) Vault.fight(boss, false);
    fieldMotion.end();
    drawFieldUnit(frame.wrist);
    returnWarning(true);
    if (run.loot && !run.dead && s !== 'orbit')
      drawWristPickups(ctx, run.loot.receipts, run.t, edge, touchMode, prefs.steady);
    shown.cursor = 'default';
    return shown;
  }
  if (stageOf(s).play) {
    hud(frame.wrist?.tracked(run), frame.orbitalsOpen, frame.orbitalWrist, frame.ordersOpen);
    if (run.loot && !run.dead && s !== 'orbit') {
      const mates = run.squad?.mates.length;
      const squad =
        touchMode && mates && !mountOf(run)
          ? { list: squadLayout(edge, true, mates).list, open: !!frame.ordersOpen }
          : undefined;
      drawPickups(ctx, run.loot.receipts, run.t, edge, touchMode, prefs.steady, squad);
    }
    if (touchMode) touchHud(frame.orbitalsOpen);
  }
  annunciate(frame.orbitalsOpen);
  const rescue = rescueStep(run);
  if (rescue && rescueFree(rescue)) fieldMotion.draw(ctx, 'codex', rescueMapButton);
  if (stageOf(s).play && !rescue) rangeTicks();
  fieldMotion.end();
  if (rescue) {
    shown.cursor = 'default';
    return shown;
  }
  if (s === 'exit') fade(ease((-run.p.z - 82.8) / 2.65), '#fff6df');
  if (s === 'orbit' && !frame.courtArrival) fade(1 - u * 1.1);
  if (s === 'radio' && u < 0.65)
    uiPaint(
      ctx,
      uiEnvelope(u, 0.65 - u, prefs.steady),
      () => text('INCOMING TRANSMISSION', 384 + edge.x, 350 + edge.b, 10, ice, 'center'),
      4,
    );
  if (s === 'history' || s === 'create') shown.portrait = true;
  return shown;
}

// The galaxy table borrows the deck's last lens. Keep the same corner shading until the lens leaves the player.
export function deckForeground() {
  vignette(0.52);
}
