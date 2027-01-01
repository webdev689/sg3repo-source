import { unionName } from '../platform/unionTags.ts';
// Active mission calls use deployed crew, not account chat text or the world's hidden enemy list.
// Every response is local. The room remains the sole source of orders, movement and shot results.
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import { CommandAir, airRequests, type AirAction, type AirPeer } from '../../../shared/commandAir.ts';
import { onOperation } from '../rules/mission.ts';
import { fieldStyleOf, validPilot, type Watch } from '../../../shared/commanders.ts';
import { missionOf } from '../mission/activeMission.ts';
import type { Performed } from '../mission/dialogue.ts';
import type { FieldRun } from './menuState.ts';
import type { SocialLink } from '../net/socialLink.ts';
import type { ChatDesk } from './chatDesk.ts';
import type { Squadmate } from '../rules/squad.ts';

type Speaker = AirPeer & { slot: number; seed: number };
type Playback = { note: Performed; say: string };
const directions = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

// engage() in squad/arms.rs sets organic only for a landed shot. A trace ending
// on a wall, a previous owner's shot or a target mark cannot tell us about a hit.
function bearing(mate: Squadmate, previous: number, t: number) {
  const { trace, p } = mate;
  if (
    !trace?.impact ||
    !trace.organic ||
    trace.born <= previous ||
    trace.born > t ||
    t - trace.born > 0.25 ||
    mate.aboard !== undefined
  )
    return;
  const across = trace.x - p.x,
    ahead = p.z - trace.z;
  if (!(Math.hypot(across, ahead) >= 1)) return;
  return directions[(Math.round((Math.atan2(across, ahead) * 4) / Math.PI) + 8) % 8];
}

function connect(
  run: FieldRun,
  watch: Watch | undefined,
  allowed: (pilot: string) => boolean,
  previous: number,
): Speaker[] {
  const { squad, company, p, members, t } = run;
  if (
    !watch?.radio ||
    !watch.deployed?.length ||
    !company?.airRoster ||
    company.borrowed ||
    !company.relief?.length ||
    !squad ||
    squad.out ||
    squad.fall ||
    !members ||
    !p ||
    !(p.hp > 0)
  )
    return [];
  const peers: Speaker[] = [];
  for (const mate of squad.mates) {
    const { slot, seat, p: body } = mate;
    if (
      !body ||
      slot === squad.me ||
      !company.relief.includes(slot) ||
      mate.restricted ||
      mate.out ||
      mate.fall ||
      !(body.hp > 0 && body.most >= body.hp)
    )
      continue;
    const row = company.airRoster[slot];
    const soldier = members[slot];
    if (!row || !soldier || !validPilot(row.id)) continue;
    // A private pilot is a regular squadmate without a seat. Public reinforcement
    // seats may change hands. Recheck the current room label even on frozen ticks.
    if (row.reserve) {
      if (
        seat === undefined ||
        seat === company.seat ||
        company.owners[slot] !== seat ||
        !mate.automated ||
        !mate.away ||
        company.names[seat] !== row.name
      )
        continue;
    } else if (seat !== undefined || mate.automated || mate.away) continue;
    const pilot = watch.deployed.find((person) => person.id === row.id);
    if (!pilot || row.name !== pilot.name || !allowed(pilot.id)) continue;
    const card = watch.contacts.find((person) => person.id === row.id);
    if (
      !card ||
      card.name !== pilot.name ||
      card.seed !== pilot.seed ||
      card.bond === 'blocked' ||
      card.muted !== false
    )
      continue;
    const gap = Math.hypot(p.x - body.x, p.y - body.y, p.z - body.z);
    if (!(gap <= 38)) continue;
    const hold = mate.order === 'hold' && mate.holdAt;
    peers.push({
      id: pilot.id,
      name: pilot.name,
      slot,
      seed: soldier.seed,
      gap,
      health: (100 * body.hp) / body.most,
      style: fieldStyleOf(row),
      helping: squad.mates.some((patient) => !patient.out && patient.fall?.by === slot),
      firing: !!mate.trace && t >= mate.trace.born && t - mate.trace.born < 0.32,
      hit: bearing(mate, previous, t),
      marked: mate.focus !== undefined && (mate.focusUntil ?? 0) > t ? String(mate.focus) : undefined,
      holding:
        !!hold &&
        Math.hypot(body.x - hold[0], (body.motion?.height ?? body.y) - hold[1], body.z - hold[2]) < 2 &&
        Math.hypot(body.vx, body.vz) < 0.5,
      advancing: mate.sprint && body.vx * Math.sin(body.yaw) - body.vz * Math.cos(body.yaw) > 2,
    });
  }
  return peers;
}

