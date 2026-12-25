// Client-side radio edit for The Hollow Orbit. Use the mission clock everywhere,
// including pauses. Never feed presentation state back to the simulation or save.
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { caption, cleanAlias, isDirected, spanFor } from '../platform/directions.ts';
import type { MissionEvent, MissionState, Step } from '../rules/mission.ts';
import { rescueLine } from './rescueDialogue.ts';
import { PassageDialogue } from './passageDialogue.ts';
import { besideFallen, recorderRange, replaySite } from './records.ts';
// Performed recordings are local to the client. The room's tag records stay intact.
export const tagLines = [
  'Reyes? I don’t want to die in here. Please, I don’t want to *Lattice screeching and human scream*',
  '*hum* That damn hum, I can still hear it.',
  '*static* Seek us. *screeching*',
] as const;

type Line = NonNullable<MissionState['note']>;
// The subtitle and screen reader keep one stable transcript. Only the renderer and
// the voice scheduler need the directions for the individual segments.
export type Performed = Line & { readonly script?: string };
type Cue = readonly [number, number, string, string];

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
    [3.3, 9.8, 'Okafor', '*hum* You hear that? Commander, we have.. *screeching and hum*'],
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
    [0.27, 2.2, 'Venn', 'Haha! Fletcher inbound!'],
    [4.5, 6.2, 'Venn', 'That’ll keep them down.'],
  ],
  // The commander names the dead over the burning world. The vessel's deck is seen from 17.6 s.
  boarding: [
    [3.8, 8.9, 'Venn', 'Iles. Okafor. Reyes. Hale. Kovac. Adair. Moss.'],
    [10.2, 15.4, 'Venn', 'All of these Starfarers were good men. I wouldn’t have traded them for anything.'],
    [20.4, 23, 'You', 'Reporting, Commander. It’s just me.'],
    [23.6, 28.4, 'Venn', 'At ease, {call}. I’m.. I’m sorry. This entire operation is a wash.'],
    [28.8, 32.6, 'Venn', 'You are all that’s left, and the universe remains in chaos.'],
    [33, 35.4, 'You', 'All this time, I’ve only heard your voice.'],
    [35.9, 38.7, 'Venn', 'You should know who sent you down there.'],
    [39.4, 41.5, 'Venn', 'I’m {commander}.'],
  ],
  foundries: [
    [0.8, 4, 'You', 'So that’s it. One soldier and an empty ship.'],
    [5, 9, 'Venn', 'For now. The Foundries have soldiers. We need one of them behind us.'],
    [9.3, 12.5, 'You', 'Dorset’s a Foundry. They spent all day shooting at me.'],
    [12.9, 17, 'Venn', 'They trust no one. Crimson wants order, and the Syndicate wants paying.'],
    [17.4, 19.1, 'You', 'What about the Collective?'],
    [19.4, 23.2, 'Venn', 'They share what they grow. They expect the same from us.'],
    [23.6, 25.4, 'You', 'Then who do we stand with?'],
    [25.8, 29.2, 'Venn', 'Once I sign, it’s for good. Let me see their terms.'],
  ],
  meeting: [
    [0.7, 2.3, 'You', 'Orders, Commander?'],
    [2.8, 6.4, 'Venn', 'We move forward, and we remember the fallen.'],
  ],
};

const tape = [
  ['Okafor  /  West recorder', 'Every Deep Reach ship came back empty. Why?'],
  ['Reyes  /  East recorder', 'I lost the rookie. Iles, get that light back on. I can’t see.'],
] as const;

function at(run: MissionState, a: number, b: number, who: string, text: string): Line | null {
  if (run.age < a || run.age >= b) return null;
  return { who, text, born: run.t - run.age + a, end: run.t - run.age + b, tag: null };
}

/** What the commander is called: by the name on the file, or on one from before the first drop, Venn. */
const commander = ({ profile }: MissionState) => (profile?.intro ? cleanAlias(profile.alias) : 'Venn');

