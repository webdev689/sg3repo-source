import { UI_EXIT } from '../platform/uiMotion.ts';
import { arrive, fadeLine, popAway, stopMotion } from './pageMotion.ts';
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

interface Story {
  item: string | PromotionCard;
  remaining: number;
}
const EXIT_MS = UI_EXIT * 1000;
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

  private exit: ReturnType<typeof setTimeout> | undefined;
  private started: number | null = null;
  private leaving = false;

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
      if (page.hidden) {
        this.pause();
        if (this.leaving) this.next();
      } else if (!this.shown) {
        if (this.told) this.schedule();
        else if (this.waiting.length) this.next();
      }
    });
  }

  /** A warning takes over immediately. Never revive a card that has already popped away. */
  show(line: Line): void {
    this.shown = line;
    this.pause();
    if (this.told && !this.leaving && this.told.remaining > 0) this.waiting.unshift(this.told);
    this.told = null;
    this.leaving = false;
    this.put(WORDS[line]);
  }

  /** Opening Social clears ordinary news. Promotions still need to be seen. */
  news(text: string): void {
    if (text) this.waiting.push({ item: text, remaining: NEWS_MS });
    else {
      this.waiting = this.waiting.filter(({ item }) => typeof item !== 'string');
      if (typeof this.told?.item === 'string') this.told = null;
    }
    if (!this.shown && !this.told) this.next();
  }

  /** One card at a time. A completed upgrade supersedes a pending Workshop prompt for that serial. */
  promote(cards: readonly PromotionCard[]): void {
    const keep = ({ item }: Story) =>
      typeof item === 'string' ||
      (cards.length > 0 && !(item.ready && cards.some((card) => card.serial === item.serial)));
    this.waiting = this.waiting.filter(keep);
    if (this.told && !keep(this.told)) {
      this.releaseCard();
      this.told = null;
    }
    if (cards.length && this.told && typeof this.told.item === 'string') {
      this.pause();
      if (this.told.remaining > 0) this.waiting.unshift(this.told);
      this.told = null;
    }
    const firstLine = this.waiting.findIndex(({ item }) => typeof item === 'string');
    this.waiting.splice(
      firstLine < 0 ? this.waiting.length : firstLine,
      0,
      ...cards.map((item) => ({ item, remaining: PROMOTION_MS })),
    );
    if (!this.shown && !this.told) this.next();
  }

  private pause() {
    clearTimeout(this.timer);
    clearTimeout(this.exit);
    if (this.told && this.started !== null)
      this.told.remaining = Math.max(0, this.told.remaining - (performance.now() - this.started));
    this.started = null;
    this.line.style.setProperty?.('--pr-play', 'paused');
  }

  /** Motion is decorative. The deadline always removes the card, even without an animation callback. */
  private schedule() {
    const story = this.told;
    if (!story || this.line.ownerDocument?.hidden || this.started !== null) return;
    this.started = performance.now();
    const finish = () => {
      if (this.told === story && this.started !== null) this.next();
    };
    this.timer = setTimeout(finish, story.remaining);
    if (typeof story.item === 'string') return;
    this.line.style.setProperty?.('--pr-play', 'running');
    this.exit = setTimeout(
      () => {
        if (this.told !== story || this.started === null) return;
        this.leaving = true;
        popAway(this.line, finish);
      },
      Math.max(0, story.remaining - EXIT_MS),
    );
  }

  private next(): void {
    this.pause();
    if (this.told && typeof this.told.item !== 'string') this.releaseCard();
    this.told = null;
    this.leaving = false;
    while (!this.line.ownerDocument?.hidden && this.waiting.length) {
      this.told = this.waiting.shift()!;
      const { item, remaining } = this.told;
      if (typeof item === 'string') {
        this.put(item);
        Object.assign(this.line.style, NEWS);
      } else {
        try {
          this.present(item, remaining);
        } catch {
          // A bad card cannot hold the live region or block another crew member's promotion.
          this.releaseCard();
          this.told = null;
          continue;
        }
      }
      this.schedule();
      return;
    }
    this.empty();
  }

  private present(card: PromotionCard, remaining: number) {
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
    line.style.setProperty?.('--pr-duration', PROMOTION_MS - EXIT_MS + 'ms');
    line.style.setProperty?.('--pr-delay', remaining - PROMOTION_MS + 'ms');
    // A fresh popover for each promotion stays above native dialogs opened during the previous card.
    if (typeof line.showPopover === 'function' && line.isConnected && !line.matches(':popover-open')) {
      line.popover = 'manual';
      try {
        line.showPopover();
      } catch {
        this.lower();
      }
    }
    card.paint(line);
    arrive(line, true);
  }

  private releaseCard() {
    stopMotion(this.line);
    this.lower();
    this.line.textContent = '';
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
