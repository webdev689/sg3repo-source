// Client-side radio edit for The Hollow Orbit. Use the mission clock everywhere,
// including pauses. Never feed presentation state back to the simulation or save.
import { captionRows } from './captions.ts';
import type { MissionEvent, MissionState, Step } from '../rules/mission.ts';
import { PassageDialogue } from './passageDialogue.ts';
import { besideFallen } from './records.ts';
import { tagLines } from './scene/shared.ts';
export { tagLines };

type Line = NonNullable<MissionState['note']>;
type Cue = readonly [number, number, string, string];

// Start and end in seconds from the existing shot. Locations stay on screen.
const scenes: Partial<Record<Step, readonly Cue[]>> = {
  survey: [
    [1.85, 5.55, 'Iles', 'Venn, Search Four. All four on the ground.'],
    [5.95, 9.65, 'Reyes', 'Iles, get that roof in the shot. By the bend.'],
    [10, 12.7, 'Iles', 'What’s down there?'],
    [13.05, 16.95, 'Reyes', 'Mum’s house. We left when the river went red.'],
  ],
  descent: [
    [0.55, 3.05, 'Iles', 'Got it, Reyes. Sending it now.'],
    [3.45, 6.85, 'Okafor', 'Venn, there’s a hum coming up through the deck.'],
    [7.18, 10.72, 'Venn', 'Search Four, back out. Okafor, do you copy?'],
  ],
  radio: [
    [0.65, 4.4, 'Venn', 'Search Four, come in. {call}, can you hear me?'],
    [4.75, 7.15, 'You', 'I’m here. Where’s my team?'],
    [7.48, 10.38, 'Venn', 'You’re the first to answer.'],
    [10.68, 12.95, 'You', 'I still hear it. That hum.'],
  ],
  breach: [
    [2.8, 5.35, 'Venn', 'Skitterlings. Keep clear of those vents.'],
    [6.12, 8.05, 'You', 'Someone’s in there.'],
    [8.1, 9.16, 'Venn', 'Back up!'],
    [9.68, 13.08, 'Venn', 'Husks. That’s what the Lattice does to people.'],
  ],
  exit: [[2.95, 6.95, 'Venn', 'Outer lock’s opening. Get out of that hull.']],
  emerge: [
    [0.98, 3.4, 'You', 'The photo. Where do I send it?'],
    [3.6, 5.98, 'Venn', 'Reyes’s old address still works.'],
  ],
  pad: [[0.1, 4.8, 'Venn', 'Blue ring’s cold. Bring up both ground relays.']],
  siege: [
    [0, 3.8, 'Venn', 'The transmat’s charging. Hold the ring.'],
    [10.2, 13.5, 'Venn', 'Another wave. Fletcher’s on the way.'],
  ],
  strafe: [[0, 3.8, 'Venn', 'Fletcher inbound. Stay clear of the pass!']],
  extract: [[0, 4.35, 'Venn', 'Ring’s live. Step in and key the transmat.']],
};

// The Venn performance and the tag reader share the 4.3 s mark. The last
// sentence stays on screen through the salute. An absent tag proves no death.
export const reports = [
  'Sit down. Take a breath. Who was with you when the line went dead?',
  'Iles. When you’re ready, show me where you found the tag.',
  'Okafor. Was that the last voice you heard on the net?',
  'Iles and Okafor. Where did you last see Reyes?',
  'Reyes. I’ll take the tag to the family myself.',
  'Iles and Reyes. When did you last hear from Okafor?',
  'Okafor and Reyes. When did you last see Iles?',
  'Iles. Okafor. Reyes. I’ll tell their families myself.',
] as const;

const tape = [
  ['Okafor  /  West recorder', 'Found the first boarding reports. Every Deep Reach ship came in empty.'],
  ['Reyes  /  East recorder', 'Got it, Iles. Look at that. Mum’s blue sheet’s still on the line.'],
] as const;

function at(run: MissionState, a: number, b: number, who: string, text: string): Line | null {
  if (run.age < a || run.age >= b) return null;
  return { who, text, born: run.t - run.age + a, end: run.t - run.age + b, tag: null };
}

function cinematic(run: MissionState): Line | null {
  if (run.step === 'meeting') {
    return (
      at(run, 0.36, 4, 'Venn', 'Easy. Let me get a look at you.') ??
      at(run, 4.3, 9.95, 'Venn', reports[run.profile.tags & 7]!)
    );
  }
  const beats = scenes[run.step];
  if (beats) {
    for (const [start, stop, who, message] of beats) {
      if (run.age < start) return null;
      if (run.age < stop)
        return at(
          run,
          start,
          stop,
          who,
          message.replace('{call}', () => run.profile.alias || 'Four'),
        );
    }
  }
  return null;
}

