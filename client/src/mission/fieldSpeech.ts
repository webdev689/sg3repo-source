// Listen to consecutive room snapshots. No gameplay rolls, no timers outside the mission clock,
// and no queue of missed calls. A caption and its audio always refer to the same soldier.
import { TICK_HZ } from '../../../generated/messages/ts/rules.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { fullHealth } from '../platform/fieldSoldier.ts';
import { injury } from '../platform/portrait/portraitMood.ts';
import type { VoiceMood } from '../platform/messages.ts';
import type { MissionEvent, MissionState } from '../rules/mission.ts';
import { isHeavy, type OrdnanceEvent } from '../rules/ordnance.ts';
import type { Fall } from '../rules/squad.ts';
import { missionOf } from './activeMission.ts';
import { guns } from './arms/guns.ts';
import type { Performed } from './dialogue.ts';
import { fieldWords, type Incident } from './fieldSpeechWords.ts';
import { BOMB, PIECE } from './ordnance/clock.ts';
import { enemyRound } from './ordnance/observer.ts';

export interface FieldVoice {
  readonly speaker: string;
  readonly identity: string;
  readonly mood: VoiceMood;
  readonly take: number;
  readonly channel: 'near' | 'radio';
  readonly slot: number;
}

export type SpeechRun = MissionState & { readonly members?: readonly Starfarer[] };
type Party = SpeechRun & { readonly squad: NonNullable<SpeechRun['squad']> };
type Body = Pick<MissionState['p'], 'x' | 'y' | 'z' | 'hp'>;
type Cue = { incident: Incident; slot: number; patient?: number; bulwark?: number };
type Playing = Cue & { note: Performed & { voice: FieldVoice } };

const priorities: Record<Incident, number> = { down: 5, blast: 4, bulwark: 4, carried: 3, up: 3, low: 2, breath: 1 };
const spacing: Record<Incident, number> = { down: 3.2, blast: 14, bulwark: 21, carried: 8, up: 6, low: 35, breath: 65 };

const soldier = (run: Party, slot: number) =>
  run.members?.[slot] ?? (slot === run.squad.me ? run.profile.pilot : undefined);
const sameSoldier = (a: Party, b: Party, slot: number) => {
  const one = soldier(a, slot),
    other = soldier(b, slot);
  return one?.seed === other?.seed && one?.call === other?.call;
};
function fallOf(run: Party, slot: number) {
  if (slot === run.squad.me) return run.squad.fall;
  const mate = run.squad.mates.find((m) => m.slot === slot);
  return mate && !mate.out && !mate.away ? mate.fall : null;
}
const distance = (a: Body, b: Body) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
const body = ({ p, squad }: Party, slot: number) => {
  if (slot === squad.me) return !squad.fall && !squad.out && p.hp > 0 ? p : null;
  const mate = squad.mates.find((m) => m.slot === slot);
  return mate && !mate.fall && !mate.out && !mate.away && mate.p.hp > 0 ? mate.p : null;
};

// The controlled soldier is the only one whose complete supply the room gives us. A Crimson
// vent replenishes the thermal gauge, never the reserve. Crew AI has unlimited reserves.
function remaining(run: Party) {
  const { armory, gun, heavy } = run;
  if (!gun) return;
  if (isHeavy(gun)) {
    const left = run.ammo[gun];
    if (left === undefined || heavy?.spares !== 0 || heavy.pack) return;
    return left;
  }
  if (armory?.foundry !== gun) return;
  return armory.reserve + (gun === 'Crimson' ? 0 : armory.rounds);
}

function low(run: Party) {
  if (!run.gun || run.blade || run.ride) return false;
  const left = remaining(run);
  if (left === undefined) return false;
  const limit = isHeavy(run.gun) ? guns[run.gun]!.mag * 0.2 : (run.armory?.capacity ?? 0) * 0.1;
  return left <= Math.max(1, Math.floor(limit));
}

function sameGun(run: Party, previous: Party) {
  return (
    run.gun === previous.gun &&
    run.action !== 'equip' &&
    (isHeavy(run.gun) ||
      (run.armory?.weapon === previous.armory?.weapon &&
        run.armory?.variant === previous.armory?.variant &&
        run.armory?.capacity === previous.armory?.capacity))
  );
}

// A swap, an inspection and a newly visible stock are not rounds fired.
function depleted(run: Party, previous: Party) {
  if (!low(run) || !sameGun(run, previous)) return false;
  const old = remaining(previous);
  const left = remaining(run);
  return old !== undefined && left !== undefined && old > left && (!low(previous) || left === 0);
}

