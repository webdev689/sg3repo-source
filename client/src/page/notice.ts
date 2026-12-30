import { arrive, fadeLine } from './pageMotion.ts';
// The page's one live region stands empty from the start. A fault must be able to speak even when the game stops.
import { type Line, WORDS } from '../platform/words.ts';

export const NEWS_MS = 9000;
export const PROMOTION_MS = 5400;
export const promotionTop = 'max(env(safe-area-inset-top), min(11vh, 6rem, max(2vh, 50vh - 10rem)))';

/** Keep the heavy crew and armory renderers out of the title's initial download. */
export interface PromotionCard {
  readonly serial?: string;
  readonly ready: boolean;
  paint(line: HTMLElement): void;
}

type CardArt =
  { portrait(canvas: HTMLCanvasElement): Promise<void>; fallback: string } | { gun(fallback: string): Promise<string> };

/** Only this live region writes to the page. An old art request may never replace a later card. */
export function promotionPainter(panel: () => string, art?: CardArt): PromotionCard['paint'] {
  return (line) => {
    line.innerHTML = panel();
    if (!art) return;
    if ('portrait' in art) {
      const canvas = line.querySelector('canvas')!;
      void art.portrait(canvas).catch(() => {
        if (canvas.isConnected) canvas.outerHTML = art.fallback;
      });
    } else {
      const fit = line.querySelector('.prFit')!;
      void art
        .gun(fit.innerHTML)
        .then((sprite) => {
          if (fit.isConnected) fit.innerHTML = sprite;
        })
        .catch(() => {
          // Keep the foundry insignia and serial when the catalog is offline.
        });
    }
  };
}

type Story = string | PromotionCard;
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
  private readonly line: HTMLElement;
  private shown: Line | null = null;
  private told: Story | null = null;
  private waiting: Story[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(page: Document) {
    const line = page.createElement('div');
    line.setAttribute('role', 'status');
    line.setAttribute('aria-atomic', 'true');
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
      zIndex: '10',
    });
    page.body.append(line);
    this.line = line;
    page.addEventListener?.('visibilitychange', () => {
      if (page.hidden) clearTimeout(this.timer);
      else if (this.told !== null) this.schedule();
    });
  }

  /** A blocking line interrupts either kind of news. Resume the interrupted item once it clears. */
  show(line: Line): void {
    this.shown = line;
    clearTimeout(this.timer);
    if (this.told !== null) this.waiting.unshift(this.told);
    this.told = null;
    this.put(WORDS[line]);
  }

  /** Opening Social clears ordinary news. Promotions still need to be seen. */
  news(text: string): void {
    if (text) this.waiting.push(text);
    else {
      this.waiting = this.waiting.filter((item) => typeof item !== 'string');
      if (typeof this.told === 'string') this.told = null;
    }
    if (!this.shown && this.told === null) this.next();
  }

  /** One card at a time. A completed upgrade supersedes a pending Workshop prompt for that serial. */
  promote(cards: readonly PromotionCard[]): void {
    const keep = (item: Story) =>
      typeof item === 'string' ||
      (cards.length > 0 && !(item.ready && cards.some((card) => card.serial === item.serial)));
    this.waiting = this.waiting.filter(keep);
    if (this.told !== null && !keep(this.told)) this.told = null;
    // Show the result of a purchase immediately, even if social news was already on screen.
    if (cards.length && typeof this.told === 'string') {
      this.waiting.unshift(this.told);
      this.told = null;
    }
    const firstLine = this.waiting.findIndex((item) => typeof item === 'string');
    this.waiting.splice(firstLine < 0 ? this.waiting.length : firstLine, 0, ...cards);
    if (!this.shown && this.told === null) this.next();
  }

  private schedule() {
    clearTimeout(this.timer);
    if (this.line.ownerDocument?.hidden) return;
    this.timer = setTimeout(() => this.next(), typeof this.told === 'string' ? NEWS_MS : PROMOTION_MS);
  }

  private next(): void {
    clearTimeout(this.timer);
    this.told = this.waiting.shift() ?? null;
    if (this.told === null) return this.empty();
    if (typeof this.told === 'string') {
      this.put(this.told);
      Object.assign(this.line.style, NEWS);
    } else {
      const line = this.line;
      Object.assign(line.style, AT_FOOT, {
        top: promotionTop,
        bottom: 'auto',
        margin: '0 auto',
        width: 'fit-content',
        padding: '0',
        background: 'none',
        border: 'none',
        overflow: 'visible',
      });
      // A manual popover paints above the native Workshop dialog without moving its focus or intercepting input.
      if (typeof line.showPopover === 'function' && line.isConnected && !line.matches(':popover-open')) {
        line.popover = 'manual';
        try {
          line.showPopover();
        } catch {
          // During a page transition the top layer may be unavailable. Keep the ordinary fixed overlay.
          this.lower();
        }
      }
      this.told.paint(line);
      arrive(line, true);
    }
    this.schedule();
  }

  clear(line: Line): void {
    if (this.shown !== line) return;
    this.shown = null;
    this.next();
  }

  private lower() {
    if (this.line.popover === 'manual') this.line.popover = null;
    this.line.style.overflow = '';
  }

  private put(text: string): void {
    this.lower();
    this.line.textContent = text;
    arrive(this.line);
    Object.assign(this.line.style, AT_FOOT, {
      padding: '12px',
      paddingBottom: 'calc(12px + env(safe-area-inset-bottom))',
      background: '#000',
    });
  }

  private empty(): void {
    fadeLine(this.line, () => {
      this.lower();
      this.line.textContent = '';
      Object.assign(this.line.style, AT_FOOT, { padding: '0', background: 'none' });
    });
  }
}
