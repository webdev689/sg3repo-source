// The player's Company aboard one vessel, its leader's. While the player stands on the deck they join the Company's
// room: the others who are aboard walk there too, and the deck flies the leader's name, colours and Foundry in place of
// the player's own. The deck they walk stays their own run's, the same in every vessel.
import { behindSeal, throughDoors, type Gaps } from '../mission/keel/pressureDoors.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import type { CourtFigure } from '../gpu/courtFigures.ts';
import type { View } from '../gpu/raumPath.ts';
import { type Camera, type Registry, deckBlocks } from '../mission/keel/keel.ts';
import { noTitle } from '../../../shared/crew/titles.ts';
import type { Profile } from '../mission/run.ts';
import type { MissionFile } from '../rules/mission.ts';
import { deckClearance } from '../mission/scene/cameraClearance.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { Dial } from '../net/channels.ts';
import { CourtLink } from '../net/courtLink.ts';
import type { SocialLink } from '../net/socialLink.ts';
import type { Flown } from '../net/wire.ts';
import type { Paused } from '../platform/messages.ts';
import { hullFor } from '../platform/unionWear.ts';
import { type SocialPlayer, type SocialSnapshot, soloRoster } from '../platform/social.ts';
import { BRIDGE_MOUTH } from '../platform/vessel.ts';
import { vesselName } from '../platform/vesselName.ts';
import { type CommanderPresence, CommanderPlates, viewOf } from './commanderPlates.ts';
import { CourtActors } from './courtActors.ts';
import type { Box } from './courtDirectory.ts';
import { courtRoster } from './courtRoster.ts';
import { PilotDeck } from './pilotDeck.ts';
import { assignedPilots, type Traffic } from './pilotTraffic.ts';

type Friends = Pick<SocialLink, 'ties' | 'read'>;

interface Place {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** Where orbit sets every commander down (`steps.rs`), and four places on the bridge in view ahead of it. */
export const LANDING = { x: 0, z: -6.15 };
const AHEAD = [
  [-1.2, -8.2],
  [1.2, -8.2],
  [-2.6, -9],
  [2.6, -9],
] as const;
/** How far from the landing a commander is seen where they stand, metres. */
const WALKED_OFF = 3;
/** How long after their last step a commander is still walking, milliseconds: past the gap between two ticks. */
const STRIDE_MS = 100;
/** How near another's head a wall may cut the way to it, metres: the sight's own width, and theirs. */
const BESIDE = 0.6;

/** Where player `number`, standing at `place`, is seen: ahead of the landing until they walk off it, so those who board
 *  together see each other, as no one is drawn in the very place the player stands. */
export function seenAt(place: Place, number: number): Place {
  const [x, z] = AHEAD[number % AHEAD.length]!;
  const still = Math.max(0, 1 - Math.hypot(place.x - LANDING.x, place.z - LANDING.z) / WALKED_OFF);
  return { x: place.x + (x - LANDING.x) * still, z: place.z + (z - LANDING.z) * still, yaw: place.yaw };
}

interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Whether no wall hides the head at `head` from `eye`. The bridge is open, its table lower than anyone's head, so only
 *  the way outside it is asked about. */
export function inSight(eye: Point, head: Point): boolean {
  const outside = (from: Point, toward: Point): Point => {
    if (from.z >= BRIDGE_MOUTH) return from;
    const part = (BRIDGE_MOUTH - from.z) / (toward.z - from.z);
    return { x: from.x + (toward.x - from.x) * part, y: from.y + (toward.y - from.y) * part, z: BRIDGE_MOUTH };
  };
  if (Math.max(eye.z, head.z) <= BRIDGE_MOUTH) return true;
  const [from, till] = [outside(eye, head), outside(head, eye)];
  const far = Math.hypot(till.x - from.x, till.y - from.y, till.z - from.z);
  return (1 - deckClearance(from, till, deckBlocks())) * far < BESIDE;
}

type Flight = Profile & Pick<Registry, 'unionSigil'>;
type Owner = ReturnType<CourtLink['commander']>;

/** Keep the visitor's alias for their own body. A guest never supplies the host's
 * markings, including while the leader or their wardrobe is unavailable. */
export const hosted = (profile: Profile, flown: Flown, owner?: Owner): Flight =>
  ({
    ...profile,
    unionSigil: owner?.tag ? (hullFor(owner.name, owner.tag) ?? null) : null,
    pledge: flown.pledge,
    planet: flown.planet,
    // A commander from before the vessels were named has no registry of their own to lay it over.
    intro: {
      ...(profile.intro ?? { commander: true }),
      ...{ vessel: flown.name, livery: flown.livery, modules: flown.modules, hangar: flown.hangar },
      interior: flown.interior,
    },
  }) as Flight;

export class DeckCompany {
  set glyph(id: number) {
    this.link.glyph = id;
  }
  private readonly link: CourtLink;
  private readonly clock: Clock;
  private readonly social: Friends;
  private readonly traffic: Traffic | undefined;
  private readonly visitors = new PilotDeck();
  private localPilots: readonly string[] = [];
  private readonly actors = new CourtActors(false);
  private readonly plates = new CommanderPlates();
  /** Who leads the Company whose vessel this is, null alone, and the vessel, kept while they go down to the city. */
  private leader: string | null = null;
  private flown: Flown | null = null;
  private owner: Owner;
  /** Where the player stands aboard with a Company, or null, whether they are on the deck, and when they last moved. */
  private stood: Place | null = null;
  private onDeck = false;
  private movedAt = -Infinity;
  /** The player was in the Company's room as of the last frame. */
  private joined = false;
  /** The vessel has been named to the player since they came aboard. */
  private named = false;
  /** The others as the last picture has them. */
  private seen: { readonly view: View; readonly figures: ReturnType<CourtActors['figures']> } | null = null;

