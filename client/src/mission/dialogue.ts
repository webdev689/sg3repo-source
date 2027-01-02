// Client-side radio edit for The Hollow Orbit. Use the mission clock everywhere,
// including pauses. Never feed presentation state back to the simulation or save.
import { calls, incidents } from '../platform/battle.ts';
import { letters } from '../platform/postMark.ts';
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { caption, cleanAlias, isDirected } from '../platform/directions.ts';
import type { MissionEvent, MissionState, Step } from '../rules/mission.ts';
import { FieldSpeech, type FieldVoice, type SpeechRun } from './fieldSpeech.ts';
import { rescueLine } from './rescueDialogue.ts';
import { PassageDialogue, passageThreat } from './passageDialogue.ts';
import { besideFallen, recorderRange, replaySite } from './records.ts';
type Line = NonNullable<MissionState['note']>;
// The subtitle and screen reader keep one stable transcript. Only the renderer and
// the voice scheduler need the directions for the individual segments.
export type Performed = Line & {
  readonly ai?: boolean;
  readonly script?: string;
  readonly alias?: string;
  readonly channel?: 'radio' | 'recording';
  readonly voice?: FieldVoice;
  readonly command?: { readonly serial: number; readonly distress: boolean };
};
type Cue = readonly [number, number, string, string];

/** Whether a spoken line takes the rows of the help and the markers. Command's radio has a row of its own. */
export const takesRows = (note: Pick<Performed, 'command'> | null) => !!note && !note.command;

export function liveCaption(note: Performed | null, t: number): Performed | null {
  return note && note.end > note.born && Number.isFinite(note.end - note.born) && t >= note.born - 1e-6 && t < note.end
    ? note
    : null;
}

// The HUD counts down Fleetfall every second. A transmission has one unchanging
// text and start time, so the radio never restarts on a new number or a seat change.
export function commandRadio({ conquest, t }: MissionState): Performed | null {
  const field = conquest?.theater;
  if (!field?.event || !conquest || conquest.won !== null || conquest.outcome) return null;
  const elapsed = conquest.t - field.started;
  const duration = field.event === 5 ? 1.15 : 2.78;
  if (!(conquest.t >= field.started && conquest.t < field.started + duration) || conquest.t >= field.ends) return null;
  const incident = incidents[field.event];
  const call = calls[field.event];
  const namesPost = ![5, 7, 8].includes(field.event);
  if (!incident || !call || (namesPost && !letters[field.target])) return null;
  const born = t - elapsed;
  const post = namesPost ? ' ' + letters[field.target] : '';
  const distress = field.event === 1 || field.event === 3;
  return {
    who: conquest.ours + (distress ? ' patrol' : ' command'),
    text: incident + post + '. ' + call,
    channel: 'radio',
    command: { serial: field.serial, distress },
    born,
    end: born + duration,
  };
}

