import { dressedLook } from '../../../shared/union/uniform.ts';
// An ambient watch is local to the commander, just like the crew console. The visited vessel supplies the
// fittings. People in the Company's room always keep their own layers, names and movement.
import { crewOwner } from '../../../shared/crew/crewOwner.ts';
import { fieldLook } from '../../../shared/crew/portrait.ts';
import { courtFrustum, type CourtFigure } from '../gpu/courtFigures.ts';
import type { Person } from '../gpu/raumData.ts';
import { rig } from '../mission/crew/atlas.ts';
import { frameOf, scale } from '../mission/crew/native.ts';
import { consolePose } from '../mission/crew/wristPose.ts';
import type { Aboard } from '../mission/keel/keel.ts';
import type { Camera } from '../mission/render/g.ts';
import { behindSeal, pressureMotors, throughDoors, type Gaps } from '../mission/keel/pressureDoors.ts';
import { deckWatch, type WatchPost } from '../mission/keel/watch.ts';
import { basis, project } from '../mission/render/geometry.ts';
import { drawCaption } from '../mission/scene/dialogueHud.ts';
import type { Screen } from '../mission/scene/screen.ts';
import type { WatchMember } from '../platform/deckRoster.ts';
import type { Shell } from './shell.ts';
import { commandDeck } from './vesselAccess.ts';
import type { Platform, Sound } from '../platform/platform.ts';
import { viewOf } from './commanderPlates.ts';
import { actorCard, courtFacing } from './courtActors.ts';
import { type DeckCompany, inSight } from './deckCompany.ts';
import { CourtSpeech } from './homeSpeech.ts';

type Player = { x: number; z: number; yaw: number };
type Company = Pick<DeckCompany, 'aboard'> & { onWatch(): readonly { x: number; z: number }[] };
const empty: readonly WatchMember[] = [];
const height = { bays: 32.5, bridge: 34, drives: 34 };

function recruit(member: WatchMember) {
  const { seed, faction, call, id } = member;
  const look = dressedLook(fieldLook(seed, faction), member.uniform);
  const person: Person & { seed: number } = {
    ...{ id: 'watch/' + id, seed, name: call, outfit: look.outfit },
    ...{ lines: [], role: '', track: [] },
  };
  let card: ReturnType<typeof actorCard> | undefined;
  return {
    member,
    person,
    show(post: WatchPost, facing: number): CourtFigure {
      card ??= actorCard();
      const { x, z, action, age, distance, station } = post;
      const clip = action === 'work' ? 'idle' : action;
      const stride = rig.timing.walk;
      const time =
        distance === undefined ? age : (distance * stride.frames * stride.ms) / (1000 * scale * stride.travelPx!);
      const frame = frameOf(rig, clip, time);
      const sample = Math.floor((post.consoleTime ?? age) * 10);
      const working = station && {
        key: station + sample,
        pose: () => consolePose(rig.bones.idle[frame]![facing]!, facing, sample / 10, height[station]),
      };
      return { id: person.id, x, z, ...card(look, facing, clip, frame, working, member.uniform?.sigil) };
    },
  };
}

export class DeckLife {
  private readonly sound: Pick<Sound, 'score'>;
  private readonly company: Company | null;
  private readonly speech: CourtSpeech;
  private motors = pressureMotors();
  private crew: ReturnType<typeof recruit>[] = [];
  fit: readonly WatchMember[] = empty;
  private read: readonly WatchMember[] | null = null;
  private readAt = 0;
  private nextFit = Infinity;
  private previous: number | undefined;
  private posts: readonly WatchPost[] = [];
  private speaker: WatchPost | undefined;
  gaps: Gaps = [0, 0];

  constructor(sound: Pick<Sound, 'score'>, company: Company | null = null) {
    this.company = company;
    this.sound = sound;
    this.speech = new CourtSpeech((command) => sound.score(command));
  }

  leave() {
    if (this.previous === undefined) return;
    this.speech.stop();
    this.motors = pressureMotors();
    this.gaps = [0, 0];
    this.previous = this.speaker = undefined;
    this.read = null;
    this.crew = [];
    this.fit = empty;
    this.posts = [];
  }

  /** Keep workers at their posts as a recovering member comes back. Only a new or changed record needs a new rig. */
  private muster(members: readonly WatchMember[], now: number) {
    if (members !== this.read) {
      this.read = members;
      this.readAt = now;
    } else if (now < this.nextFit) return;
    this.nextFit = Infinity;
    const onDuty = new Map<string, WatchMember>();
    for (const person of members) {
      const ready = this.readAt + person.wait;
      if (ready <= now) onDuty.set(person.id, person);
      else this.nextFit = Math.min(this.nextFit, ready);
    }
    this.crew = this.crew.flatMap((actor) => {
      const { member } = actor;
      const fresh = onDuty.get(member.id);
      if (!fresh) return [];
      onDuty.delete(member.id);
      if (
        fresh.seed === member.seed &&
        fresh.faction === member.faction &&
        fresh.call === member.call &&
        JSON.stringify(fresh.uniform) === JSON.stringify(member.uniform)
      )
        return [actor];
      // A change of clothes replaces just that actor, keeping the watch and speaking order.
      return [recruit(fresh)];
    });
    for (const member of onDuty.values()) this.crew.push(recruit(member));
    this.fit = this.crew.map(({ member }) => member);
  }

