import { escorts } from './unionWing.ts';
import { FittingPreview } from '../gpu/unionPreview.ts';
import { aboard } from './unionTravel.ts';
import type { Person, Union, UnionView } from '../../../shared/union/types.ts';
import { buildUnionDeck, deckStations, type UnionDeck } from '../gpu/unionDeck.ts';
import type { Seat } from '../gpu/courtAnnex.ts';
import { seatedAt, standFrom } from '../gpu/courtAnnex.ts';
import { courtObstructed } from '../gpu/courtSight.ts';
import type { raumDraw } from '../gpu/raumDraw.ts';
import type { UnionPosition } from '../platform/union.ts';
import { unionLink, type DeckRecall } from '../net/unionLink.ts';
import { UNION_PLACES } from '../mission/keel/neighbours.ts';
import { C, type Signal } from '../mission/arms/painter.ts';
import { fitName } from '../mission/commanderLabels.ts';
import { gearPlate } from '../mission/scene/gear.ts';
import { fontFamily } from '../platform/fonts.ts';
import { UiMotion } from '../platform/uiMotion.ts';
import { sigilKey } from '../platform/unionSigil.ts';
import { unionSuffix } from '../platform/unionTags.ts';
import { patch } from '../platform/unionWear.ts';
import { CourtActors, gestureDuration } from './courtActors.ts';
import { CommanderPlates } from './commanderPlates.ts';
import type { CommanderView } from './commanderView.ts';
import { actionPrompt, conversationPrompt, locationLabel, promptBounds } from './courtHud.ts';
import { hubParts } from './courtControls.ts';
import { courtStrip, unionTarget } from './courtDirectory.ts';
import { cityGuide, clear } from './courtGuide.ts';
import { courtSeat } from './courtUse.ts';
import { courtWalk } from './courtWalk.ts';
import type { HomeFrame } from './homeInput.ts';

type Scene = Awaited<ReturnType<typeof raumDraw>>;
type Ink = OffscreenCanvasRenderingContext2D;
type Station = (typeof deckStations)[number];
const entrance = () => ({ x: 0, z: 9.6, yaw: 0, pitch: 0.03, bob: 0 });

/** A furniture edit can seal off a clear tile or move a seat.
 * Also check the path back to the airlock before resuming a crossing. */
export function deckArrival(deck: UnionDeck, recall?: DeckRecall) {
  const player = entrance();
  let seated: Seat | undefined;
  if (
    recall &&
    Math.abs(recall.x) < 15.5 &&
    Math.abs(recall.z) < 12 &&
    ((recall.x === player.x && recall.z === player.z) || cityGuide(deck.city).pathsFrom(player)(recall).length)
  ) {
    const { x, z, yaw, pitch, seat } = recall;
    Object.assign(player, { x, z, yaw, pitch });
    seated = deck.seats.find((spot) => spot.x === x && spot.z === z && spot.yaw === seat);
  }
  return { player, seated };
}

// Remote positions are feet, as in Sol Court. Only an exact registration
// at a seat anchor with the correct heading puts a body on the cushion.
export function passengerPose<T extends UnionPosition & { walking: boolean }>(pose: T, seats: readonly Seat[]) {
  const seat = !pose.walking && seats.find((spot) => spot.x === pose.x && spot.z === pose.z && spot.yaw === pose.yaw);
  return seat ? { ...pose, ...seatedAt(seat), gesture: 'sit' as const } : pose;
}

export function deckStation(player: UnionPosition, deck: UnionDeck, guest = false): Station | undefined {
  let best = 3.3,
    near: Station | undefined;
  for (const station of deckStations) {
    if (guest && station.place === 'layout') continue;
    const x = station.x - player.x,
      z = station.z - player.z;
    const distance = Math.hypot(x, z);
    if (distance >= best || x * Math.sin(player.yaw) - z * Math.cos(player.yaw) < distance * 0.48) continue;
    if (courtObstructed(deck.sight, player.x, player.z, station.x, station.z)) continue;
    near = station;
    best = distance;
  }
  return near;
}

