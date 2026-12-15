// What the testspace keeps of the fight between the flight's ticks, and how it draws it: when each gun last fired, how
// long each jet has burned and how long since each stopped, for the ship's layers; each missile's trail; each hit's
// effect playing out where it struck. The bolts are short lines of ember light, the phaser's beam a band of photon
// light from the lens, a missile its motor's flare and a trail of smoke behind it; the effects and the drones the
// forge's free frames, faced to the camera and laid at the size their distance gives.
import type { Rgb } from '../forge/palette.ts';
import type { ShipsIndex } from '../forge/ships.ts';
import { LENS } from '../../../generated/messages/ts/flightLayout.ts';
import type { Bolt, Craft, Drone, Hit, Missile } from '../rules/flight.ts';
import { type Chase, rotate, type Vec3 } from './chase.ts';
import type { Flat } from './flat.ts';
import { addSprite, crispScale } from './paint.ts';
import type { Showing } from './shipLayers.ts';

/** Seconds an effect's frame shows; a bolt's length, metres; a missile's trail's points, kept a tick apart; how far a
 *  missile may move in a tick and keep its trail, metres. */
const EFFECT_FRAME = 1 / 15;
const BOLT_LENGTH = 4;
const TRAIL_POINTS = 28;
const TRAIL_REACH = 12;
/** The beam's width, metres, outside and at its core. */
const BEAM_OUTER = 0.36;
const BEAM_CORE = 0.12;
/** The drones' lamp blinks this often, a second; a missile's flare flickers this often, as the plumes do. */
const BLINK_HZ = 1.5;
const FLARE_HZ = 12;

/** The forge's free effect each kind of hit plays. */
const EFFECT_OF = { spark: 'spark', blast: 'blast', down: 'blast', burn: 'burn' } as const;

/** The palette's colours the fight is drawn in, each bright to dim where it is a list. */
export interface Inks {
  readonly bolt: readonly [Rgb, Rgb];
  readonly beam: readonly [Rgb, Rgb];
  readonly smoke: readonly Rgb[];
}

interface Playing {
  readonly effect: string;
  readonly place: Vec3;
  readonly start: number;
}

export class Shots {
  private seconds = 0;
  private lastWait = 0;
  private fired = { left: Infinity, right: Infinity };
  private readonly jets = new Map<string, number>();
  private readonly jetsOut = new Map<string, number>();
  private trails: Vec3[][] = [];
  private playing: Playing[] = [];

  /** Takes a tick of the flight, `seconds` after the last: `craft` as it is now, and the hits it made. */
  ticked(craft: Craft, missiles: readonly Missile[], hits: readonly Hit[], seconds: number): void {
    this.seconds += seconds;
    this.fired = { left: this.fired.left + seconds, right: this.fired.right + seconds };
    // A gun's wait starts again as it fires, and the next to fire is then the other.
    if (craft.gunWait > this.lastWait) this.fired[craft.nextGun === 'left' ? 'right' : 'left'] = 0;
    this.lastWait = craft.gunWait;
    for (const [jet, since] of this.jetsOut) this.jetsOut.set(jet, since + seconds);
    for (const jet of [...this.jets.keys()]) {
      if (craft.jets.includes(jet as never)) continue;
      this.jets.delete(jet);
      this.jetsOut.set(jet, 0);
    }
    for (const jet of craft.jets) {
      this.jetsOut.delete(jet);
      this.jets.set(jet, (this.jets.get(jet) ?? -seconds) + seconds);
    }
    const kept = this.trails;
    this.trails = missiles.map((missile) => {
      const near = kept.findIndex((trail) => {
        const last = trail[trail.length - 1];
        return last && Math.hypot(...last.map((part, index) => part - (missile.place[index] ?? 0))) < TRAIL_REACH;
      });
      const trail = near >= 0 ? (kept.splice(near, 1)[0] ?? []) : [];
      return [...trail, missile.place].slice(-TRAIL_POINTS);
    });
    for (const hit of hits)
      this.playing.push({
        effect: EFFECT_OF[hit.kind as keyof typeof EFFECT_OF] ?? 'spark',
        place: hit.place,
        start: this.seconds,
      });
  }

  /** What the ship's layers need of the fight, `since` seconds after the last tick. */
  showing(since: number): Showing {
    return {
      seconds: this.seconds + since,
      jetSeconds: this.jets,
      jetsOut: this.jetsOut,
      fired: { left: this.fired.left + since, right: this.fired.right + since },
    };
  }

