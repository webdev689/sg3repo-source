import type { Pad, InputEvent } from '../platform/input.ts';
import type { BlurbLine, View } from '../platform/messages.ts';
import type { CourtArchive, Remembrance } from '../platform/courtPulse.ts';
import { calls } from '../platform/lastShiftCalls.ts';
import { records, storyPages } from '../platform/lastShiftRecords.ts';
import { cutOn, amber, muted, paper, glow } from '../mission/scene/watchInk.ts';
import { label } from './courtControls.ts';
import { courtStrip, inside, type Box } from './courtDirectory.ts';

type Ink = OffscreenCanvasRenderingContext2D;
const shelves = ['Fallen', 'Crew rolls', 'Recordings'];
type Page = Remembrance & { lines?: readonly BlurbLine[] };

/** The player's own fallen, the names each roll brought home, and what the recorders kept. A recording rests on its
 *  last line, by the one who stayed. */
export function memorialPages(archive?: CourtArchive) {
  const shown: Page[][] = [archive?.fallen.slice() ?? [], [], []];
  for (const entry of archive?.finds ?? []) {
    const page = storyPages.find(({ id }) => id === entry.id);
    if (!page || page.kind === 'document') continue;
    const subtitle = [entry.world, entry.district].join('  /  ');
    if (page.kind === 'roll') {
      const detail = records[page.place].names.join(', ');
      shown[1]!.push({ title: entry.site, subtitle, detail, note: [page.who, entry.room].join(' · ') });
      continue;
    }
    const lines = calls[page.place].opened.map(([duration, speaker, text]) => {
      return { speaker, text, duration, channel: 'recording' as const };
    });
    const { speaker, text } = lines.at(-1)!;
    shown[2]!.push({ title: speaker, subtitle, detail: text, note: [entry.site, entry.room].join(' · '), lines });
  }
  return shown;
}

export function memorialLayout(view: View) {
  const { left, top, w, h, width } = courtStrip(view);
  // Portrait readers have enough vertical space for larger type and longer lines.
  const portrait = h > w;
  const unit = Math.min(w / (portrait ? 415 : 614), h / 344, 2.25);
  const b = Math.min(w - 16, 664 * unit),
    height = Math.min(h - 14, (portrait ? 460 : 366) * unit);
  const x = left + (w - b) / 2,
    y = top + (h - height) / 2;
  const row = Math.max(44, 42 * unit),
    edge = Math.max(7, 13 * unit),
    span = b - 2 * edge;
  const buttons: Box[] = [0, 1, 2].map((i) => ({
    x: x + edge + (i * span) / 3,
    y: y + 48 * unit,
    w: span / 3,
    h: row,
  }));
  const foot = y + height - row - edge;
  for (const [offset, fraction] of [
    [0, 0.18],
    [0.18, 0.18],
    [0.36, 0.41],
    [0.77, 0.23],
  ] as const)
    buttons.push({ x: x + edge + span * offset, y: foot, w: span * fraction, h: row });
  return { width, unit, x, y, b, height, buttons, edge, foot };
}