// Aisles reserved by validPlacement are also the crew's working lanes. Stagger
// watches at the map, counter, observation rail and airlock without cutting
// through another member's sofa or changing server-side attendance.
const stops = [
  [0, 9.9, 3.14],
  [-11, 9.9, 1.57],
  [0, 9.9, 0],
  [0, 0, -1.57],
  [-12, 0, -1.57],
  [0, 0, 0],
  [0, -10, 0],
  [-10, -10, 0],
  [0, -10, 0],
  [10, -10, 0],
  [0, -10, 3.14],
  [0, 0, 1.57],
  [12, 0, 1.57],
  [0, 0, 3.14],
  [0, 9.9, 1.57],
  [10, 9.9, 0],
] as const;
export function dutyAt(index: number, time: number) {
  const clock = (time + index * 6.817) % (stops.length * 10);
  const i = Math.floor(clock / 10);
  const [x, z, yaw] = stops[i]!;
  const [a, b] = stops[(i + 1) % stops.length]!;
  const phase = clock % 10;
  const walk = Math.min(1, phase / 8);
  return {
    x: x + (a - x) * walk,
    z: z + (b - z) * walk,
    yaw: walk === 1 ? stops[(i + 1) % stops.length]![2] : Math.atan2(a - x, z - b),
    walking: walk < 1,
    ...(walk === 1 && yaw !== 0 && index % 2 === 1 && { gesture: 'salute' as const, gestureAge: phase - 8 }),
  };
}

type Art = readonly (ImageBitmap | null)[];
type DeckFrame = Pick<HomeFrame, 'city' | 'touch' | 'padMode' | 'use' | 'steady' | 'time'>;
type House = Pick<Union, 'name' | 'tag' | 'sigil' | 'ship'>;

/** The vessel's location rail with its Union in the hull socket. A roster refresh
 * should not remeasure the name or repaint the insignia on every frame. */
export class UnionHud {
  private readonly motion = new UiMotion();
  private card: { key: string; name: string; badge: OffscreenCanvas } | undefined;
  private width = 0;
  private height = 0;
  clear() {
    this.motion.clear();
    this.card = undefined;
  }
  private identity(ctx: Ink, house: House, panel: number) {
    const { sigil, name, tag } = house;
    const key = [name, tag, sigilKey(sigil), panel].join('|');
    if (this.card?.key === key) return this.card;
    const badge = new OffscreenCanvas(26, 26);
    patch(badge.getContext('2d')!, sigil, 0, 0, 26);
    ctx.save();
    const line = fitName(ctx, name.toUpperCase(), '11.5px ' + fontFamily.Space, panel - 53, unionSuffix(name, tag));
    ctx.restore();
    this.card = { key, name: line.text, badge };
    return this.card;
  }
  draw(
    ctx: Ink,
    w: number,
    h: number,
    frame: DeckFrame,
    house: House,
    signal: Signal,
    art: Art,
    action?: string,
    vendor?: UnionDeck['vendor'],
  ) {
    const hud = frame.city;
    if (!hud || !house.ship) return [];
    const { plate, width, scale } = courtStrip(hud.view);
    const ratio = w / width;
    const panel = Math.max(121, Math.min(171, Math.floor(plate.w / scale) + 8));
    const top = plate.y + plate.h / 2 - 18 * scale;
    const card = this.identity(ctx, house, panel);
    const planet = house.ship.planet.toUpperCase();
    const detail = planet + ' / UNION DECK';
    const avoid = [{ x: plate.x * ratio, y: top * ratio, w: panel * scale * ratio, h: 37 * scale * ratio }];
    const { motion } = this;
    if (w !== this.width || h !== this.height) {
      this.width = w;
      this.height = h;
      motion.clear();
    }
    motion.begin(frame.time, frame.steady);
    const part = hubParts(ctx, ratio, motion);
    part('section', -5, () => {
      ctx.translate(plate.x, top);
      ctx.scale(scale, scale);
      const location = detail.length * 6 <= panel - 51 ? detail : planet + ' / DECK';
      const pen = locationLabel(ctx, signal, panel, card.name, location, C.gold);
      gearPlate(pen, 0, 0, 36, 36, C.gold);
      ctx.drawImage(card.badge, 5, 5);
    });
    if (frame.use || !action) motion.forget('speak');
    if (action) {
      avoid.push(promptBounds(hud, w));
      motion.draw(
        ctx,
        'speak',
        () => {
          if (vendor) conversationPrompt(ctx, w, hud, frame, art, vendor, signal, unionTarget);
          else actionPrompt(ctx, w, hud, frame, action);
        },
        4,
      );
    }
    motion.end();
    return avoid;
  }
}

/** The map's lens over the deck while it is up. The commander's own figure goes once the lens is past its shoulder, as
 *  on the vessel's bridge. */
