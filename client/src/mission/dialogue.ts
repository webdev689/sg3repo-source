// Client-side radio edit for The Hollow Orbit. Use the mission clock everywhere,
// including pauses. Never feed presentation state back to the simulation or save.
import { fieldIdentity } from '../platform/fieldIdentity.ts';
import { caption, isDirected, spanFor } from '../platform/directions.ts';
import { captionRows } from './captions.ts';
import type { MissionEvent, MissionState, Step } from '../rules/mission.ts';
import { rescueLine } from './rescueDialogue.ts';
import { PassageDialogue } from './passageDialogue.ts';
import { besideFallen, recorderRange, replaySite } from './records.ts';
import { dustClears } from './scene/intake.ts';
import { ringRadius, ringZ } from './scene/guidance.ts';
// Performed recordings are local to the client. The room's tag records stay intact.
export const tagLines = [
  'Reyes? I don’t want to die in here. Please, I don’t want to *Lattice screeching and human scream*',
  'I took the headset off. How the hell can I still hear it?',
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
    [1.85, 5.55, 'Iles', 'Venn, Search Four. We found a way in.'],
    [5.95, 9.65, 'Reyes', 'Iles, put your light back on the hatch.'],
    [10, 12.7, 'Iles', 'What, the scratches?'],
    [13.05, 16.95, 'Reyes', 'They’re on the inside. Don’t turn that wheel.'],
  ],
  descent: [
    [0.55, 3.05, 'Iles', 'Reyes, it’s turning on its own.'],
    [3.45, 6.85, 'Okafor', '*hum* You hear that?'],
    [7.18, 10.72, 'Venn', 'Search Four, pull back. Iles? Answer me.'],
  ],
  radio: [
    [0.65, 4.4, 'Venn', 'Search Four, come in. {call}, do you read?'],
    [4.75, 7.15, 'You', 'I’m here. Did the others get out?'],
    [7.48, 10.38, 'Venn', 'You’re the first to answer. Can you walk?'],
    [10.68, 12.95, 'You', 'Yeah. I still hear that hum.'],
  ],
  breach: [
    [2.8, 5.35, 'Venn', 'Skitterlings! Watch the vents.'],
    [6.48, 8.05, 'You', 'Someone’s knocking. Iles?'],
    [8.1, 9.16, 'Venn', 'Back up!'],
    [9.68, 13.08, 'Venn', 'Husks. The Lattice got to them.'],
  ],
  exit: [[2.95, 6.95, 'Venn', 'Outer lock’s opening. I’ll bring you up.']],
  emerge: [
    [1.34, 3.59, 'You', 'Venn, are those your people?'],
    [3.76, 5.98, 'Venn', 'No. My crew’s on the ship.'],
  ],
  pad: [
    [0.1, 2.8, 'Venn', 'Dorset rifles! Get behind cover.'],
    [3.1, 6.7, 'Venn', 'Can’t get a lock. Bring up both ground relays.'],
  ],
  siege: [
    [0, 3.8, 'Venn', 'Transmat’s charging. Keep moving.'],
    [10.2, 13.5, 'Venn', 'Watch your flanks. Fletcher’s on the way.'],
    [15.1, 18.65, 'Venn', 'Three Panthers on the road. They’re turning in.'],
    [21, 22.8, 'Venn', 'Guns on the ring!'],
  ],
  strafe: [[0.27, 3.8, 'Venn', 'Fletcher’s on them. Get back to the ring.']],
  extract: [[0, 4.35, 'Venn', 'Ring’s live. Step in and key the transmat.']],
};

// The Venn performance and the tag reader share the 4.3 s mark. The last
// sentence stays on screen through the salute. An absent tag proves no death.
export const reports = [
  'I’ll leave their channel open. Sit with me a minute.',
  'Iles. His family’s kept every tag since Sol. I’ll get this one home.',
  'Okafor. I can still hear him telling me to fix that radio.',
  'Iles and Okafor. Leave the set on. Reyes might still call.',
  'That’s Reyes’s. I’ll take it to his family myself.',
  'Iles and Reyes. I should’ve called them back sooner.',
  'Okafor and Reyes. You can let go now. I’ve got them.',
  'Iles. Okafor. Reyes. I’ll make the calls. You sit down.',
] as const;

const tape = [
  ['Okafor  /  West recorder', 'Every Deep Reach ship came back empty. So who opened the hatch?'],
  ['Reyes  /  East recorder', 'I lost the rookie. Iles, get that light back on. I can’t see.'],
] as const;

function at(run: MissionState, a: number, b: number, who: string, text: string): Line | null {
  if (run.age < a || run.age >= b) return null;
  return { who, text, born: run.t - run.age + a, end: run.t - run.age + b, tag: null };
}