// Check the actual shot clocks at the speaker, once when the line starts. A distant gun,
// an attack animation or an acquired target alone is no reason to raise a voice.
function shouting(run: Party, at: Body) {
  const recent = (born?: number | null) => typeof born === 'number' && born <= run.t && run.t - born < 0.55;
  if (recent(run.trace?.born) && distance(at, run.p) < 14) return true;
  for (const mate of run.squad.mates) if (recent(mate.trace?.born) && distance(at, mate.p) < 14) return true;
  for (const group of [run.host, run.conquest?.friends ?? run.front?.friends ?? []])
    for (const foe of group) if (recent(foe.rifle?.fired) && Math.hypot(foe.x - at.x, foe.z - at.z) < 18) return true;
  return false;
}

// A Lobber round belongs to a commander. The two fleets fire from opposite skies.
// A bomb needs its actual work order, as its event alone gives no allegiance.
function ours(run: Party, hit: OrdnanceEvent) {
  // Use the horizontal upper bounds from ordnance/lobber.rs and blast.rs. A distant
  // strike cannot explain damage from a closer attacker on the same bearing.
  const range = Math.hypot(run.p.x - hit.x, run.p.z - hit.z);
  switch (hit.what) {
    case 'lob':
      return range < 3.4 + 0.3;
    case 'shellHit':
    case 'slugHit':
      if (range > (hit.what === 'slugHit' ? 4 : 12) || hit.dx <= 0 || enemyRound(hit)) return false;
      // Allied observers fire from our sky too, but their rounds cannot hurt the squad.
      return !run.works?.some(
        (work) =>
          work.army === 'ours' &&
          work.landed?.some(
            (round) =>
              round.foot?.[0] === hit.x &&
              round.foot[1] === hit.y &&
              round.foot[2] === hit.z &&
              Math.abs(work.age - (run.t - hit.born) - round.at) < 0.05,
          ),
      );
    case 'bomb': {
      const bomb = run.works?.find(
        (work) =>
          work.slot === PIECE.artillery &&
          work.x === hit.x &&
          work.z === hit.z &&
          Math.abs(work.age - (run.t - hit.born) - BOMB.hits) < 0.05,
      );
      return range <= 12 && !!bomb && !bomb.army;
    }
    default:
      return false;
  }
}

// No named blame. Require a real loss from this bearing on exactly the tick the charge landed.
// A nearby explosion, an enemy hit or a previous wound retained on the damage dial is insufficient.
function caughtInBlast(run: Party, previous: Party, events: readonly MissionEvent[]) {
  if (!run.incoming?.length || run.p.hp >= previous.p.hp) return false;
  for (const hit of events) {
    if (hit.kind !== 'ordnance' || hit.born <= previous.t || hit.born > run.t || !ours(run, hit)) continue;
    const bearing = Math.atan2(hit.x - run.p.x, run.p.z - hit.z);
    if (run.incoming.some((w) => w.born === hit.born && w.loss > 0 && Math.cos(w.bearing - bearing) > 0.99999))
      return true;
  }
  return false;
}

class Contact {
  private readonly seen = new Set<number>();
  private began = -Infinity;
  private last = -Infinity;
  private damage = 0;
  private kills = 0;
  private peak = 0;
  fresh: number | undefined;
  survived = false;
  danger = false;
  warnedAlive = false;

  clear() {
    this.began = this.last = -Infinity;
    this.kills = this.damage = this.peak = 0;
  }

  observe(run: Party, previous?: Party, warned?: number) {
    this.fresh = undefined;
    this.survived = this.warnedAlive = false;
    const { p, t, squad } = run;
    let close = 0;
    let attacked = false;
    for (const foe of run.host) {
      if (foe.hp <= 0 || foe.t < 0 || foe.appearance < 0.4 || foe.pursuit === 'sleep' || foe.status === 'death')
        continue;
      const range = (foe.x - p.x) ** 2 + (foe.z - p.z) ** 2;
      if (range > 30 * 30) continue;
      const fighting = foe.status === 'attack' || foe.hurt > 0 || foe.pursuit === 'hunt';
      if (fighting) attacked = true;
      if (fighting || range < 18 * 18) close++;
      // Never announce an unseen spawn or use a Bulwark's name for the other guardians.
      if (foe.kind !== 'bulwark' || (foe.form && foe.form !== 'bulwark')) continue;
      if (foe.id === warned) this.warnedAlive = true;
      if (!fighting || this.seen.has(foe.id)) continue;
      this.seen.add(foe.id);
      this.fresh ??= foe.id;
    }
    const loss = previous ? Math.max(0, previous.p.hp - p.hp) : 0;
    const kills = previous ? Math.max(0, run.kills - previous.kills) : 0;
    const contact = attacked || loss > 0 || kills > 0 || (close > 0 && run.action === 'fire');
    this.danger = !!(contact || close || squad.hot || run.expedition?.warning || run.front?.strike);
    if (!previous) return this.clear();
    if (contact) {
      if (t - this.last > 6) {
        this.clear();
        this.began = t;
      }
      this.last = t;
      this.damage += loss;
      this.kills += kills;
      this.peak = Math.max(this.peak, close);
    } else if (t - this.last >= 6) {
      if (t - this.last < 10 && this.danger) return;
      this.survived =
        !this.danger && this.last - this.began >= 8 && (this.damage >= 25 || this.kills >= 4 || this.peak >= 5);
      this.clear();
    }
  }
}