  /** Draws the bolts, the beam, the missiles and the hits' effects, and the drones, onto `flat` and `sprites`. */
  draw(
    flat: Flat,
    sprites: number[],
    chase: Chase,
    index: ShipsIndex | null,
    world: { craft: Craft; bolts: readonly Bolt[]; missiles: readonly Missile[]; drones: readonly Drone[] },
    inks: Inks,
  ): void {
    for (const bolt of world.bolts) {
      const speed = Math.hypot(...bolt.velocity) || 1;
      const back = (metres: number): Vec3 =>
        bolt.place.map((part, index) => part - ((bolt.velocity[index] ?? 0) / speed) * metres) as unknown as Vec3;
      const [head, middle, tail] = [bolt.place, back(BOLT_LENGTH / 2), back(BOLT_LENGTH)].map((point) =>
        chase.seen(point),
      );
      if (!head || !middle || !tail || tail.depth < 1) continue;
      flat.line([head.x, head.y, head.depth], [middle.x, middle.y, middle.depth], inks.bolt[0]);
      flat.line([middle.x, middle.y, middle.depth], [tail.x, tail.y, tail.depth], inks.bolt[1]);
      // A bolt flying straight away shortens to nothing on the view: its head still shows.
      flat.points.add(head.x, head.y, head.depth, inks.bolt[0]);
    }
    const { craft } = world;
    if (craft.beam > 0) {
      const from = add(craft.place, rotate(craft.turn, [LENS[0] ?? 0, LENS[1] ?? 0, LENS[2] ?? 0]));
      const to = add(from, rotate(craft.turn, [0, craft.beam, 0]));
      const [start, end] = [chase.seen(from), chase.seen(to)];
      if (start.depth > 1 && end.depth > 1) {
        const width = (metres: number) => metres * chase.scaleAt(start.depth);
        flat.band([start.x, start.y, start.depth], [end.x, end.y, end.depth], width(BEAM_OUTER), inks.beam[1]);
        flat.line([start.x, start.y, start.depth - 0.01], [end.x, end.y, end.depth - 0.01], inks.beam[0]);
        if (width(BEAM_CORE) > 1.5)
          flat.band(
            [start.x, start.y, start.depth - 0.01],
            [end.x, end.y, end.depth - 0.01],
            width(BEAM_CORE),
            inks.beam[0],
          );
      }
    }
    this.trails.forEach((kept, slot) => {
      // The trail runs on to the missile as it is drawn, between ticks.
      const head = world.missiles[slot];
      const trail = head ? [...kept, head.place] : kept;
      for (let point = 1; point < trail.length; point++) {
        const [one, other] = [chase.seen(trail[point - 1] ?? [0, 0, 0]), chase.seen(trail[point] ?? [0, 0, 0])];
        if (one.depth < 1 || other.depth < 1) continue;
        const age = (trail.length - point) / TRAIL_POINTS;
        const ink = inks.smoke[Math.min(inks.smoke.length - 1, Math.floor(age * inks.smoke.length))] ?? [0, 0, 0];
        flat.line([one.x, one.y, one.depth], [other.x, other.y, other.depth], ink);
      }
    });
    // Without the sheets no effect is drawn, and none is kept to be.
    if (!index) return void (this.playing = []);
    const free = (effect: string, frame: number, place: Vec3) => {
      const cell = index.effects[effect]?.[frame];
      const seen = chase.seen(place);
      if (!cell || seen.depth < 1) return;
      addSprite(sprites, cell, seen.x, seen.y, seen.depth, crispScale(chase.scaleAt(seen.depth), index.pxPerM), false);
    };
    for (const missile of world.missiles) free('flare', Math.floor(this.seconds * FLARE_HZ) % 2, missile.place);
    const blink = Math.floor(this.seconds * BLINK_HZ * 2) % 2;
    for (const drone of world.drones) if (drone.live) free('drone', blink, drone.place);
    this.playing = this.playing.filter((play) => {
      const frame = Math.floor((this.seconds - play.start) / EFFECT_FRAME);
      const frames = index.effects[play.effect]?.length ?? 0;
      if (frame >= frames) return false;
      free(play.effect, frame, play.place);
      return true;
    });
  }
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