function cinematic(run: MissionState): Line | null {
  for (const [start, stop, who, message] of scenes[run.step] ?? []) {
    if (run.age < start) return null;
    if (run.age < stop)
      return at(
        run,
        start,
        stop,
        who,
        message.replace('{commander}', () => commander(run)),
      );
  }
  return null;
}

/** What Venn says from the first breaker on, one line after another, whichever breaker it was. */
export const breakerTalk: readonly (readonly [seconds: number, who: string, text: string])[] = [
  [5.3, 'Venn', 'Not much is known about the Lattice. Don’t worry, though. They won’t infect you.'],
  [4.7, 'Venn', 'Your codex helps keep track of the small details and guides the way.'],
  [4.1, 'Venn', 'I’m sorry, kid. It was a mistake bringing you all here.'],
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
  private passage = new PassageDialogue();
  private mutedTag = -Infinity;
  private copy: { x: number; z: number } | null = null;
  private mask = 0;
  private active: Line | null = null;
  private pending: Line | null = null;
  /** The breakers' lines still to say. */
  private talk: (typeof breakerTalk)[number][] = [];
  private last = '';
  private interrupted = false;
  private guarded = false;
  private recording: { line: Performed; receiptEnd: number } | null = null;

  private queueTape(source: { x: number; z: number }, t: number): void {
    const [who, text] = tape[source.x < 0 ? 0 : 1];
    this.copy = source;
    this.active = null;
    this.pending = { who, text, tag: null, born: t, end: t + 5.55 };
  }

  replay(run: MissionState): boolean {
    const site = replaySite(run);
    if (!site || this.step !== run.step || run.profile.practice || run.profile.drill) return false;
    if (!this.pending && !this.active) this.queueTape(site, run.t);
    return true;
  }

  read(run: MissionState, wrist: boolean): { note: Performed | null; say: string } {
    const { age, step, t } = run;
    // The room sends equipment receipts in its speech slot.
    // They must not reserve the channel, interrupt a briefing or enter pause history.
    const note = run.note?.who === 'Visor' ? null : run.note;
    const repeat = step === this.step && age >= this.elapsed;
    if (!repeat) {
      this.recording = null;
      this.step = step;
      this.last = '';
      this.interrupted = false;
      this.guarded = false;
      // A recorder command can span adjoining rooms. Keep an interrupted tag
      // muted until the original receipt expires, even on that boundary.
      this.mask = 0;
      this.passage = new PassageDialogue();
      this.copy = null;
      this.pending = null;
      this.active = null;
      this.talk = [];
    }
    this.elapsed = age;
    // Outside the campaign the room's own lines are heard, and it has none for the debrief.
    if (run.profile?.drill || (run.profile?.practice && step !== 'meeting')) return { note, say: '' };
    const pair = step === 'breach' || step === 'survivors' || step === 'pad';
    const fallen = (step === 'breach' || step === 'survivors' || step === 'vault') && besideFallen(run);
    if (note?.tag && (fallen || wrist || run.dead)) this.mutedTag = note.born;
    else if (!note?.tag) this.mutedTag = -Infinity;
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
          tag: null,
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
          this.pending = { who: 'Venn', text, tag: null, born: t, end: t + 4.15 };
        }
      }
    }
    // An archive copy can start as the map closes, but only while the player
    // is still at that recorder. Never restart an interrupted or stale voice.
    const away = this.copy && run.p ? Math.hypot(run.p.x - this.copy.x, run.p.z - this.copy.z) : 0;
    const leftArchive = away > recorderRange;
    if (pair && this.pending && (t - this.pending.born > 2.2 || away > 4.5)) this.pending = null;
    if (pair && this.active && (t >= this.active.end || (wrist && this.copy) || leftArchive)) this.active = null;
    if (run.dead || (pair && (fallen || note?.tag))) {
      this.pending = null;
      this.active = null;
    }
    if (this.talk.length && !this.pending && !this.active && !(fallen || note?.tag || run.dead || wrist)) {
      const [seconds, who, text] = this.talk.shift()!;
      this.pending = { who, text, tag: null, born: t, end: t + seconds };
    }
    const contact = step === 'breach' && age < 13.28;
    const approach = this.passage.read(run, Boolean(fallen || contact || note?.tag), this.mask, wrist);
    let line: Performed | null = null;
    if (run.dead || wrist) {
      line = null;
    } else if (step === 'search' && run.rescue && run.rescue.phase !== 'done') {
      line = rescueLine(run);
    } else if (note?.tag && tagLines[note.tag - 1]) {
      if (note.born !== this.mutedTag && t >= note.born && t < note.end)
        line = { ...note, text: tagLines[note.tag - 1]! };
    } else if (step === 'survivors' && note?.who === 'Venn' && run.host?.some((foe) => foe.flicker)) {
      // The gallery warning follows first contact, independent of passage briefings.
      if (t >= note.born && t < note.end) line = note;
    } else if (['repair', 'depart', 'chase', 'tank', 'axis'].includes(step)) {
      // From here the rules speak every line, as the beats they belong to come round.
      line = note;
    } else if (step === 'boss') {
      if (note) {
        line = note.text === 'There! The chest is open.' ? { ...note, text: 'It’s broken! Target the core!' } : note;
      }
    } else if (pair && (this.pending || this.active)) {
      if (this.pending && !run.paused) {
        const queued = this.pending;
        this.pending = null;
        this.active = { ...queued, born: t, end: t + (queued.end - queued.born) };
      }
      line = this.active;
    } else if (step === 'throw') {
      if (run.support?.selected !== 1 && note?.who === 'Venn' && age < 6.5)
        line = { ...note, text: 'You’re going to need this. Use your codex to call in ordnance.' };
    } else if (step === 'inbound') {
      // Release is 0.66 s into the throw. The lock comes later.
      line = at(run, 0.66, 2.35, 'You', 'Beacon away.');
    } else if (step === 'heavy') {
      // The HUD shows pickup immediately. Leave room for the package to
      // land before the radio cuts in, and stay silent on a quick pickup.
      line = at(run, 2.2, 3.8, 'Venn', 'Grab it.');
    } else if (step === 'vault' && note?.who === 'Venn') {
      line = at(run, 1.2, 2.7, 'Venn', 'What the..');
    } else if (approach) {
      line = approach;
    } else {
      line = this.mask && pair ? null : cinematic(run);
    }
    // Extend only a tag recording that actually reached the end of its room receipt.
    // A premature stop, a new line or walking back to the body cancels the tail.
    const previous = this.recording;
    this.recording = null;
    if (
      previous &&
      (!note || (previous.line.born === note.born && previous.line.tag === note.tag)) &&
      !line &&
      !fallen &&
      !wrist &&
      !run.dead &&
      !this.pending &&
      !this.active &&
      t >= previous.receiptEnd &&
      t < previous.line.end
    ) {
      line = previous.line;
      this.recording = previous;
    } else if (line && isDirected(line.text)) {
      const script = line.text;
      const alias = fieldIdentity(run.profile).call || 'Four';
      const receiptEnd = line.end;
      const end = line.born + spanFor(script, alias, receiptEnd - line.born, !!line.tag);
      line = { ...line, script, text: caption(script, alias), end };
      if (line.tag && end > receiptEnd) this.recording = { line, receiptEnd };
    }
    // The wrist cuts speech. A continuing radio line rejoins at its sample offset,
    // without repeating the screen reader announcement or playing an isolated last syllable.
    if (wrist && !run.dead) this.interrupted = true;
    if (!wrist && line && this.interrupted && !run.paused) {
      if (line.end - t < 0.6 && line.born < t - 0.05) line = null;
      else this.interrupted = false;
    }
    const key = line ? [line.who, line.text, line.tag || '', Math.round(1000 * line.born)].join('/') : '';
    const label = line && (line.tag || line.who.endsWith('recorder')) ? 'Playback · ' : '';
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
  return (
    event.kind === 'announce' && /^(?:Venn|Kovac|Adair|Moss|Sound|N\. ILES|S\. OKAFOR|A\. REYES) · /.test(event.text)
  );
}