/** Priority, repetition and interruption all apply before entering the shared caption slot.
 *  The opening has its own direction. Operations use this only between authored lines. */
export class FieldSpeech {
  private previous: Party | undefined;
  private readonly contact = new Contact();
  private playing: Playing | null = null;
  private quietUntil = 0;
  private lastSpeaker = -1;
  private readonly turns = new Map<string, number>();
  private readonly rest = new Map<Incident, number>();

  // Choose one nearby witness. Prefer a fresh voice and the crew's Guardian for a casualty.
  private witness(run: Party, incident: 'down' | 'bulwark' | 'breath', at: Body, patient?: number) {
    let best = Infinity;
    let slot = -1;
    const consider = (id: number) => {
      const p = body(run, id);
      const member = soldier(run, id);
      if (!p || !member || distance(p, run.p) > 38) return;
      const range = distance(p, at);
      if (range > 28) return;
      const cost =
        range +
        (id === this.lastSpeaker ? 17 : 0) +
        (id === run.squad.me ? 7 : 0) -
        (member.personality === 'Guardian' && incident === 'down' ? 6 : 0);
      if (cost < best) [best, slot] = [cost, id];
    };
    consider(run.squad.me);
    for (const mate of run.squad.mates) consider(mate.slot);
    return slot < 0 ? null : { incident, slot, ...(patient !== undefined && { patient }) };
  }

  private change(run: Party, previous: Party): Cue | null {
    let chosen: Cue | null = null;
    const transition = (slot: number, at: Body, before: Fall | null, after: Fall | null) => {
      if (!sameSoldier(run, previous, slot)) return;
      if (!before && after?.state === 'down') chosen = this.witness(run, 'down', at, slot) ?? chosen;
      else if (!chosen && before && !after && at.hp > 0) chosen = { slot, incident: 'up' };
      else if (!chosen && before?.state !== 'carry' && after?.state === 'carry' && after.by !== null)
        chosen = { slot: after.by, incident: 'carried', patient: slot };
    };
    const { squad } = run;
    transition(squad.me, run.p, previous.squad.fall, squad.fall);
    for (const mate of squad.mates) {
      if (mate.out || mate.away) continue;
      const old = previous.squad.mates.find((m) => m.slot === mate.slot);
      if (old && !old.away && !old.out) transition(mate.slot, mate.p, old.fall, mate.fall);
    }
    return chosen;
  }

  private mayRest(run: Party) {
    const phase = missionOf(run)?.exit.phase;
    return (
      !this.contact.danger &&
      !run.expedition &&
      !run.front?.radio &&
      !run.returnToArea &&
      !run.ride &&
      !run.squad.fall &&
      !run.squad.aid &&
      !run.squad.mates.some((m) => m.fall && !m.out && !m.away) &&
      (phase === 'locked' || phase === 'ready')
    );
  }

  // A higher-priority event on cooldown must not consume a different urgent event in the same snapshot.
  private choose(run: Party, previous: Party, events: readonly MissionEvent[]) {
    const change = this.change(run, previous);
    const { squad } = run;
    if (change?.incident === 'down' && this.start(run, change)) return;
    if (!squad.fall && caughtInBlast(run, previous, events) && this.start(run, { incident: 'blast', slot: squad.me }))
      return;
    const bulwark = this.contact.fresh;
    if (bulwark !== undefined) {
      const warning = this.witness(run, 'bulwark', run.p);
      if (warning && this.start(run, { ...warning, bulwark })) return;
    }
    if (change) {
      if (change.incident !== 'down') this.start(run, change);
      return;
    }
    if (squad.fall || squad.aid || bulwark !== undefined) return;
    if (!run.expedition?.warning && depleted(run, previous)) this.start(run, { incident: 'low', slot: squad.me });
    else if (this.contact.survived && this.mayRest(run)) {
      const calm = this.witness(run, 'breath', run.p);
      if (calm) this.start(run, calm);
    }
  }