// Start and end in seconds from the existing shot. Locations stay on screen.
const scenes: Partial<Record<Step, readonly Cue[]>> = {
  survey: [
    [1.85, 5.55, 'Iles', 'Commander, Search Four. We found a way in.'],
    [5.95, 9.65, 'Reyes', 'Iles, you seeing this?'],
    [10, 12.7, 'Iles', 'Holy..'],
    [13.05, 16.95, 'Reyes', 'What are we getting ourselves into?'],
  ],
  descent: [
    [0.55, 3.05, 'Iles', 'Back up. Back up! It’s turning on its own.'],
    [3.3, 9.8, 'Okafor', '*hum* You hear that? Commander, we have.. *hum*'],
    [10.05, 12.3, 'Venn', 'Search Four, do you copy?'],
  ],
  radio: [
    [0.65, 4.4, 'Venn', '{call}, do you read? Search Four contact is lost.'],
    [4.75, 7.15, 'You', 'I’m breathing. God, my head.'],
    [7.48, 10.38, 'Venn', 'Are you alright? Take it easy.'],
    [10.68, 12.95, 'You', 'Yeah, I’m okay. Just reorienting.'],
  ],
  breach: [
    [2.8, 5.35, 'Venn', 'Skitterlings! Watch the vents.'],
    [6.2, 8.05, 'You', 'Boss, we might have company.'],
    [8.1, 9.16, 'Venn', 'Get some distance!'],
    [9.68, 13.08, 'Venn', 'God damn. Place is infested with Lattice.'],
  ],
  exit: [[2.95, 6.95, 'Venn', 'Great job, kid. Let’s get out of here.']],
  emerge: [
    [1.34, 3.59, 'You', 'Commander, are those ours?'],
    [3.76, 5.98, 'Venn', 'No! That’s Dorset. Get to cover.'],
  ],
  pad: [
    [0.1, 2.8, 'Venn', 'I have reinforcements prepping for transmat.'],
    [3.1, 6.7, 'Venn', 'Unable to get a lock. Hit those ground relays.'],
  ],
  siege: [
    [0, 3.8, 'Venn', 'Transmat’s charging. Hold your ground.'],
    [10.2, 13.5, 'Venn', 'Got support incoming. Keep holding!'],
    [15.1, 18.65, 'Venn', 'Shit.. Dorset Panthers. Hold it, kid.'],
    [21, 22.8, 'Venn', 'There’s too many of them!'],
  ],
  // The last round lands at 4.4 s.
  strafe: [
    [0.27, 2.2, 'Venn', 'Fletcher inbound!'],
    [4.5, 6.2, 'Venn', 'That’ll keep them down.'],
  ],
  // The commander names the dead over the burning world. The vessel's deck is seen from 17.6 s.
  boarding: [
    [3.8, 8.9, 'Venn', 'Iles. Okafor. Reyes. Hale. Kovac. Adair. Moss.'],
    [10.2, 13.4, 'Venn', 'A lot of damn good Starfarers lost today.'],
    [20.4, 22, 'You', 'Reporting, Commander.'],
    [23.6, 28.4, 'Venn', 'At ease, {call}. I’m.. I’m sorry. Welcome aboard, regardless.'],
    [28.8, 32.6, 'Venn', 'You are all that’s left, and the universe remains in chaos.'],
    [33, 35.6, 'You', 'It’s what we sign up for. I am loyal to you.'],
    [35.8, 39.1, 'Venn', 'That you’re right, kid. It’s about time I introduce myself.'],
    [39.4, 41.5, 'Venn', 'I’m {commander}.'],
  ],
  foundries: [
    [0.8, 4, 'You', 'So that’s it. Why have you not joined the Foundries?'],
    [5, 9, 'Venn', 'I’ve always been solo driven myself, but it’s time we make a decision.'],
    [9.3, 12.5, 'You', 'Dorset’s a Foundry. They spent all day shooting at me.'],
    [12.9, 17, 'Venn', 'They trust no one. Crimson wants order, and the Syndicate wants credits.'],
    [17.4, 19.1, 'You', 'What about the Collective?'],
    [19.4, 23.2, 'Venn', 'They share, and you give back. There are no exceptions to the rule.'],
    [23.6, 25.4, 'You', 'Then who do we stand with?'],
    [25.8, 29.2, 'Venn', 'Let me give this some thought..'],
  ],
  meeting: [
    [0.7, 2.3, 'You', 'Orders, Commander?'],
    [2.8, 6.4, 'Venn', 'We move forward. Let’s make way for Sol Court.'],
  ],
};

const tape = [
  ['Okafor  /  West recorder', 'Every Deep Reach ship came back empty. Why?'],
  ['Reyes  /  East recorder', 'I lost the rookie. Iles, get that light back on. I can’t see.'],
] as const;

function at(run: MissionState, a: number, b: number, who: string, text: string): Line | null {
  if (run.age < a || run.age >= b) return null;
  return { who, text, born: run.t - run.age + a, end: run.t - run.age + b };
}

/** What the commander is called: by the name on the file, or on one from before the first drop, Venn. */
const commander = ({ profile }: MissionState) => (profile?.intro ? cleanAlias(profile.alias) : 'Venn');

function cinematic(run: MissionState): Line | null {
  for (const [start, stop, who, message] of scenes[run.step] ?? []) {
    if (run.age < start) return null;
    if (run.age < stop) return at(run, start, stop, who, message);
  }
  return null;
}

/** What Venn says from the first breaker on, one line after another, whichever breaker it was. */
export const breakerTalk: readonly (readonly [seconds: number, who: string, text: string])[] = [
  [5.3, 'Venn', 'No Deep Reach uniforms in sight. They’re all just... gone.'],
  [4.7, 'Venn', 'Your codex helps keep track of the small details and guides the way.'],
];

/** What Venn says once both are up. */
const breakersUp: typeof breakerTalk = [
  [2.6, 'Venn', 'Clear the way and keep moving.'],
  [3.1, 'Venn', 'Got some movement coming from deeper inside.'],
];

function yardCall(both: boolean, blocked: boolean) {
  if (!both) return 'One down. One to go.';
  return blocked ? 'Relays are prepped. Clear out the remaining Dorset.' : 'Let’s get the transmat prepped.';
}

