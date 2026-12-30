import { loadPanther } from '../mission/field/pantherRig.ts';
import { UiMotion } from '../platform/uiMotion.ts';
import { Keel } from '../mission/keel/keel.ts';
import type { Signal } from '../mission/arms/painter.ts';
import { counters, marketFor } from '../../../shared/crew/market.ts';
import { envoyIndex } from '../platform/envoys.ts';
import { envoyView } from './envoyView.ts';
import { defaults, options } from '../../../shared/crew/look.ts';
import { CourtRack, courtSamples } from './courtSamples.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
import { insignia } from '../mission/insignia.ts';
import { drawCaption } from '../mission/scene/dialogueHud.ts';
import { drawPrompt } from '../mission/scene/prompt.ts';
import { gestureStamp, street, directory, conversationPrompt, promptBounds } from './courtHud.ts';
import { cityGuide, courtStep, wardAt } from './courtGuide.ts';
import { avenues } from '../gpu/districts.ts';
import { courtSeat, courtUse } from './courtUse.ts';
import { standFrom, type Seat } from '../gpu/courtAnnex.ts';
import { CourtActors, gestureDuration } from './courtActors.ts';
import { trackerBounds } from './watchTracker.ts';
import { departuresTarget, shopTarget } from './courtDirectory.ts';
import { CommanderPlates } from './commanderPlates.ts';
import { canAddress, courtResident, counterLines } from './courtResidents.ts';
import { RAUM_LOCATION, RAUM_SYSTEM } from '../platform/skyCatalog.ts';
import { CommanderView } from './commanderView.ts';
import {
  TURN,
  arrival,
  arrivalShot,
  arrivalView,
  blinkAt,
  cover,
  landingSignal,
  reverseAngle,
  type Body,
} from './arrivalShots.ts';
import { CourtCrowd } from './courtCrowd.ts';
import { courtCaption, CourtDispatch } from './courtCaption.ts';
import type { Person } from '../gpu/raumData.ts';
import type { Stamps } from '../gpu/gpuTimer.ts';
import { raumDraw } from '../gpu/raumDraw.ts';
import { fade, type View } from '../gpu/raumPath.ts';
import type { Here } from '../net/wire.ts';
import { noTitle } from '../../../shared/crew/titles.ts';
import { HOME_TIMING, type HomeFrame } from './homeInput.ts';

type Ink = OffscreenCanvasRenderingContext2D;