export class MissionAir {
  watch: () => Watch | undefined = () => undefined;
  allowed: (pilot: string) => boolean = () => true;
  private readonly air = new CommandAir();
  private clock = -1;
  private party = '';
  private target = '';
  private playing: Performed | null = null;
  private next: { verb: AirAction; id: string; time: number } | null = null;
  private readonly health = new Map<string, number>();

  reset(keepRate = false) {
    this.air.reset(keepRate);
    this.health.clear();
    this.clock = -1;
    this.party = this.target = '';
    this.playing = this.next = null;
  }

  request(input: string) {
    const verb = airRequests.find((entry) => entry === input);
    if (!verb) return 'Use /air ' + airRequests.join(', ') + '.';
    if (verb === 'quiet' || verb === 'resume') {
      this.air.quiet = verb === 'quiet';
      this.reset(true);
      return this.air.quiet ? 'Local commander calls off.' : 'Local commander calls on. Social mutes still apply.';
    }
    if (this.air.quiet) return 'Use /air resume to hear local commander calls.';
    if (!this.target) return 'No deployed commander in radio range.';
    this.next = { verb, id: this.target, time: this.clock };
    return 'Radio check queued locally. Movement still uses squad controls.';
  }

  connect(chat: ChatDesk, social: SocialLink) {
    this.watch = () => social.ties?.watch;
    this.allowed = (pilot) => chat.hearAir(pilot);
    chat.localAir = (verb) => this.request(verb);
  }

  read(run: FieldRun, occupied: boolean): Playback | null {
    const { t, squad } = run;
    const mission = missionOf(run);
    if (
      !mission ||
      mission.outcome ||
      !squad ||
      run.dead ||
      run.paused ||
      run.contactClosed ||
      !onOperation(run.step) ||
      run.profile?.practice ||
      run.profile?.drill ||
      !Number.isFinite(t) ||
      t < 0 ||
      this.air.quiet
    ) {
      if (this.clock >= 0) this.reset(run.paused);
      return null;
    }
    const peers = connect(run, this.watch(), this.allowed, this.clock);
    if (!peers.length) {
      if (this.clock >= 0) this.reset(true);
      return null;
    }
    peers.sort((a, b) => a.gap - b.gap || a.slot - b.slot);
    const party =
      squad.me +
      '/' +
      peers
        .map((peer) => [peer.slot, peer.id, peer.seed].join('.'))
        .sort()
        .join('/');
    if (t < this.clock || t - this.clock > 0.5 || this.party !== party) {
      this.reset(t >= this.clock);
      this.party = party;
      this.clock = t;
    }
    this.target = (peers.find((peer) => peer.slot === squad.pointed) ?? peers[0]!).id;
    if (occupied || (this.playing && t >= this.playing.end)) this.playing = null;
    for (const peer of peers) {
      const previous = this.health.get(peer.id);
      if (peer.health !== undefined) {
        peer.wounded = previous !== undefined && peer.health < previous;
        this.health.set(peer.id, peer.health);
      }
    }
    if (t === this.clock) return this.playing ? { note: this.playing, say: '' } : null;
    const prior = this.clock;
    this.clock = t;
    const request = this.next;
    this.next = null;
    const exit = mission.exit;
    const down = squad.mates.filter((mate) => !mate.out && mate.fall && (!mate.away || mate.automated)).length;
    const escape = exit?.phase === 'closing' && exit.clock > 0 ? exit.clock : undefined;
    const said = squad.said;
    const heard =
      said && said.born > prior && said.born <= t && (said.what === 'regroup' || said.what === 'hold')
        ? peers.find((peer) => peer.slot === said.slot)
        : undefined;
    const command = heard && (said?.what === 'regroup' || said?.what === 'hold') ? said.what : undefined;
    this.air.holdUntil(this.playing?.end ?? 0);
    const line = this.air.step(
      { time: t, peers, occupied, target: request?.id ?? heard?.id, down, escape, mark: '' },
      request && t - request.time <= 1 ? request.verb : command,
    );
    if (!line) return this.playing ? { note: this.playing, say: '' } : null;
    const { slot, seed } = peers.find((peer) => peer.id === line.id)!;
    const tag = run.company?.airRoster?.[slot]?.tag;
    const who = tag && /^[A-Z]{4}$/u.test(tag) ? line.name + ' [' + tag + ']' : unionName(line.name);
    const end = t + Math.min(3.4, Math.max(1.45, 0.88 + line.text.length * 0.057));
    this.playing = {
      who,
      text: line.text,
      channel: 'radio',
      born: t,
      end,
      voice: {
        speaker: line.name,
        identity: 'soldier/' + seed,
        channel: 'radio',
        slot,
        take: Math.round(t * TICK_HZ),
        mood: line.urgent ? 'nervous' : 'relaxed',
      },
    };
    return { note: this.playing, say: who + ' · ' + line.text };
  }
}