// The officer's face and the voice use the same script, tag branch and shot clock.
export function debrief(t: number, mask: number): Cue | null {
  if (t >= 0.36 && t < 4) return [0.36, 4, 'Venn', 'Easy, {call}. You’re on the Iron Vow.'];
  if (t >= 4.3 && t < 9.95) return [4.3, 9.95, 'Venn', reports[mask & 7]!];
  return null;
}

// The channel has a voice before the player has given the commander a face.
// On the bridge the callsign belongs to the soldier who just came through the ring.
const expedition: Partial<Record<Step, readonly Cue[]>> = {
  survey: [[1.85, 5.55, 'Iles', 'Command, Search Four. We found a way in.'], ...scenes.survey!.slice(1)],
  emerge: [
    [1.34, 3.59, 'You', 'Commander, are those ours?'],
    [3.76, 5.98, 'Venn', 'No. Get off the ridge.'],
  ],
};

function cinematic(run: MissionState): Line | null {
  if (run.step === 'meeting') {
    if (run.profile.intro && run.age < 4.3)
      return at(run, 0.36, 4, 'Venn', 'At ease, {call}. I heard you trying to bring Hale back.');
    const line = debrief(run.age, run.profile.tags);
    return line && at(run, ...line);
  }
  const beats = (run.profile?.intro && expedition[run.step]) || scenes[run.step];
  if (beats) {
    for (const [start, stop, who, message] of beats) {
      if (run.age < start) return null;
      if (run.age < stop) return at(run, start, stop, who, message);
    }
  }
  return null;
}

function breakerCall(run: MissionState, west: boolean, both: boolean) {
  if (both)
    return run.host?.some((enemy) => enemy.hp > 0)
      ? 'Power’s back. Clear the passage to the center.'
      : 'Power’s back. Take the center passage.';
  if (west) return 'West is up. Go east. Vault the low rail.';
  return run.walls?.some((w) => w.kind === 'frag' && w.broken < 0)
    ? 'East is up. Head west. Frag the striped seal.'
    : 'East is up. The west seal’s open. Hit the breaker.';
}