function behindChart({ cam, figure }: ReturnType<CommanderView['court']>, chart: HomeFrame['chart']) {
  if (!chart || !figure) return { cam: chart?.cam ?? cam, figure };
  const [x, , z] = chart.cam.eye;
  const [front, , side] = chart.cam.front;
  const ahead = (figure.x - x) * front + (figure.z - z) * side;
  return { cam: chart.cam, figure: ahead < 1.07 ? undefined : figure };
}

export class UnionRoom {
  private scene: Scene;
  private wing: Float32Array | undefined;
  private watch = -1;
  private manifest = '';
  private preview = new FittingPreview();
  private actors = new CourtActors(false);
  private plates = new CommanderPlates();
  private hud = new UnionHud();
  private deck: UnionDeck | undefined;
  private player = entrance();
  private seated: Seat | undefined;
  private previous: Union | undefined;
  private signature = '';
  private members: Person[] = [];
  private gesture: HomeFrame['gesture'];
  private began = 0;
  private readonly last = new Map<string, UnionPosition>();
  constructor(scene: Scene) {
    this.scene = scene;
  }
  reset() {
    this.hud.clear();
    this.preview.clear();
    this.wing = undefined;
    this.watch = -1;
    this.manifest = '';
    this.previous = this.deck = this.seated = this.gesture = undefined;
    this.player = entrance();
    this.signature = '';
    this.members = [];
    this.last.clear();
  }
  private update(view: UnionView, house: Union) {
    if (house === this.previous) return;
    if (this.previous?.tag !== house.tag) this.reset();
    this.previous = house;
    const aboard =
      view.formations.find((formation) => formation.tag === house.tag)?.aboard ??
      house.roster.filter((member) => member.aboard === house.tag);
    const manifest = JSON.stringify([
      house.ship!.planet,
      aboard.map((member) => [
        member.id,
        member.foundry,
        member.livery,
        member.equipped?.includes('insignia') && view.directory.find((entry) => entry.tag === member.tag)?.sigil,
      ]),
    ]);
    if (this.manifest !== manifest) {
      this.watch = -1;
      this.manifest = manifest;
    }
    this.members = aboard.filter((member) => member.id !== view.me.id).sort((a, b) => a.id.localeCompare(b.id));
    const live = new Set(this.members.map((member) => member.id));
    for (const id of this.last.keys()) if (!live.has(id)) this.last.delete(id);
    const key = JSON.stringify([house.ship, house.sigil]);
    if (key === this.signature) return;
    this.signature = key;
    const deck = buildUnionDeck(this.scene.city, house.ship!, house.sigil);
    const { player, seated } = deckArrival(deck, unionLink.returning(view.me.id, house.tag));
    this.player = player;
    this.seated = seated;
    this.deck = deck;
  }
  private others(frame: HomeFrame, deck: UnionDeck) {
    const positions = unionLink.positions();
    // Every viewer sees the same AI watches. Human arrivals wait at the
    // airlock for their first position and never inherit a bot's patrol.
    const clock = Date.now() / 1000;
    let crew = 0;
    return this.members.map((member, i) => {
      const motion = member.ai ? dutyAt(crew++, clock) : { ...entrance(), x: 1.04 * ((i % 11) - 5), walking: false };
      let current: UnionPosition & { walking: boolean } = motion;
      const goal = positions[member.id];
      const { blocks } = deck.city;
      if (!member.ai && goal && Math.abs(goal.x) < 15.5 && Math.abs(goal.z) < 12 && clear(blocks, goal.x, goal.z)) {
        const last = this.last.get(member.id) ?? goal;
        const stepX = goal.x - last.x,
          stepZ = goal.z - last.z;
        const distance = Math.hypot(stepX, stepZ);
        const k = distance > 0.02 ? Math.min(1, (frame.dt * 6.45) / distance) : 1;
        const x = last.x + k * stepX,
          z = last.z + k * stepZ;
        current = clear(blocks, x, z) ? { x, z, yaw: goal.yaw, walking: distance > 0.04 } : { ...goal, walking: false };
        this.last.set(member.id, current);
      }
      return {
        ...current,
        id: member.id,
        passenger: member.id,
        ai: member.ai,
        name: member.name,
        tag: member.tag,
        level: member.level ?? 1,
        look: member.look ?? { outfit: 1 + (i % 7) },
      };
    });
  }
  private stand(seat: Seat, deck: UnionDeck) {
    const point = standFrom(seat);
    if (clear(deck.city.blocks, point.x, point.z)) Object.assign(this.player, point);
    this.seated = undefined;
  }
  draw(target: GPUTexture, ctx: Ink, frame: HomeFrame, view: CommanderView, signal: Signal, art: Art) {
    const snapshot = unionLink.current(),
      house = aboard(snapshot);
    if (!house || !snapshot) {
      if (this.deck) this.reset();
      return false;
    }
    this.update(snapshot, house);
    const deck = this.deck!;
    const { time: t, steady } = frame,
      player = this.player;
    if (unionLink.draft && house.ship && snapshot.me.tag === house.tag) {
      const fit = this.preview.compose(deck, house.ship, house.sigil, unionLink.draft);
      this.scene.draw(target, t, fit.camera, -1, steady, '', 0.67, [], 0, [], fit.deck, fit.vertices);
      return true;
    }
    this.preview.clear();
    const { width: w, height: h } = target;
    frame.speech?.stop();
    const self = snapshot.me.id,
      others = this.others(frame, deck);
    if (this.seated && (frame.x || frame.z || frame.back)) this.stand(this.seated, deck);
    if (this.gesture && (t - this.began >= gestureDuration(this.gesture) || frame.x || frame.z))
      this.gesture = undefined;
    if (frame.gesture && !this.seated && !frame.x && !frame.z) {
      this.gesture = frame.gesture;
      this.began = t;
    }
    courtWalk(player, frame, deck.city.blocks, this.seated, view.third);
    const station = !this.seated ? deckStation(player, deck, house.tag !== snapshot.me.tag) : undefined;
    const seat = station ? undefined : courtSeat(player, this.seated, others, self, deck.sight, deck.seats);
    if (frame.use && !unionLink.active) {
      // The galaxy map's own route opens its table.
      if (station) {
        if (station.place !== 'map') unionLink.open(station.place);
      } else if (seat?.kind === 'seat' && clear(deck.city.blocks, seat.seat.x, seat.seat.z)) {
        this.seated = seat.seat;
        Object.assign(player, this.seated, { pitch: 0, bob: 0 });
        this.gesture = undefined;
      } else if (seat?.kind === 'stand' && this.seated) this.stand(this.seated, deck);
    }
    const walking = view.court(player, frame, this.seated, this.gesture, this.began, deck.city, deck.sight, w / h);
    const { chart } = frame;
    const { cam, figure } = behindChart(walking, chart);
    if (!chart) frame.walked?.({ player: { ...player }, cam, seated: !!this.seated });
    unionLink.stand(
      { x: player.x, z: player.z, yaw: walking.yaw },
      {
        yaw: player.yaw,
        pitch: player.pitch,
        ...(this.seated && { seat: this.seated.yaw }),
      },
    );
    const guests = this.actors.figures(
      others.map((pose) => passengerPose(pose, deck.seats)),
      self,
      t,
      cam.eye,
      cam,
      w / h,
      deck.sight,
      !!figure,
    );
    const cast = figure ? [figure, ...guests] : guests;
    const staff = {
      person: deck.vendor,
      pose: { x: -14.8, z: 0, yaw: Math.PI / 2, action: t % 9 < 3 ? 'read' : 'idle', age: t % 3 },
    };
    const watch = this.members.length + 2 > UNION_PLACES ? Math.floor(t / 45) : 0;
    if (watch !== this.watch) {
      this.wing = escorts(deck.city, snapshot, house, t * 1000, steady);
      this.watch = watch;
    }
    this.scene.draw(target, t, cam, -1, steady, '', 0.67, cast, 0, [staff], deck, this.wing, chart?.lift);
    const atMap = station?.place === 'map';
    const action = atMap ? undefined : (station?.name ?? seat?.name);
    if (chart && chart.readings <= 0) return true;
    ctx.save();
    ctx.globalAlpha = chart?.readings ?? 1;
    const avoid = this.hud.draw(
      ctx,
      w,
      h,
      frame,
      house,
      signal,
      art,
      action,
      station?.place === 'vendor' ? deck.vendor : undefined,
    );
    ctx.restore();
    if (chart) return true;
    if (atMap && frame.city) avoid.push(promptBounds(frame.city, w));
    this.plates.draw(
      ctx,
      w,
      h,
      cam,
      deck.sight,
      guests.map((guest) => guest.person),
      self,
      t,
      {
        ...(frame.safe && { safe: frame.safe }),
        touch: frame.touch,
        steady,
        avoid,
      },
    );
    return true;
  }
}