export class CourtMemorial {
  private pages: Page[][] = memorialPages();
  private data: CourtArchive | undefined;
  private tab = 0;
  private index = 0;
  private pressed: { id: number; button: number } | undefined;
  private previous: readonly boolean[] = [];
  /** How long the line being played has left, and which line it is. */
  private playing = 0;
  private turn = 0;
  private respect = 0;
  active = false;
  get page() {
    return this.pages[this.tab]?.[this.index];
  }
  get honoring() {
    return this.respect > 0;
  }
  private readonly say: (line: BlurbLine | null) => void;
  private readonly announce: (text: string) => void;
  constructor(say: (line: BlurbLine | null) => void, announce: (text: string) => void) {
    this.say = say;
    this.announce = announce;
  }
  update(data?: CourtArchive) {
    const before = this.page;
    this.data = data;
    this.pages = memorialPages(data);
    this.index = Math.min(this.index, Math.max(0, this.pages[this.tab]!.length - 1));
    const after = this.page;
    if (
      this.active &&
      (before?.title !== after?.title ||
        before?.detail !== after?.detail ||
        before?.subtitle !== after?.subtitle ||
        before?.note !== after?.note)
    ) {
      this.suspend();
      this.read();
    }
  }
  open(pad: Pad | null) {
    this.tab = 0;
    this.index = 0;
    this.active = true;
    this.previous = pad?.pressed ?? [];
    this.pressed = undefined;
    this.read();
  }
  private read() {
    const page = this.page;
    this.announce(
      [shelves[this.tab], page?.title, page?.subtitle, page?.detail, page?.note].filter(Boolean).join('. '),
    );
  }
  private silence() {
    if (this.playing > 0) this.say(null);
    this.playing = 0;
  }
  private play(turn: number) {
    const line = this.page?.lines?.[turn];
    if (!line) return;
    this.turn = turn;
    this.playing = line.duration;
    this.say(line);
    this.announce(line.speaker + '. ' + line.text);
  }
  suspend() {
    this.silence();
    this.respect = 0;
    this.pressed = undefined;
  }
  close() {
    this.suspend();
    this.active = false;
  }
  private act(button: number) {
    if (button === 6) return this.close();
    if ((button === 3 || button === 4) && this.pages[this.tab]!.length < 2) return;
    if (button === 5) {
      if (this.page?.lines) {
        if (this.playing) this.silence();
        else this.play(0);
      } else if (this.tab !== 2) {
        this.announce('Paying respects.');
        this.respect = 1.44;
      }
      return;
    }
    this.silence();
    this.respect = 0;
    if (button <= 2) {
      this.tab = button;
      this.index = 0;
    } else {
      const n = this.pages[this.tab]!.length;
      this.index = n ? (this.index + n + (button === 3 ? -1 : 1)) % n : 0;
    }
    this.read();
  }
  step(events: readonly InputEvent[], pad: Pad | null, view: View, dt: number) {
    const spoken = this.playing > 0;
    this.playing = Math.max(0, this.playing - dt);
    if (spoken && !this.playing) this.play(this.turn + 1);
    this.respect = Math.max(0, this.respect - dt);
    const tab = (dir: number) => (this.tab + dir + 3) % 3;
    const actions: Record<string, number> = {
      ArrowUp: tab(-1),
      ArrowDown: tab(1),
      Tab: tab(1),
      ArrowLeft: 3,
      ArrowRight: 4,
      Enter: 5,
      ' ': 5,
      e: 5,
      E: 5,
      Escape: 6,
      Backspace: 6,
      q: 6,
      Q: 6,
    };
    const { buttons } = memorialLayout(view);
    let hit: number | undefined;
    for (const event of events) {
      if (event.kind === 'blur') {
        this.previous = pad?.pressed ?? [];
        return this.suspend();
      }
      if (event.kind === 'key' && event.down && !event.repeat) hit = actions[event.key];
      if (event.kind === 'pointer') {
        const button = buttons.findIndex((b) => inside(b, event.x, event.y));
        if (event.phase === 'down' && event.button === 0) this.pressed = { id: event.id, button };
        if (event.id === this.pressed?.id && (event.phase === 'up' || event.phase === 'cancel')) {
          if (event.phase === 'up' && button >= 0 && button === this.pressed.button) hit = button;
          this.pressed = undefined;
        }
      }
      if (hit !== undefined) break;
    }
    if (pad?.standard)
      for (const [key, action] of [
        [1, 6],
        [9, 6],
        [12, tab(-1)],
        [13, tab(1)],
        [4, tab(-1)],
        [5, tab(1)],
        [14, 3],
        [15, 4],
        [0, 5],
      ] as const)
        if (pad.pressed[key] && !this.previous[key]) {
          hit = action;
          break;
        }
    this.previous = pad?.pressed ?? [];
    if (hit !== undefined) this.act(hit);
  }
  paint(ctx: Ink, pixels: number, view: View, touch: boolean, pad: boolean, large = false) {
    const { width, x, y, b, height, unit: letterScale, edge, buttons, foot } = memorialLayout(view);
    const page = this.page,
      line = this.playing ? page?.lines?.[this.turn] : undefined,
      n = this.pages[this.tab]!.length;
    const unavailable = !this.data || (this.tab ? this.data.missingEvidence : this.data.missingCrew);
    const t = this.tab,
      centreX = x + b / 2;
    ctx.save();
    ctx.scale(pixels / width, pixels / width);
    ctx.fillStyle = '#020912aa';
    ctx.fillRect(0, 0, width, view.height / view.ratio);
    cutOn(ctx, x, y, b, height, 9 * letterScale, '#0b1824f7', '#73929a');
    const strip = buttons[0]!;
    const left = x + edge;
    label(
      ctx,
      'SOL COURT    /    MEMORIAL',
      left + letterScale * 5,
      y + 24 * letterScale,
      23 * letterScale,
      paper,
      b * 0.6,
      'Barlow',
    );
    label(
      ctx,
      n ? this.index + 1 + '  /  ' + n : '—',
      x + b - edge - 4 * letterScale,
      y + 24 * letterScale,
      14 * letterScale,
      amber,
      b * 0.27,
      'DM',
      'right',
    );
    const action =
      t === 2
        ? this.playing
          ? 'Stop'
          : page?.lines
            ? 'Play recording'
            : 'No audio'
        : this.honoring
          ? 'In remembrance'
          : 'Pay respects';
    const titles = [
      ...shelves,
      '‹ Prev',
      'Next ›',
      (touch ? '' : pad ? 'A   ' : 'E   ') + action,
      (touch ? '' : pad ? 'B  ' : 'Esc  ') + 'Close',
    ];
    for (const [i, box] of buttons.entries()) {
      const active = i === t || (i === 5 && (!!this.playing || this.honoring));
      const disabled = (i === 5 && t === 2 && !page?.lines) || ((i === 3 || i === 4) && n < 2);
      cutOn(
        ctx,
        box.x + 2,
        box.y + 2,
        box.w - 4,
        box.h - 4,
        4 * letterScale,
        active ? '#23484c' : '#102a39',
        active ? glow : '#365262',
      );
      label(
        ctx,
        titles[i]!,
        box.x + box.w / 2,
        box.y + box.h / 2,
        Math.max(11, 14 * letterScale),
        disabled ? muted : active ? glow : paper,
        box.w - 12,
        'Space',
        'center',
      );
    }
    const top = strip.y + strip.h,
      span = foot - top,
      limit = b - edge * 3;
    const text = (
      words: string,
      fraction: number,
      size: number,
      color: string,
      face: 'Barlow' | 'Space' | 'DM' = 'Space',
    ) => label(ctx, words, centreX, top + span * fraction, size * letterScale, color, limit, face, 'center');
    if (!page) {
      text(
        unavailable
          ? 'Records unavailable'
          : ['No names on this watch', 'No crew rolls recovered', 'No recordings recovered'][t]!,
        0.41,
        26,
        paper,
        'Barlow',
      );
      text(
        unavailable
          ? 'The archive could not be read.'
          : t
            ? 'Copies recovered on Expeditions appear here.'
            : 'For those who never made it home.',
        0.61,
        15,
        muted,
      );
    } else {
      text(page.subtitle.toUpperCase(), 0.12, 12, amber, 'DM');
      ctx.save();
      ctx.translate(0, letterScale * 1.5);
      const title = line?.speaker ?? page.title;
      text(title, 0.305, 32, '#020810', 'Barlow');
      ctx.restore();
      text(title, 0.305, 32, '#f2dfbe', 'Barlow');
      const size = (large ? 19 : 16) * letterScale;
      ctx.font = size + 'px Space, sans-serif';
      const lines = [''];
      for (const word of (line?.text ?? page.detail).split(' ')) {
        const tail = (lines.at(-1) + ' ' + word).trim();
        if (ctx.measureText(tail).width > limit && lines.length < (height > b ? 4 : 3)) lines.push(word);
        else lines[lines.length - 1] = tail;
      }
      lines.forEach((textLine, i) =>
        text(
          textLine,
          0.605 + (i - (lines.length - 1) / 2) * (lines.length > 3 ? 0.095 : 0.122),
          size / letterScale,
          paper,
        ),
      );
      text(page.note, 0.866, 14, muted);
    }
    if (line) {
      ctx.fillStyle = glow;
      ctx.fillRect(
        left,
        foot - 3 * letterScale,
        (b - 2 * edge) * (1 - this.playing / line.duration),
        1.5 * letterScale,
      );
    }
    ctx.restore();
  }
}