// Evaluate once per room tick. Only station edges create unscheduled lines.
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

  read(run: MissionState, wrist: boolean): { note: Line | null; say: string } {
    const { age, step, t, note } = run;
    const repeat = step === this.step && age >= this.elapsed;
    if (!repeat) {
      this.step = step;
      this.last = '';
      this.mutedTag = -Infinity;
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
      (note?.who === 'Suit' && step === 'breach') ||
      (note?.who === 'Visor' && (step === 'breach' || step === 'survivors' || step === 'vault'));
    if (note?.tag && (fallen || wrist || run.dead)) this.mutedTag = note.born;
    else if (!note?.tag) this.mutedTag = -Infinity;
    if (pair) {
      const sites = run.sites ?? [];
      const linked = sites.reduce((m, r) => (r.linked ? m | (r.x < 0 ? 1 : 2) : m), 0);
      const added = linked & ~this.mask;
      this.mask = linked;
      if (repeat && added) {
        const side = added & 1 ? 0 : 1;
        const clear = linked === 3;
        const words =
          step === 'survivors'
            ? tape[side]
            : step === 'pad'
              ? [
                  'Venn',
                  clear
                    ? 'Both relays up. Clear the yard and start the transmat.'
                    : 'One relay up. I can see you on my board now.',
                ]
              : [
                  'Venn',
                  clear
                    ? 'Power’s back. Clear the passage and get to the center.'
                    : side === 0
                      ? 'West is up. Go east. Vault the low rail.'
                      : 'East is up. Head west. A frag will open the striped plate.',
                ];
        const duration = step === 'survivors' ? 5.55 : 4.15;
        this.active = null;
        this.copy = step === 'survivors' ? (sites.find((s) => (s.x < 0 ? 0 : 1) === side) ?? null) : null;
        this.pending = { who: words[0], text: words[1], tag: null, born: t, end: t + duration };
      }
    }
    // An archive copy can start as the map closes, but only while the player
    // is still at that recorder. Never restart an interrupted or stale voice.
    const away = this.copy && run.p ? Math.hypot(run.p.x - this.copy.x, run.p.z - this.copy.z) : 0;
    const leftArchive = away > 12;
    if (pair && this.pending && (t - this.pending.born > 2.2 || away > 4.5)) this.pending = null;
    if (pair && this.active && (t >= this.active.end || wrist || leftArchive)) this.active = null;
    if (run.dead || (pair && (fallen || note?.tag))) {
      this.pending = null;
      this.active = null;
    }
    const contact = step === 'breach' && age < 13.28;
    const approach = this.passage.read(run, Boolean(wrist || fallen || contact || notice || note?.tag), this.mask);
    let line: Line | null = null;
    if (run.dead || wrist) {
      line = null;
    } else if (notice && !this.pending && !this.active) {
      line = note;
    } else if (note?.tag && tagLines[note.tag - 1]) {
      if (note.born !== this.mutedTag && t >= note.born && t < note.end)
        line = { ...note, text: tagLines[note.tag - 1]! };
    } else if (step === 'boss') {
      if (note) {
        const replacements: Record<string, string> = {
          'There! The chest is open.': 'Chest is open. Hit it now!',
          'Armor deflected the shot. Hit the amber shoulders.': 'Armor hit. Aim for amber.',
          'Core exposed. Fire at its chest.': 'Core exposed. Fire at the chest.',
          'Skitterlings in the floor. Shoot the pods before they hatch.':
            'Pods on the floor. Shoot them before they hatch.',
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
          this.active = { who: 'Gatling', text: 'Armed. Aim and throw the beacon.', born: t, end: t + 3.9, tag: null };
        }
        line = this.active && t < this.active.end ? this.active : null;
      } else {
        this.active = null;
        if (note?.who === 'Venn' && age < 6.5)
          line = { ...note, text: 'Open Orbitals on your wrist. Arm the Gatling, then throw the beacon.' };
      }
    } else if (step === 'inbound') {
      // Release is 0.66 s into the throw. The lock comes later.
      line = at(run, 0.66, 2.35, 'You', 'Beacon away.');
    } else if (step === 'heavy') {
      // The HUD shows pickup immediately. Leave room for the package to
      // land before the radio cuts in, and stay silent on a quick pickup.
      line = at(run, 2.2, 5.7, 'Venn', 'There’s your drop. Grab the Gatling.');
    } else if (step === 'vault' && note?.who === 'Venn') {
      line = at(run, 1.2, 3.95, 'Venn', 'Through the ring. Keep that Gatling handy.');
    } else if (approach) {
      line = approach;
    } else {
      line = this.mask && pair ? null : cinematic(run);
    }
    // Leave the original comms cues, tutorial controls and save data alone.
    const key = line ? [line.who, line.text, line.tag || ''].join('/') : '';
    const label = line && (line.tag || line.who.endsWith('recorder')) ? 'Playback · ' : '';
    const say = line && key !== this.last ? label + line.who + ' · ' + line.text : '';
    this.last = key;
    return { note: line, say };
  }
}

// The room still sends legacy dialogue alongside its effects. Announce the same
// line as the subtitle, preserving objective, warning and practice events.
export function originalCall(run: MissionState, event: MissionEvent): boolean {
  return (
    !run.profile?.practice &&
    !run.profile?.drill &&
    event.kind === 'announce' &&
    /^(?:Venn|Sound|Visor|Suit|N\. ILES|S\. OKAFOR|A\. REYES) · /.test(event.text)
  );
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
  ctx.fillText(team[who] ?? who.toUpperCase(), x + 13, y + 14);
  ctx.font = '14px Space';
  ctx.fillStyle = '#f0f6f4';
  rows.forEach((row, index) => ctx.fillText(row, x + 13, y + 33 + 18 * index));
  return true;
}