  /** Only an active command deck can request recruits. A scripted visit has no watch. */
  follow(
    shell: Shell,
    platform: Pick<Platform, 'deckRoster'>,
    slot: number,
    ship: { intro?: { modules?: number } } | undefined,
    quiet: boolean,
    now: number,
  ): Aboard | undefined {
    const deck = ship && commandDeck(shell.run);
    const owner = deck && crewOwner(deck.profile);
    const members = platform.deckRoster(owner?.alias ?? null, slot, shell.localCrew);
    // The next scene may already have taken the shared voice channel during this tick.
    if (shell.speaking) this.speech.displaced();
    if (!deck) {
      this.leave();
      return undefined;
    }
    const { note, p, t } = deck;
    const busy =
      quiet || shell.speaking || shell.paused || !!shell.route || !!(note && t >= note.born - 1e-6 && t < note.end);
    const eye = { x: p.x, z: p.z, yaw: shell.facing()?.yaw ?? p.yaw };
    // The roster has one faction. Always match the player's file, even on a Company leader's ship.
    const duty = owner && members[0]?.faction === owner.faction ? members : empty;
    this.step(duty, ship?.intro?.modules ?? 0, deck.age, eye, busy, now);
    return this.aboard;
  }

  /** Everyone operates the doors before culling. Deck seconds drive poses, real milliseconds drive recovery. */
  step(members: readonly WatchMember[], fitted: number, t: number, player: Player, quiet: boolean, now: number) {
    this.muster(members, now);
    const dt = Math.max(0, t - (this.previous ?? t));
    this.previous = t;
    this.posts = deckWatch(this.crew.length, fitted, t);
    const people = [player, ...this.posts, ...(this.company?.onWatch() ?? [])];
    this.gaps = this.motors(dt, people, (z, opening) => {
      const distance = Math.hypot(player.x, player.z - z);
      if (quiet || distance >= 9) return;
      this.sound.score({ kind: 'fx', voice: 'gate', pan: 0, at: [0, z], gain: 0.34, rate: opening ? 1.12 : 0.92 });
    });
    this.speaker = undefined;
    const listeners = this.posts.map((post) => {
      const { person } = this.crew[post.index]!;
      const near =
        !quiet &&
        post.line &&
        Math.hypot(post.x - player.x, post.z - player.z) < 9 &&
        throughDoors(player, post, this.gaps) &&
        inSight({ ...player, y: 1.6 }, { ...post, y: 1.6 });
      if (near) this.speaker = post;
      person.lines[0] = post.line ?? '';
      // A door that opens during a turn still lets the voice in, so its age stays here.
      const { x, z, action } = post;
      return { person, pose: { x, z, action }, muffled: !near };
    });
    this.speech.follow(listeners, player, t);
  }

  readonly aboard: Aboard = (cam, aspect) => {
    const figures: CourtFigure[] = [...(this.company?.aboard(cam, aspect, this.gaps) ?? [])];
    if (rig && this.posts.length) {
      const view = viewOf(cam);
      const visible = courtFrustum(view, aspect);
      for (const post of this.posts) {
        const { x, z, index, yaw } = post;
        if (behindSeal(cam, post, this.gaps)) continue;
        if (Math.hypot(x - cam.x, z - cam.z) < 0.55 || !visible(x, 1, z, 0.735, 0.98, true)) continue;
        figures.push(this.crew[index]!.show(post, courtFacing(yaw, x, z, view.eye)));
      }
    }
    return { figures, gaps: this.gaps };
  };

  /** A short overhead caption on the same surface used by in-person conversation. */
  caption(ctx: OffscreenCanvasRenderingContext2D, screen: Screen, cam: Camera, large = false) {
    const speaker = this.speaker;
    if (!speaker?.line || !throughDoors(cam, speaker, this.gaps) || !inSight(cam, { ...speaker, y: 1.6 })) return;
    const {
      width,
      height,
      safe: [top, right, bottom, left],
    } = screen;
    const { x, y, depth } = project(cam, basis(cam), speaker.x, 1.98, speaker.z, width, height);
    if (depth < 0.6 || x < left || x > width - right || y < top + (large ? 56 : 48) || y > height - bottom - 65) return;
    const name = this.crew[speaker.index]!.member.call;
    drawCaption(
      ctx,
      {
        left: left + 10,
        right: width - right - 10,
        center: x,
        anchor: y - 5,
        above: true,
        size: large ? 15.5 : 13,
        compact: true,
      },
      { name, line: speaker.line },
    );
  }
}