function title(ctx: Ink, w: number, h: number, alpha: number, small: string, big: string, touch = false) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const x = touch ? Math.max(143, w * 0.075) : w * 0.075,
    y = h * 0.739;
  const shade = ctx.createLinearGradient(0, y, 0, y + 78);
  shade.addColorStop(0, '#07111b00');
  shade.addColorStop(1, '#07111baa');
  ctx.fillStyle = shade;
  ctx.fillRect(0, y, w, h - y);
  ctx.fillStyle = '#f8bd78';
  ctx.fillRect(x, y + 15, 21, 1.5);
  ctx.font = '10px DM, monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff2d8';
  ctx.shadowColor = '#10131a';
  ctx.shadowBlur = 6;
  ctx.fillText(small, x + 29, y + 19);
  ctx.font = '38px Barlow, sans-serif';
  ctx.fillText(big, x, y + 56);
  ctx.restore();
}
export function headings(ctx: Ink, w: number, h: number, t: number, touch = false) {
  title(
    ctx,
    w,
    h,
    fade(8.76, 9.49, t) * (1 - fade(11.36, 11.94, t)),
    RAUM_SYSTEM + ' SYSTEM     /     HIGH ORBIT',
    'RAUM',
  );
  title(
    ctx,
    w,
    h,
    fade(56.06, 56.76, t) * (1 - fade(59.24, 59.91, t)),
    RAUM_LOCATION + ' / ARRIVALS',
    'SOL COURT',
    touch,
  );
}
/** The commanders who share the city, as a room online says (`net/courtLink.ts`). */
export interface CourtPresence {
  readonly selfId: string;
  roster(): Parameters<CourtActors['figures']>[0];
  /** Where the commander is, each frame drawn from their landing until they leave. */
  stands(here: Omit<Here, 'when'>): void;
  /** Each frame of the visit, where the commander stands `still` behind a menu. */
  frame(still: boolean, busy: boolean, title: number): void;
  leave(): void;
}
export async function createHomecoming(device: GPUDevice, body: Body, presence?: CourtPresence, stamps?: Stamps) {
  const actors = new CourtActors();
  const camera = new CommanderView();
  const plates = new CommanderPlates();
  const motion = new UiMotion();
  let width = 0,
    height = 0;
  // The city can open without the vehicle on its hoist.
  const panther = loadPanther().catch(() => undefined);
  const [scene, samples, art] = await Promise.all([
    raumDraw(device, stamps, panther),
    courtSamples(Date.now()),
    insignia(),
  ]);
  const rack = new CourtRack(samples, scene.exhibit, body);
  const city = { ...scene.city, people: scene.city.people.map(courtResident) };
  const guide = cityGuide(city);
  let crowd = new CourtCrowd(city);
  let readyToBoard = false,
    player = arrival(!!presence),
    district = 4,
    entered = -Infinity,
    talking: Person | undefined,
    conversationStart = 0,
    conversation: readonly string[] = [],
    line = 0,
    last = -1;
  let sitting: Seat | undefined;
  let gesture: HomeFrame['gesture'],
    began = 0,
    radio = new CourtDispatch();
  let names: HomeFrame['archive'];
  const dispatch: Person = {
    id: 'court-dispatch',
    name: 'Dispatch',
    role: 'Sol Court',
    outfit: 0,
    lines: [],
    track: [],
  };
  function reset() {
    sitting = gesture = undefined;
    radio = new CourtDispatch();
    names = undefined;
    scene.engrave([]);
    motion.clear();
    rack.reset();
    crowd = new CourtCrowd(city);
    readyToBoard = false;
    player = arrival(!!presence);
    district = 4;
    entered = -Infinity;
    talking = undefined;
    conversationStart = 0;
    line = 0;
    last = -1;
  }
  function draw(target: GPUTexture, ctx: Ink, frame: HomeFrame, signal: Signal) {
    const view = frame.commander ?? camera;
    const { time: t, dt, steady } = frame,
      w = target.width,
      h = target.height;
    if (t < last) {
      frame.speech?.stop();
      reset();
    }
    last = t;
    const pledge = frame.marketPledge === undefined ? frame.registry?.pledge : frame.marketPledge;
    const clock = rack.follow(frame.look, frame.stock);
    if (rack.changed && talking && marketFor(talking.id)) conversation = counterLines(talking, clock, pledge);
    readyToBoard = false;
    ctx.clearRect(0, 0, w, h);
    const start = t < HOME_TIMING.control;
    const transfer = start && frame.departure === undefined ? landingSignal(t) : -1;
    const awake = !start && frame.departure === undefined;
    if (frame.pulse) city.pulse = scene.city.pulse = frame.pulse;
    else {
      delete city.pulse;
      delete scene.city.pulse;
    }
    if (names !== frame.archive) {
      names = frame.archive;
      scene.engrave(names?.fallen.map((record) => record.title) ?? []);
    }
    const others = awake && presence ? presence.roster() : [],
      selfId = presence?.selfId ?? '';
    const wasSeated = !!sitting;
    if (sitting && (!awake || frame.x || frame.z || frame.back)) {
      Object.assign(player, standFrom(sitting));
      sitting = undefined;
    }
    const before = { x: player.x, z: player.z };
    if (gesture && (t - began >= gestureDuration(gesture) || frame.x || frame.z)) gesture = undefined;
    if (awake && !sitting && !talking && (frame.gesture || frame.honoring)) {
      if (!frame.honoring || !gesture) {
        gesture = frame.gesture ?? 'salute';
        began = t;
      }
    }
    if (awake) {
      player.yaw += frame.turn;
      if (sitting && !view.third) {
        // Only the seated first-person eye is limited. Wrap any completed orbits first.
        const turn = player.yaw - sitting.yaw;
        player.yaw = sitting.yaw + Math.max(-1.46, Math.min(1.46, Math.atan2(Math.sin(turn), Math.cos(turn))));
      }
      player.pitch = Math.min(1.37, Math.max(-1.32, player.pitch + frame.tilt));
      const distance = Math.min(0.1, dt) * (frame.sprint ? 6.45 : 3.34),
        cosine = Math.cos(player.yaw),
        sine = Math.sin(player.yaw);
      const n = Math.ceil(distance / 0.085);
      for (let i = 0; i < n; i++) {
        const stepX = ((frame.x * cosine + frame.z * sine) * distance) / n;
        const stepZ = ((frame.x * sine - frame.z * cosine) * distance) / n;
        courtStep(city.blocks, player, stepX, stepZ);
      }
      const stride = Math.floor(player.bob / TURN - 0.75);
      player.bob += 3.16 * Math.hypot(player.x - before.x, player.z - before.z);
      // A foot lands as the eye is lowest.
      if (Math.floor(player.bob / TURN - 0.75) > stride) frame.hear?.('court.step');
    }
    const people = crowd.sample(
      t,
      scene.sight,
      awake ? player : undefined,
      scene.city.pulse,
      frame.stock,
      frame.visitingEnvoy,
    );
    const near = people
      .flatMap(({ person, pose }) => {
        if (sitting || !canAddress(person)) return [];
        const x = pose.x - player.x,
          z = pose.z - player.z;
        const distance = Math.hypot(x, z),
          aim = (Math.sin(player.yaw) * x - Math.cos(player.yaw) * z) / Math.max(0.001, distance);
        return distance < 3.9 && aim > 0.72 && !courtObstructed(scene.sight, player.x, player.z, pose.x, pose.z)
          ? [{ person, dist: distance * (1.4 - aim) }]
          : [];
      })
      .sort((a, b) => a.dist - b.dist)[0]?.person;
    if (frame.guideActive && frame.city && near) {
      const shop = marketFor(near.id);
      frame.city.speaker = shop ? shopTarget(shop) : envoyIndex(near.id);
    }
    if (talking && (frame.back || near !== talking)) talking = undefined;
    let desk = frame.visitingEnvoy && talking;
    if (desk && frame.nextLine && conversation.length) line = (line + 1) % conversation.length;

    if (awake && frame.use && near) {
      if (talking === near) {
        if (++line >= conversation.length) talking = undefined;
      } else {
        talking = near;
        conversationStart = t;
        conversation = counterLines(near, clock, pledge);
        line = 0;
        const shop = marketFor(near.id);
        const index = shop ? counters.indexOf(shop) : envoyIndex(near.id);
        if (index >= 0 && frame.meet) {
          desk = near;
          // The Commander rig reuses one canvas. Snapshot the garments once, including the next UTC change.
          const outfits =
            shop === 'atelier'
              ? options.outfit.map((_name, outfit) => {
                  const actor = body({ ...defaults, ...frame.look, outfit }, 0, 'idle');
                  return actor.getContext('2d')!.getImageData(0, 0, actor.width, actor.height);
                })
              : undefined;
          frame.meet(
            index,
            near.name,
            conversation,
            shop ? { id: shop, ...(outfits && { outfits, worn: frame.look?.outfit ?? defaults.outfit }) } : undefined,
          );
        }
      }
    }
    const canUse = awake && !near && !talking && !frame.reading && !frame.welcome && (frame.city?.cursor ?? -1) < 0;
    const seat = canUse ? courtSeat(player, sitting, others, selfId, scene.sight) : undefined;
    if (seat && frame.use) {
      if (seat.kind === 'seat') {
        sitting = seat.seat;
        Object.assign(player, sitting, { pitch: 0, bob: 0 });
        gesture = undefined;
      } else if (sitting) {
        Object.assign(player, standFrom(sitting));
        sitting = undefined;
      }
    }
    const walking =
      !desk && frame.departure === undefined && t >= cover + blinkAt
        ? view.court(player, frame, sitting, gesture, began, city, scene.sight, w / h)
        : undefined;
    if (t >= HOME_TIMING.skip && frame.departure === undefined && frame.look) {
      const { x, z, yaw } = player;
      presence?.stands({
        x,
        z,
        yaw: walking?.yaw ?? sitting?.yaw ?? yaw,
        walking: !sitting && !wasSeated && (x !== before.x || z !== before.z),
        gesture: sitting ? 'sit' : (gesture ?? 'idle'),
        gestureAge: gesture ? Math.max(0, t - began) : 0,
        sprint: frame.sprint,
        look: frame.look,
        title: frame.title ?? noTitle,
      });
    }
    let cam: View;
    if (frame.departure !== undefined) {
      cam = arrivalView(player, frame.departure, true, steady, body, frame.look, reverseAngle(player, city.blocks));
    } else if (desk) cam = envoyView(desk, w / h);
    else if (walking && (!start || walking.figure)) {
      cam = walking.cam;
      if (start) cam.blink = 1 - fade(blinkAt, blinkAt + 0.24, t - cover);
    } else cam = arrivalShot(t, steady, body, frame.look, player);
    const night = frame.pulse
      ? frame.pulse.night * fade(50, 56.5, t)
      : fade(75, 162, t) * (1 - fade(214, 280, t)) + (t >= 280 ? 0.5 - 0.5 * Math.cos(((t - 280) * Math.PI) / 108) : 0);
    const local = walking?.figure;
    const figures = actors.figures(desk ? [] : others, selfId, t, cam.eye, cam, w / h, scene.sight, !!local);
    const visible = figures.map((figure) => figure.person);
    const visit = canUse && !seat ? courtUse(player, visible, scene.sight, cam, w / h) : undefined;
    if (frame.guideActive && frame.city && visit?.kind === 'board') frame.city.speaker = departuresTarget;
    if (visit && frame.use) {
      if (visit.kind === 'inspect') frame.visitPlace?.('inspect', visit.id);
      else frame.visitPlace?.(visit.kind);
    }
    const action = visit ?? (frame.use ? undefined : seat);
    if ((!action && !near) || frame.use) motion.forget('speak');
    if (cam.hull && frame.registry) scene.fitCarrier(Keel.hullAtlas(frame.registry));
    const cast = local ? [local, ...figures] : figures;
    scene.draw(target, t, cam, transfer, steady, talking?.id ?? '', night, cast, conversationStart, people);
    if (w !== width || h !== height) {
      motion.clear();
      [width, height] = [w, h];
    }
    motion.begin(t, steady);
    const { city: hud, touch, padMode = false } = frame;
    const mode = { touch, padMode };
    const browsing = awake && !desk && hud && hud.cursor >= 0;
    // The directory stays above the retreating street HUD. Keep sound, input and
    // route changes outside the paint callbacks, which can outlive this frame.
    try {
      if (frame.reading || browsing || frame.welcome || (frame.use && visit)) {
        radio.follow(t, frame.pulse?.bulletin, false);
        frame.speech?.stop();
        return;
      }
      const words = talking ? (conversation[line] ?? '') : '';
      const story = frame.pulse?.bulletin;
      const freeCaption =
        awake &&
        !cam.figure &&
        !near &&
        !talking &&
        !action &&
        !gesture &&
        !desk &&
        !frame.guideActive &&
        t >= 59.95 &&
        t - entered >= 3.1 &&
        wardAt(player.x, player.z) === district;
      // Never start a report that cannot be captioned between the controls.
      const report = radio.follow(t, story, freeCaption);
      const plate = report && courtCaption(ctx, w, h, report, frame, dispatch.name);
      if (report && !plate) radio.follow(t, story, false);
      const air = plate && report;
      const heard =
        awake &&
        !cam.figure &&
        frame.speech?.follow(
          people,
          player,
          t,
          air ? dispatch : talking,
          air?.text ?? words,
          scene.sight,
          freeCaption && !air,
        );
      const voicePlate = plate ?? (heard ? courtCaption(ctx, w, h, heard, frame) : undefined);
      if (presence && awake && !cam.figure && !talking) {
        const avoid = (near || action) && hud ? [promptBounds(hud, w)] : [];
        if (hud && frame.guideActive) avoid.push(trackerBounds(hud.view, w));
        if (voicePlate) avoid.push(voicePlate);
        plates.draw(ctx, w, h, cam, scene.sight, visible, selfId, t, {
          touch,
          steady,
          avoid,
          ...(frame.safe ? { safe: frame.safe } : {}),
        });
      }
      if (!talking && !cam.figure) headings(ctx, w, h, t, frame.touch);
      if (!awake || cam.figure) {
        frame.speech?.stop();
        return;
      }
      readyToBoard = !talking;
      const current = wardAt(player.x, player.z);
      if (current !== district) {
        district = current;
        entered = t;
        frame.hear?.('court.ward');
      }
      const age = t - entered;
      if (!talking && age < 3.1) {
        const ward = avenues[district];
        title(
          ctx,
          w,
          h,
          fade(0, 0.34, age) * (1 - fade(2.2, 3.1, age)),
          ward?.faction.toUpperCase() ?? 'RAUM / NEUTRAL GROUND',
          ward?.name.toUpperCase() ??
            (district === 9
              ? 'WATCH MESS'
              : district === 10
                ? 'EAST GALLERY'
                : district === 5
                  ? 'NORTH LOOKOUT'
                  : 'SOL COURT'),
          frame.touch,
        );
      }
      voicePlate?.paint();
      if (desk) return;
      if (hud && !talking) street(ctx, w, hud, mode, art, player, district, guide, signal, motion, cam);
      if (hud && gesture) gestureStamp(ctx, hud, w, h, gesture, mode);
      if (talking) {
        const [, right = 0, bottom = 0, left = 0] = frame.safe ?? [];
        const center = (w + left - right) / 2;
        const key = frame.touch ? 'Tap' : frame.padMode ? 'A' : 'E';
        const action = line + 1 < conversation.length ? 'Next' : 'Close';
        const space = {
          left: Math.max(left + (frame.touch ? 125 : 12), center - 217),
          right: Math.min(w - right - 12, center + 217),
          center,
          anchor: h - Math.max(55, bottom + 10),
          above: true,
          size: frame.largeCaptions ? 15.5 : 13,
        };
        const caption = { name: talking.name, detail: talking.role, line: words, warning: key + '  ' + action };
        motion.draw(ctx, 'speak', null);
        motion.draw(ctx, 'caption', () => drawCaption(ctx, space, caption), 5);
      } else if (action && hud) {
        const key = frame.touch ? 'Tap' : frame.padMode ? 'A' : 'E';
        const bounds = promptBounds(hud, w);
        const scale = (w * hud.view.ratio) / hud.view.width;
        motion.draw(ctx, 'caption', null);
        motion.draw(
          ctx,
          'speak',
          () => {
            ctx.save();
            ctx.scale(scale, scale);
            drawPrompt(ctx, key + '   ' + action.name, {
              left: bounds.x / scale,
              right: (bounds.x + bounds.w) / scale,
              center: (bounds.x + bounds.w * 0.5) / scale,
              top: bounds.y / scale,
              touch: frame.touch,
            });
            ctx.restore();
          },
          4,
        );
      } else if (near && hud) {
        motion.draw(ctx, 'caption', null);
        motion.draw(ctx, 'speak', () => conversationPrompt(ctx, w, hud, mode, art, near, signal), 4);
      } else if (t > 59.95 && near) {
        const key = frame.touch ? 'Tap' : frame.padMode ? 'A' : 'E';
        const scale = Math.max(1, h / 620);
        const [right, top] = [w / scale - 12, h / scale - 52];
        const place = { center: w / scale / 2, left: 12, right, top, touch };
        motion.draw(
          ctx,
          'speak',
          () => {
            ctx.save();
            ctx.scale(scale, scale);
            drawPrompt(ctx, key + '   Speak with ' + near.name, place);
            ctx.restore();
          },
          4,
        );
      }
    } finally {
      if (browsing) {
        for (const key of ['compass', 'bearing', 'district', 'speak', 'caption']) motion.draw(ctx, key, null);
        motion.draw(ctx, 'directory', () => directory(ctx, w, h, hud, mode, art), 7);
      }
      motion.end();
    }
  }
  return {
    ...(presence && { presence }),
    reset,
    draw,
    canBoard: () => readyToBoard,
    // The route keeps this court for the next visit, and the HUD draws the emblems again then, so they stay open.
    release: () => scene.release(),
    guide: (target: number) => guide.follow(player, target),
  };
}
