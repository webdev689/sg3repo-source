// Company pings are readbacks from the current mission room. Orbit contacts use the bridge's
// occupied places and flight progress. Neither is a command, a mission pin or a travel order.
import { BEACON_GAP, destinationOf, type Mustered, type Rally } from '../../../shared/rooms/rally.ts';
import { ORBIT_PLACES } from '../../../shared/rooms/roomNames.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { Campaign, ChartState, Paint, World } from './conquestTypes.ts';
import { distanceScale } from './orbitFlight.ts';

type Report = Pick<Rally, 'player'> & { readonly commanders: readonly Pick<Mustered, 'player' | 'beacon'>[] };
type Contacts = ReadonlyMap<number, { readonly arrived: number; readonly leaving: boolean }>;
type Cue = Extract<ScoreCommand, { kind: 'fx' }>;
const empty: Contacts = new Map();
/** Milliseconds between two pings: a little over the room's own gap, which it counts in ticks. */
const PING_GAP = BEACON_GAP * 1000 + 100;
const { sin, cos, min, max, PI } = Math;
const ink = (tone: string, strength: number) =>
  tone +
  Math.round(255 * max(0, min(strength, 1)))
    .toString(16)
    .padStart(2, '0');

export class ChartSignals {
  private readonly play: (cue: Cue) => void;
  private readonly send: (destination: string) => boolean;
  private now = 0;
  private lastPing = -Infinity;
  private lastSound = -Infinity;
  private lastWorld = '';
  private lastRequest = '';
  private report: Report | undefined;
  contacts: Contacts = empty;
  steady = false;

  constructor(play: (cue: Cue) => void, send: (destination: string) => boolean) {
    this.play = play;
    this.send = send;
  }

  reset() {
    this.lastWorld = this.lastRequest = '';
    this.lastSound = this.lastPing = -Infinity;
    this.contacts = empty;
    this.report = undefined;
  }

  update(now: number, report: Report | null | undefined, ships: Contacts, steady: boolean) {
    this.now = now;
    this.steady = steady;
    this.contacts = ships;
    this.report =
      report && report.commanders.length > 1 && report.commanders.some((entry) => entry.player === report.player)
        ? report
        : undefined;
    if (!this.report) this.lastRequest = '';
  }

  /** A change of target makes one quiet, spatialised pulse. Camera drift, repainting and
   * the initial opening are silent, even when several scale changes happen together. */
  focus(id: string, pan: number) {
    if (this.lastWorld === id || !Number.isFinite(pan)) return;
    const first = !this.lastWorld;
    this.lastWorld = id;
    if (first || this.now - this.lastSound < 105) return;
    this.lastSound = this.now;
    this.play({ kind: 'fx', voice: 'menu.move', pan: max(-0.76, min(0.76, pan * 0.93)), gain: 0.48, rate: 0.88 });
  }

  get canMark() {
    return !!this.report;
  }

  mark(world: string, site?: string) {
    if (!this.report || this.now - this.lastPing < PING_GAP) return false;
    const target = site && site.startsWith(world + '/') && destinationOf(site) ? site : world;
    if (!destinationOf(target) || !this.send(target)) return false;
    this.lastPing = this.now;
    this.lastRequest = target;
    return true;
  }

  /** Confirmation comes only from the room. Older rooms ignore this extension. */
  sent(_time: number) {
    const row = this.report;
    return !!(
      row &&
      this.lastRequest &&
      this.now - this.lastPing < PING_GAP &&
      row.commanders.some((who) => who.player === row.player && who.beacon === this.lastRequest)
    );
  }

  /** The first other commander's destination in room order, for the bearing at the edge of the
   * chart. Resolve against this client's catalogue, so a stale place never opens the wrong world. */
  incoming(data: Campaign): { label: string; world: World; site?: number } | undefined {
    const room = this.report;
    if (!room) return;
    for (const { player, beacon } of room.commanders) {
      if (player === room.player || !beacon) continue;
      const [id] = beacon.split('/');
      const world = data.worlds.find((entry) => entry.id === id);
      if (!world) continue;
      const label = 'Ping · ' + world.name;
      if (beacon === id) return { label, world };
      const site = world.regions.findIndex((entry) => entry.id === beacon);
      if (site >= 0) return { label, world, site };
    }
    return undefined;
  }

  /** A site ping remains visible on its parent world at every wider scale. */
  match(id: string, site = false) {
    if (!this.report) return;
    for (const { player, beacon } of this.report.commanders) {
      if (!beacon || !(beacon === id || (!site && beacon.startsWith(id + '/')))) continue;
      return player === this.report.player ? '#d0b0ff' : '#ffa1f1';
    }
    return;
  }
}

function corners(paint: Paint, x: number, y: number, reach: number, tone: string, time: number) {
  // Hollow brackets leave battle icons, terrain and the selected planet visible.
  const bright = 0.82 + 0.17 * sin(time * 3.6);
  const size = min(7, max(3, reach * 0.48));
  const offset = reach * 0.8;
  for (const side of [-1, 1])
    for (const up of [-1, 1]) {
      const left = x + side * offset;
      const top = y + up * offset;
      paint.glow(left, top, size * 1.5, ink(tone, 0.35 * bright));
      paint.line(left, top, left - side * size, top, ink(tone, bright), 1.8);
      paint.line(left, top, left, top - up * size, ink(tone, bright), 1.8);
    }
}

export function siteSignal(paint: Paint, state: ChartState, region: string, x: number, y: number) {
  if (!state.signals || state.cinematic || state.course) return;
  const tone = state.signals.match(region, true);
  if (tone) corners(paint, x, y, 15, tone, state.signals.steady ? 0 : state.time);
}

export function drawSignals(paint: Paint, state: ChartState, world: World, x: number, y: number, radius: number) {
  const feed = state.signals;
  if (!feed || state.cinematic || state.course || !(radius > 0)) return;
  const time = feed.steady ? 0 : state.time;
  const tone = feed.match(world.id);
  if (tone) corners(paint, x, y, max(7, radius + 2), tone, time);
  if (world.id !== state.at?.id || !feed.contacts.size) return;
  const reach = max(9, radius + (state.level === 3 ? 18 : 5));
  const size = min(13, max(2, reach * 0.23), (4 * reach) / feed.contacts.size);
  for (const [place, { arrived, leaving }] of feed.contacts) {
    const progress = feed.steady ? Number(!leaving) : arrived;
    if (progress <= 0) continue;
    // Permute the fifty places to spread neighbouring berths evenly. Formations stay
    // stable when a new contact appears. Reuse the bridge flight's cubic approach.
    const angle = (((place * 19) % ORBIT_PLACES) * 2 * PI) / ORBIT_PLACES + time * 0.078;
    const far = (distanceScale(progress) - 1) * min(4, reach * 0.065);
    const track = reach + far;
    const left = x + cos(angle) * track,
      top = y + sin(angle) * track;
    const color = ink('#a2f5f2', 0.9 * progress);
    const tail = min(13, size * 0.8 + far * 0.6);
    const direction = leaving ? 1 : -1;
    paint.line(
      left,
      top,
      left + sin(angle) * tail - cos(angle) * far * 0.45 * direction,
      top - cos(angle) * tail - sin(angle) * far * 0.45 * direction,
      ink('#78e7fc', progress * 0.45),
      1.1,
    );
    if (size < 5) {
      paint.circle(left, top, max(0.7, size * 0.33), color);
    } else {
      paint.glow(left, top, size * 1.2, ink('#43d4e9', progress * 0.36));
      paint.image('icon-ship', left, top, size, size, color, angle + PI);
    }
  }
}