  private valid(run: Party, previous: Party, playing: Playing) {
    const { slot, incident, note, patient } = playing;
    const member = soldier(run, slot);
    const speaker = body(run, slot);
    if (
      run.t >= note.end ||
      !speaker ||
      distance(speaker, run.p) > 38 ||
      !member ||
      note.voice.identity !== 'soldier/' + member.seed ||
      note.who !== member.call
    )
      return false;
    switch (incident) {
      case 'breath':
        return this.mayRest(run);
      case 'low':
        return (
          !run.squad.aid &&
          !run.expedition?.warning &&
          sameGun(run, previous) &&
          low(run) &&
          (remaining(run) === 0) === (remaining(previous) === 0)
        );
      case 'carried':
      case 'down': {
        if (patient === undefined || !sameSoldier(run, previous, patient)) return false;
        const fall = fallOf(run, patient);
        return incident === 'down' ? fall?.state === 'down' : fall?.state === 'carry' && fall.by === slot;
      }
      case 'bulwark':
        return this.contact.warnedAlive;
      case 'blast':
      case 'up':
        return true;
    }
  }

  private start(run: Party, cue: Cue): boolean {
    const { incident, slot } = cue;
    const member = soldier(run, slot);
    const p = body(run, slot);
    if (!member || !p || distance(p, run.p) > 38) return false;
    const { t } = run;
    const priority = priorities[incident];
    if (t < (this.rest.get(incident) ?? 0)) return false;
    if (this.playing && priority <= priorities[this.playing.incident]) return false;
    if (priority < 3 && t < this.quietUntil) return false;
    const { seed, call, personality } = member;
    const key = seed + '/' + incident;
    const turn = this.turns.get(key) ?? 0;
    const full = slot === run.squad.me ? fullHealth(run) : run.squad.mates.find((m) => m.slot === slot)?.p.most;
    const delivery = fieldWords(incident, personality, seed, turn, !!injury(p.hp, full));
    const loud = delivery.mood !== 'injured' && delivery.mood !== 'panicked' && shouting(run, p);
    const mood = loud ? 'aggressive' : delivery.mood;
    const text = incident === 'low' && remaining(run) === 0 ? 'I’m out of ammo!' : delivery.text;
    const channel = slot === run.squad.me ? 'near' : 'radio';
    const voice: FieldVoice = {
      speaker: call,
      identity: 'soldier/' + seed,
      take: Math.round(t * TICK_HZ),
      channel,
      slot,
      mood,
    };
    const end = t + Math.min(3.4, Math.max(1.45, 0.88 + text.length * 0.057));
    const note: Playing['note'] = { text, who: call, born: t, end, voice, ...(channel === 'radio' && { channel }) };
    this.playing = { ...cue, note };
    this.turns.set(key, turn + 1);
    this.lastSpeaker = slot;
    this.rest.set(incident, t + spacing[incident]);
    this.quietUntil = end + 3.5;
    return true;
  }

  read(run: SpeechRun, closed: boolean, events: readonly MissionEvent[]): Performed | null {
    const { t, squad } = run;
    const mission = missionOf(run);
    if (
      !squad ||
      !run.p ||
      run.dead ||
      squad.out ||
      !mission ||
      mission.outcome ||
      run.profile.practice ||
      run.profile.drill ||
      (!run.members?.length && !run.profile.pilot)
    ) {
      this.previous = undefined;
      this.playing = null;
      return null;
    }
    // Reuse the snapshot itself. These references never cross back into the room or survive the mission.
    const now = run as Party;
    const prior = this.previous;
    const previous =
      prior && t >= prior.t && t - prior.t <= 0.5 && prior.squad.me === squad.me && sameSoldier(now, prior, squad.me)
        ? prior
        : undefined;
    this.previous = now;
    // Corrected snapshots can remove a speaker without advancing time. Revalidate
    // the current line but never synthesize a new incident on a frozen clock.
    const frozen = previous?.t === t;
    this.contact.observe(now, previous, this.playing?.bulwark);
    if (!previous || closed || (run.paused && !frozen) || run.contactClosed || (squad.fall && !squad.charges)) {
      this.playing = null;
      if (closed || run.paused) this.contact.clear();
      return null;
    }
    if (this.playing && !this.valid(now, previous, this.playing)) this.playing = null;
    if (!frozen) this.choose(now, previous, events);
    return this.playing?.note ?? null;
  }
}