  constructor(dial: Dial, clock: Clock, social: Friends, traffic?: Traffic) {
    this.traffic = traffic;
    [this.link, this.clock, this.social] = [new CourtLink(dial, clock), clock, social];
  }

  /** Each frame: where the commander stands on the deck and as whom, `still` behind a menu; `place` null off it. */
  frame(place: Place | null, who: Pick<MissionFile, 'look' | 'title'>, still: boolean, busy = false): void {
    // The sensor snapshot belongs to one frame, even if a chart or a menu skipped its draw.
    this.sensed = undefined;
    const company = this.social.ties?.company ?? null;
    const leader = company && (company.leader ?? '');
    if (!place || leader !== this.leader) {
      this.seen = null;
      this.localPilots = [];
      this.visitors.reset();
    }
    if (leader !== this.leader) {
      this.link.leave();
      this.owner = undefined;
      [this.leader, this.flown, this.named] = [leader, null, false];
    }
    const before = this.stood;
    this.onDeck = place !== null;
    this.stood = leader === null ? null : place;
    if (!this.stood) {
      if (before) this.link.leave();
      [this.named, this.joined] = [false, false];
      return;
    }
    const now = this.clock.now();
    if (before && (before.x !== this.stood.x || before.z !== this.stood.z)) this.movedAt = now;
    const walking = now - this.movedAt < STRIDE_MS;
    this.link.stands({
      ...seenAt(this.stood, Number(this.link.selfId)),
      walking,
      look: who.look,
      title: who.title ?? noTitle,
    });
    this.link.frame(still || busy, busy);
    this.flown = this.link.vessel ?? this.flown;
    // The leader may go down first: the hull keeps the mark of the one it flew for.
    if (leader) this.owner = this.link.commander(leader) ?? this.owner;
    // The room let the player go, or the link dropped: whether they are still in the Company is read now, as its
    // vessel is theirs to see only while they are.
    if (this.joined && !this.link.selfId) this.social.read();
    this.joined = !!this.link.selfId;
  }

  /** The time others walk by, seconds: the page's, as in the city, so they do where the player's view is steadied. */
  private get seconds(): number {
    return this.clock.now() / 1000;
  }

  networkBack(): void {
    this.link.networkBack();
  }

  /** The leader's vessel, where the player is aboard one not their own. */
  private get host(): Flown | null {
    return this.stood && this.leader !== this.social.ties?.username ? this.flown : null;
  }

  /** The player is in a Company, and so aboard its leader's vessel. */
  get gathered(): boolean {
    return this.leader !== null;
  }

  /** The player leads their Company. */
  get leads(): boolean {
    return this.leader !== null && this.leader === this.social.ties?.username;
  }

  /** The player is aboard a vessel not their own. */
  get guest(): boolean {
    return this.host !== null;
  }

