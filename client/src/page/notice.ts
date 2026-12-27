import { arrive, fadeLine } from './pageMotion.ts';
// The page's one line of words, and the one region a screen reader hears. The game shows what it must say here
// because the canvas cannot: once the game's thread has stopped nothing draws on it, and before it starts nothing has.
// The region stands in the page from the start, empty, as a screen reader hears only a change to a region it knew.
import { type Line, WORDS } from '../platform/words.ts';

/** How long news stays, milliseconds. */
export const NEWS_MS = 9000;

/** Where a line stands, across the page's foot; and news, in a card in the menus' colours under the compass. */
const AT_FOOT = { top: '', bottom: '0', width: '', maxWidth: '', margin: '0', border: '' };
const NEWS = {
  top: '18%',
  bottom: '',
  width: 'fit-content',
  maxWidth: 'min(88vw, 30em)',
  margin: '0 auto',
  border: '1px solid #ffc56a',
  padding: '10px 16px',
  background: '#0a1724e6',
};

export class Notice {
  private readonly line: HTMLParagraphElement;
  private shown: Line | null = null;
  /** The news up now, and what waits for it, or for a line, to go. */
  private told: string | null = null;
  private waiting: string[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(page: Document) {
    const line = page.createElement('p');
    line.setAttribute('role', 'status');
    // Plain and readable over whatever the canvas shows, not art direction; it never takes the mouse from the canvas.
    Object.assign(line.style, {
      position: 'fixed',
      left: '0',
      right: '0',
      ...AT_FOOT,
      boxSizing: 'border-box',
      font: '16px Space, system-ui, sans-serif',
      textAlign: 'center',
      color: '#fff',
      pointerEvents: 'none',
    });
    page.body.append(line);
    this.line = line;
  }

  /** Shows and announces `line`, in place of any before it. */
  show(line: Line): void {
    this.shown = line;
    // News it cuts short is told again once it is gone.
    if (this.told !== null) this.waiting.unshift(this.told);
    this.told = null;
    this.put(WORDS[line]);
  }

  /** Shows and announces `text` for a while in a card clear of the game's own words, once any news before it has had
   *  its while and no line is up, as what stops the game is never hidden by news. No text takes all of it away. */
  news(text: string): void {
    if (text) this.waiting.push(text);
    else [this.waiting, this.told] = [[], null];
    if (!this.shown && this.told === null) this.next();
  }

  private next(): void {
    clearTimeout(this.timer);
    this.told = this.waiting.shift() ?? null;
    if (this.told === null) return this.empty();
    this.put(this.told);
    Object.assign(this.line.style, NEWS);
    this.timer = setTimeout(() => {
      if (!this.shown) this.next();
    }, NEWS_MS);
  }

  /** Takes `line` away, if it is the one shown: a line shown after it stays. */
  clear(line: Line): void {
    if (this.shown !== line) return;
    this.shown = null;
    this.next();
  }

  private put(text: string): void {
    this.line.textContent = text;
    arrive(this.line);
    // Clear of a phone's home bar, which a page that fills the screen reaches.
    Object.assign(this.line.style, AT_FOOT, {
      padding: '12px',
      paddingBottom: 'calc(12px + env(safe-area-inset-bottom))',
      background: '#000',
    });
  }

  private empty(): void {
    fadeLine(this.line, () => {
      this.line.textContent = '';
      Object.assign(this.line.style, AT_FOOT, { padding: '0', background: 'none' });
    });
  }
}