// Evaluate once per room tick. A manual replay never simulates a second link.
// Identical snapshots, navigating a menu, or lingering by a recorder are silent.
export class OrbitDialogue {
  private step: Step | undefined;
  private elapsed = -1;
  private clock = -1;
  private passage = new PassageDialogue();
  private field: FieldSpeech | undefined;
  private copy: { x: number; z: number } | null = null;
  private mask = 0;
  private active: Line | null = null;
  private pending: Line | null = null;
  /** The breakers' lines still to say. */
  private talk: (typeof breakerTalk)[number][] = [];
  private last = '';
  private lastCommand: number | undefined;
  private interrupted = false;
  private guarded = false;

  private queueTape(source: { x: number; z: number }, t: number): void {
    const [who, text] = tape[source.x < 0 ? 0 : 1];
    this.copy = source;
    this.active = null;
    this.pending = { who, text, born: t, end: t + 5.55 };
  }

  replay(run: MissionState): boolean {
    const site = replaySite(run);
    if (!site || this.step !== run.step || run.profile.practice || run.profile.drill) return false;
    if (!this.pending && !this.active) this.queueTape(site, run.t);
    return true;
  }

  read(
    run: SpeechRun,
    wrist: boolean,
    events: readonly MissionEvent[] = [],
    behind = false,
  ): { note: Performed | null; say: string } {
    const { age, step, t } = run;
    // The room sends equipment receipts in its speech slot.
    // They must not reserve the channel, interrupt a briefing or enter pause history.
    const note = run.note?.who === 'Visor' ? null : run.note;
    const repeat = step === this.step && age >= this.elapsed && (!this.field || t >= this.clock);
    this.clock = t;
    if (!repeat) {
      this.step = step;
      this.last = '';
      this.lastCommand = undefined;
      this.interrupted = false;
      this.guarded = false;
      this.mask = 0;
      this.passage = new PassageDialogue();
      this.field = step === 'operation' ? new FieldSpeech() : undefined;
      this.copy = null;
      this.pending = null;
      this.active = null;
      this.talk = [];
    }
    this.elapsed = age;
    if (this.field) {
      // Observe every tick, including a busy channel. A lost opportunity stays lost.
      // Dispatch, then command, then squad. The radio and the HUD share this
      // one selection. The tactical countdown keeps its own, longer clock.
      const current = liveCaption(note, t) ?? commandRadio(run);
      const occupied = behind || wrist || !!current;
      const reaction = this.field.read(run, occupied, events);
      // Keep the last announcement through a wrist interruption or a network stall.
      // Announce a live dispatch on return only if the listener missed its start.
      if (behind || wrist || run.dead) return { note: null, say: '' };
      const spoken = current ?? reaction;
      if (spoken?.command) {
        // A dispatch can interrupt a command. Resume the caption and voice at the
        // current word without repeating the screen reader's announcement.
        const serial = spoken.command.serial;
        const say = serial === this.lastCommand ? '' : spoken.who + ' · ' + spoken.text;
        this.lastCommand = serial;
        return { note: spoken, say };
      }
      const key = spoken ? spoken.who + '/' + spoken.born + '/' + spoken.text : '';
      const say = spoken && key !== this.last ? spoken.who + ' · ' + spoken.text : '';
      this.last = key;
      return { note: spoken, say };
    }
    // Outside the campaign the room's own lines are heard, and it has none for the debrief.
    if (run.profile?.drill || (run.profile?.practice && step !== 'meeting')) return { note, say: '' };
    const pair = step === 'breach' || step === 'survivors' || step === 'pad';
    const fallen = (step === 'breach' || step === 'survivors' || step === 'vault') && besideFallen(run);
    if (pair) {
      const sites = run.sites ?? [];
      const linked = sites.reduce((m, r) => (r.linked ? m | (r.x < 0 ? 1 : 2) : m), 0);
      const added = linked & ~this.mask;
      const first = !this.mask;
      this.mask = linked;
      // Linking the last relay and clearing the perimeter can happen in either order.
      // Delayed guards still own the lock. A saved checkpoint never earns a fresh call.
      const blocked = step === 'pad' && linked === 3 && !!run.host?.some((enemy) => enemy.hp > 0);
      const clearNow = !blocked && this.guarded && linked === 3;
      this.guarded = blocked;
      if (repeat && clearNow) {
        this.active = null;
        this.pending = {
          who: 'Venn',
          text: 'Yard’s clear. Prep transmat.',
          born: t,
          end: t + 3.6,
        };
      } else if (repeat && added) {
        const west = !!(added & 1);
        if (step === 'survivors') {
          const site = sites.find((site) => site.linked && site.x < 0 === west);
          if (site) this.queueTape(site, t);
        } else if (step === 'breach') {
          if (first) this.talk = [...breakerTalk];
          if (linked === 3) this.talk.push(...breakersUp);
        } else {
          const text = yardCall(linked === 3, blocked);
          this.active = null;
          this.pending = { who: 'Venn', text, born: t, end: t + 4.15 };
        }
      }
    }
    // An archive copy can start as the map closes, but only while the player
    // is still at that recorder. Never restart an interrupted or stale voice.
    const away = this.copy && run.p ? Math.hypot(run.p.x - this.copy.x, run.p.z - this.copy.z) : 0;
    const leftArchive = away > recorderRange;
    if (pair && this.pending && (t - this.pending.born > 2.2 || away > 4.5)) this.pending = null;
    if (pair && this.active && (t >= this.active.end || (wrist && this.copy) || leftArchive)) this.active = null;
    if (run.dead || (pair && fallen)) {
      this.pending = null;
      this.active = null;
    }
    if (this.talk.length && !this.pending && !this.active && !(fallen || run.dead || wrist)) {
      const [seconds, who, text] = this.talk.shift()!;
      this.pending = { who, text, born: t, end: t + seconds };
    }
    const contact = step === 'breach' && age < 13.28;
    // The room times the gallery and roof calls to first contact. Cut an
    // unfinished conversation instead of bringing it back mid-sentence.
    const warning = note?.who === 'Venn' && passageThreat(run) ? liveCaption(note, t) : null;
    const approach = this.passage.read(run, Boolean(fallen || contact || warning), this.mask, wrist);
    let line: Performed | null = null;
    if (run.dead || wrist) {
      line = null;
    } else if (step === 'search' && run.rescue && run.rescue.phase !== 'done') {
      line = rescueLine(run);
    } else if (warning) {
      line = warning;
    } else if (['repair', 'depart', 'chase', 'tank', 'axis'].includes(step)) {
      // From here the rules speak every line, as the beats they belong to come round.
      line = note;
    } else if (step === 'boss') {
      line = note;
    } else if (pair && (this.pending || this.active)) {
      if (this.pending && !run.paused) {
        const queued = this.pending;
        this.pending = null;
        this.active = { ...queued, born: t, end: t + (queued.end - queued.born) };
      }
      line = this.active;
    } else if (step === 'throw') {
      if (run.support?.selected !== 1 && note?.who === 'Venn' && age < 6.5) line = note;
    } else if (step === 'inbound') {
      // Release is 0.66 s into the throw. The lock comes later.
      line = at(run, 0.66, 2.35, 'You', 'Beacon away.');
    } else if (step === 'heavy') {
      // The HUD shows pickup immediately. Leave room for the package to
      // land before the radio cuts in, and stay silent on a quick pickup.
      line = at(run, 2.2, 3.8, 'Venn', 'Grab it.');
    } else if (step === 'vault' && note?.who === 'Venn') {
      line = at(run, 1.2, 2.7, note.who, note.text);
    } else if (approach) {
      line = approach;
    } else {
      line = this.mask && pair ? null : cinematic(run);
    }
    if (line && (isDirected(line.text) || line.text.includes('{commander}'))) {
      // The name track normally addresses the recruit. The officer introduces themself on deck.
      const script = line.text.replaceAll('{commander}', '{call}');
      const alias = script !== line.text ? commander(run) : fieldIdentity(run.profile).call || 'Four';
      line = { ...line, script, alias, text: caption(script, alias) };
    }
    // The wrist cuts speech. A continuing radio line rejoins at its sample offset,
    // without repeating the screen reader announcement or playing an isolated last syllable.
    if (wrist && !run.dead) this.interrupted = true;
    if (!wrist && line && this.interrupted && !run.paused) {
      if (line.end - t < 0.6 && line.born < t - 0.05) line = null;
      else this.interrupted = false;
    }
    const key = line ? [line.who, line.text, Math.round(1000 * line.born)].join('/') : '';
    const label = line?.who.endsWith('recorder') ? 'Playback · ' : '';
    const speaker = run.profile?.intro && line?.who === 'Venn' ? 'Commander' : line?.who;
    const say = line && key !== this.last ? label + speaker + ' · ' + line.text : '';
    if (key) this.last = key;
    return { note: line, say };
  }
}

// The room still sends legacy dialogue alongside its effects. Announce the same
// line as the subtitle, preserving objective, warning and practice events.
export function originalCall(run: MissionState, event: MissionEvent): boolean {
  if (event.kind === 'announce' && event.text.startsWith('Visor · ')) return true;
  if (run.profile?.practice || run.profile?.drill) return false;
  if (event.kind === 'fx') return event.name === 'comm';
  return event.kind === 'announce' && /^(?:Venn|Kovac|Adair|Moss|Sound) · /.test(event.text);
}