  /** `profile` with the vessel the commander is aboard for its own. */
  fly(profile: Profile): Flight {
    return this.host ? hosted(profile, this.host, this.owner) : profile;
  }

  /** `profile` with the vessel the commander went down to a mission from for its own. */
  below(profile: Profile): Flight {
    const guest = this.leader !== null && this.leader !== this.social.ties?.username;
    return guest && this.flown ? hosted(profile, this.flown, this.owner) : profile;
  }

  /** The pause menu opened on the deck, naming the vessel they are aboard. */
  over(menu: Paused): Paused {
    return this.host ? { ...menu, vesselName: this.name(this.host) } : menu;
  }

  /** Whose vessel this is, in words, once each time the player comes aboard one not their own. */
  arrival(): string | null {
    const host = this.host;
    if (!host || this.named) return null;
    this.named = true;
    return `Aboard ${this.leader}’s vessel, ${this.name(host)}.`;
  }

  private readonly name = (flown: Flown): string => vesselName({ vessel: flown.name });

  /** Whose vessel is the player's to go back to: their Company's leader's, or '' for their own. */
  get flies(): string {
    return this.leader ?? '';
  }

  /** Whose vessel the player is on the deck of, or null off it. */
  get aboardOf(): string | null {
    return this.onDeck ? this.flies : null;
  }

  /** Who is aboard, for the menu open over the deck, and in `others`, the vessels round the planet: the player alone in
   *  no Company; null off it. */
  roster(
    profile: Profile | null,
    others: readonly SocialPlayer[] = [],
    orbitPilots: readonly string[] = [],
  ): SocialSnapshot | null {
    if (!this.onDeck || !profile) return null;
    // Social reads before the door sensors and draw. All three need the same seats this frame,
    // particularly on the first frame after a real member joins.
    if (this.traffic) this.sensed ??= this.occupants();
    const flown = this.fly(profile);
    const where = others.length || orbitPilots.length ? flown.planet : vesselName(flown.intro);
    const here = this.stood
      ? courtRoster(profile.alias, this.link, 'orbit', where)
      : soloRoster(profile.alias, 'orbit', where);
    return { ...here, game: [...here.game, ...others], localPilots: [...this.localPilots, ...orbitPilots] };
  }

  private sensed: ReturnType<CourtLink['roster']> | undefined;

  private occupants() {
    const people = this.stood ? this.link.roster() : [];
    const friends = this.social.ties?.company?.members.length ?? 0;
    const aboard = this.visitors.occupants(this.onDeck ? this.traffic?.() : undefined, people, friends);
    this.localPilots = assignedPilots(aboard);
    return aboard;
  }

  /** Include a commander approaching from behind the camera in both doorway sensors. */
  onWatch() {
    this.sensed ??= this.occupants();
    return this.sensed.filter((person) => person.id !== this.link.selfId);
  }

  /** The others as the camera sees them, for the deck to draw. */
  readonly aboard = (camera: Camera, aspect: number, gaps?: Gaps): readonly CourtFigure[] => {
    const roster = this.sensed ?? this.occupants();
    const people = gaps ? roster.filter((person) => !behindSeal(camera, person, gaps)) : roster;
    this.sensed = undefined;
    const view = viewOf(camera);
    const figures = this.actors.figures(people, this.link.selfId, this.seconds, view.eye, view, aspect);
    this.seen = { view, figures };
    return figures;
  };

  /** Names over the others in the last picture, those no wall hides, and those `outside` has from its eye, all clear of
   *  `avoid`. */
  names(
    ctx: OffscreenCanvasRenderingContext2D,
    screen: Screen,
    touch: boolean,
    avoid: readonly Box[] = [],
    outside: (eye: View['eye']) => readonly CommanderPresence[] = () => [],
    steady = false,
    gaps?: Gaps,
  ): void {
    if (!this.onDeck || !this.seen) return;
    const { view, figures } = this.seen;
    const [x, y, z] = view.eye;
    const clear = figures.filter(
      (figure) =>
        (!gaps || throughDoors({ x, z }, figure, gaps)) && inSight({ x, y, z }, { x: figure.x, y: 1.6, z: figure.z }),
    );
    const people = [...clear.map(({ person }) => person), ...outside(view.eye)];
    this.plates.draw(ctx, screen.width, screen.height, view, [], people, this.link.selfId, this.seconds, {
      safe: screen.safe,
      touch,
      steady,
      avoid,
    });
  }
}