function yardCall(west: boolean, both: boolean, blocked: boolean) {
  if (both)
    return blocked ? 'Both relays up. Clear out the last riflemen.' : 'Both relays up. Start the transmat at the ring.';
  return west ? 'One relay up. The other’s east of the ring.' : 'One relay up. Head west for the other.';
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
  private last = '';
  private interrupted = false;
  private guarded = false;
  private atRing = false;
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
    const { age, step, t, note } = run;
    const repeat = step === this.step && age >= this.elapsed;
    if (!repeat) {
      this.recording = null;
      this.step = step;
      this.last = '';
      this.interrupted = false;
      this.guarded = false;
      // A recorder command can span adjoining rooms. Keep an interrupted tag
      // muted until the original receipt expires, even on that boundary.
      this.atRing =
        (step === 'strafe' || step === 'extract') && !!run.p && Math.hypot(run.p.x, run.p.z - ringZ) < ringRadius(step);
      this.mask = 0;
      this.passage = new PassageDialogue();
      this.copy = null;
      this.pending = null;
      this.active = null;
    }
    this.elapsed = age;
    if (run.profile?.drill || run.profile?.practice) return { note, say: '' };
    const pair = step === 'breach' || step === 'survivors' || step === 'pad';
    const fallen = (step === 'breach' || step === 'survivors' || step === 'vault') && besideFallen(run);
    // Field notices are unvoiced. Let the room identify the source, without
    // parsing the caption text or turning a receipt into a speaker.
    const notice =
      note?.who === 'Suit' ||
      (note?.who === 'Visor' && (!!run.rack || step === 'breach' || step === 'survivors' || step === 'vault'));
    if (note?.tag && (fallen || wrist || run.dead)) this.mutedTag = note.born;
    else if (!note?.tag) this.mutedTag = -Infinity;
    if (pair) {
      const sites = run.sites ?? [];
      const linked = sites.reduce((m, r) => (r.linked ? m | (r.x < 0 ? 1 : 2) : m), 0);
      const added = linked & ~this.mask;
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
          text: 'Yard’s clear. Start the transmat at the ring.',
          tag: null,
          born: t,
          end: t + 3.6,
        };
      } else if (repeat && added) {
        const west = !!(added & 1);
        if (step === 'survivors') {
          const site = sites.find((site) => site.linked && site.x < 0 === west);
          if (site) this.queueTape(site, t);
        } else {
          const text = step === 'pad' ? yardCall(west, linked === 3, blocked) : breakerCall(run, west, linked === 3);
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
    const contact = step === 'breach' && age < 13.28;
    const approach = this.passage.read(run, Boolean(fallen || contact || notice || note?.tag), this.mask, wrist);
    let line: Performed | null = null;
    if (run.dead || wrist) {
      line = null;
    } else if (step === 'search' && run.rescue && run.rescue.phase !== 'done') {
      line = rescueLine(run);
    } else if (notice && !this.pending && !this.active) {
      // The room now schedules the reveal after the smoke. Keep its original
      // clock and yield the caption to the weapon prompt at a mount.
      const rack = run.rack;
      if (step === 'search' && note?.who === 'Visor' && rack && rack.broken >= 0) {
        if (rack.near < 0 && rack.broken >= dustClears) line = note;
      } else line = note;
    } else if (note?.tag && tagLines[note.tag - 1]) {
      if (note.born !== this.mutedTag && t >= note.born && t < note.end)
        line = { ...note, text: tagLines[note.tag - 1]! };
    } else if (step === 'survivors' && note?.who === 'Venn' && run.host?.some((foe) => foe.flicker)) {
      // The gallery warning follows first contact, independent of passage briefings.
      if (t >= note.born && t < note.end) line = note;
    } else if (step === 'boss') {
      if (note) {
        const replacements: Record<string, string> = {
          'There! The chest is open.': 'Chest is open. Hit it now!',
          'Armor deflected the shot. Hit the amber shoulders.': 'Aim for the amber shoulders.',
          'Core exposed. Fire at its chest.': 'Core’s open! Hit the chest.',
        };
        line = { ...note, text: replacements[note.text] ?? note.text };
      }
    } else if (pair && (this.pending || this.active)) {
      if (this.pending && !run.paused) {
        const queued = this.pending;
        this.pending = null;
        this.active = { ...queued, born: t, end: t + (queued.end - queued.born) };
      }
      line = this.active;
    } else if (step === 'throw') {
      if (run.support?.selected === 1) {
        if (!this.active && !wrist) {
          this.active = { who: 'Gatling', text: 'Armed. Aim down the lane.', born: t, end: t + 3.9, tag: null };
        }
        line = this.active && t < this.active.end ? this.active : null;
      } else {
        this.active = null;
        if (note?.who === 'Venn' && age < 6.5)
          line = { ...note, text: 'Aim down the lane. Open Orbitals and choose Gatling to call it in.' };
      }
    } else if (step === 'inbound') {
      // Release is 0.66 s into the throw. The lock comes later.
      line = at(run, 0.66, 2.35, 'You', 'Beacon away.');
    } else if (step === 'heavy') {
      // The HUD shows pickup immediately. Leave room for the package to
      // land before the radio cuts in, and stay silent on a quick pickup.
      line = at(run, 2.2, 5.7, 'Venn', 'It’s down. Grab the Gatling.');
    } else if (step === 'vault' && note?.who === 'Venn') {
      line = at(run, 1.2, 3.95, 'Venn', 'Through the ring. Keep the Gatling up.');
    } else if (this.atRing && step === 'strafe') {
      line = at(run, 0.27, 3.8, 'Venn', 'Fletcher’s overhead. Hold at the ring.');
    } else if (this.atRing && step === 'extract') {
      line = at(run, 0, 4.35, 'Venn', 'Ring’s live. Key the transmat. I’ve got you.');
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
  if (run.profile?.practice || run.profile?.drill) return false;
  if (event.kind === 'fx') return event.name === 'comm';
  return event.kind === 'announce' && /^(?:Venn|Sound|Visor|Suit|N\. ILES|S\. OKAFOR|A\. REYES) · /.test(event.text);
}

const team: Record<string, string> = {
  Iles: 'N. ILES    /    SCOUT',
  Reyes: 'A. REYES    /    MEDIC',
  Okafor: 'S. OKAFOR    /    SIGNALS',
  Venn: 'CMDR VENN    /    IRON VOW',
  You: 'YOU    /    SEARCH 04',
};

// Keep the location slug and the skip control readable on both aspect ratios.
export function drawFlightLine(
  ctx: OffscreenCanvasRenderingContext2D,
  w: number,
  h: number,
  step: Step,
  who: string,
  text: string,
  unidentified = false,
): boolean {
  if (step !== 'survey' && step !== 'descent' && step !== 'emerge') return false;
  ctx.font = '14px Space';
  const width = Math.min(Math.max(170, w - 200), Math.ceil(Math.max(292, ctx.measureText(text).width + 30)));
  const rows = captionRows(ctx, text, width - 26),
    height = 41 + 18 * (rows.length - 1);
  const x = Math.round((w - width) / 2),
    y = h - 27 - height;
  const ink = who === 'Venn' ? '#92e2df' : '#edbf81';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#060e19ed';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = ink;
  ctx.fillRect(x, y, 2, height);
  ctx.font = '10px DM';
  const label = unidentified && who === 'Venn' ? 'COMMANDER    /    ORBITAL LINK' : (team[who] ?? who.toUpperCase());
  ctx.fillText(label, x + 13, y + 14);
  ctx.font = '14px Space';
  ctx.fillStyle = '#f0f6f4';
  rows.forEach((row, index) => ctx.fillText(row, x + 13, y + 33 + 18 * index));
  return true;
}
