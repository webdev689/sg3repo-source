// The page's one line of words, and the one region a screen reader hears. The game shows what it must say here
// because the canvas cannot: once the game's thread has stopped nothing draws on it, and before it starts nothing has.
// The region stands in the page from the start, empty, as a screen reader hears only a change to a region it knew.
import { type Line, WORDS } from '../platform/words.ts';

export class Notice {
  private readonly line: HTMLParagraphElement;
  private shown: Line | null = null;

  constructor(page: Document) {
    const line = page.createElement('p');
    line.setAttribute('role', 'status');
    // Plain and readable over whatever the canvas shows, not art direction; it never takes the mouse from the canvas.
    Object.assign(line.style, {
      position: 'fixed',
      left: '0',
      right: '0',
      bottom: '0',
      margin: '0',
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
    this.line.textContent = WORDS[line];
    // Clear of a phone's home bar, which a page that fills the screen reaches.
    Object.assign(this.line.style, {
      padding: '12px',
      paddingBottom: 'calc(12px + env(safe-area-inset-bottom))',
      background: '#000',
    });
  }

  /** Takes `line` away, if it is the one shown: a line shown after it stays. */
  clear(line: Line): void {
    if (this.shown !== line) return;
    this.shown = null;
    this.line.textContent = '';
    Object.assign(this.line.style, { padding: '0', background: 'none' });
  }
}
