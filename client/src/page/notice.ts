import type { PlayerNews } from '../platform/playerNews.ts';
import { UI_EXIT } from '../platform/uiMotion.ts';
import { arrive, fadeLine, popAway, slideNews, stopMotion } from './pageMotion.ts';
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

// As with promotion artwork, load the menu painter only once the player has entered the game.
export interface PlayerCard {
  data: PlayerNews;
  paint(line: HTMLElement, data: PlayerNews, before?: PlayerNews): void;
}

export function playerPainter(panel: (data: PlayerNews) => string): PlayerCard['paint'] {
  return (line, news, before) => {
    // A clock tick changes one reading, without replaying the entrance, rail or live announcement.
    if (
      news.kind === 'mission' &&
      before?.kind === 'mission' &&
      (news.phase === 'ready' || news.phase === 'departing') &&
      before.phase === news.phase &&
      news.by === before.by &&
      news.pilot === before.pilot &&
      news.site === before.site &&
      news.world === before.world &&
      news.level === before.level &&
      news.mode === before.mode &&
      news.hint === before.hint
    ) {
      const clock = line.querySelector('.prHead b');
      if (clock) {
        clock.textContent = news.seconds + ' s';
        return;
      }
    }
    line.innerHTML = panel(news);
  };
}

interface Story {
  player?: PlayerCard;
  item: string | PromotionCard;
  remaining: number;
  /** A mission card's own words, said over what covers it. The card itself waits. */
  brief?: true;
}
function lifetime(news: PlayerNews) {
  // Keep the waiting clock visible through the final tick. A new phase or a cancellation replaces it immediately.
  return news.kind === 'mission' && news.phase === 'ready'
    ? Math.max(NEWS_MS, ((news.seconds ?? 0) + 1) * 1000)
    : NEWS_MS;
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
  private covered = false;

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

  /** The walking HUD tells us where its compass and First Watch end. Only player news waits for uncovered play. */
  area({ top, start, end }: { top: number; start: number; end: number }) {
    const { style } = this.line;
    style.setProperty('--news-top', top + 'px');
    style.setProperty('--news-start', start + 'px');
    style.setProperty('--news-end', end + 'px');
  }

  cover(covered: boolean) {
    if (this.covered === covered) return;
    this.covered = covered;
    if (!covered) this.hush();
    if (this.shown) return;
    if (covered && this.told?.player) {
      this.pause();
      const { item, player, remaining } = this.told;
      if (!this.leaving && remaining > 0) this.waiting.unshift(this.told);
      // The jump covers the HUD as its course is told.
      if (player.data.kind === 'mission' && player.data.phase === 'course') this.brief(item);
      this.next();
    } else if (!covered) this.resumeNews();
  }

  private brief(item: Story['item']) {
    this.waiting.unshift({ item, remaining: NEWS_MS, brief: true });
  }

  /** The card itself can be seen now, or a later call has come. */
  private hush() {
    if (this.told?.brief) this.interrupt();
    this.waiting = this.waiting.filter(({ brief }) => !brief);
  }

  /** A warning takes over immediately. Never revive a card that has already popped away. */
  show(line: Line): void {
    this.shown = line;
    this.interrupt();
    this.put(WORDS[line]);
  }

  /** Social answers its requests. The Company clock, a Union's offer and earned promotions still need to be seen. */
  news(text: string, player?: PlayerCard): void {
    if (player) {
      const story = { item: text, player, remaining: lifetime(player.data) };
      // There is only one current Company plan. It must never wait behind an invitation or an earlier plan.
      if (player.data.kind === 'mission') {
        this.hush();
        this.waiting = this.waiting.filter((each) => each.player?.data.kind !== 'mission');
        const first = this.waiting.findIndex(({ item }) => typeof item === 'string');
        this.waiting.splice(first < 0 ? this.waiting.length : first, 0, story);
        // Nobody is left behind for having a menu open.
        if (this.covered) this.brief(text);
      } else this.waiting.push(story);
    } else if (text) this.waiting.push({ item: text, remaining: NEWS_MS });
    else {
      const keep = ({ item, player, brief }: Story) =>
        typeof item !== 'string' || brief || (player && player.data.kind !== 'social');
      this.waiting = this.waiting.filter(keep);
      if (this.told && !keep(this.told)) {
        if (this.told.player) this.releaseCard();
        this.told = null;
      }
    }
    this.resumeNews();
  }

  /** When the HUD returns, a live transmat clock takes precedence over a system line that ran under the menu. */
  private resumeNews() {
    if (this.shown) return;
    if (!this.covered && typeof this.told?.item === 'string' && this.waiting[0]?.player?.data.kind === 'mission')
      this.interrupt();
    if (!this.told) this.next();
  }

  private interrupt() {
    this.pause();
    const story = this.told;
    if (story && !this.leaving && story.remaining > 0) {
      const mission = typeof story.item === 'string' && this.waiting[0]?.player?.data.kind === 'mission';
      if (!mission || story.player?.data.kind !== 'mission') this.waiting.splice(mission ? 1 : 0, 0, story);
    }
    this.told = null;
    this.leaving = false;
  }

  /** A second of the room clock, a changed plan or a withdrawn request never creates a new alert. */
  amend(slot: PlayerNews['kind'], data: PlayerNews | null, tag?: string): void {
    const keep = (story: Story) => {
      const card = story.player;
      if (!card || card.data.kind !== slot) return true;
      if (card.data.kind === 'union' && tag !== undefined && card.data.tag !== tag) return true;
      if (!data || data.kind !== slot) return false;
      const before = card.data;
      if (before.kind === 'social' && data.kind === 'social') {
        const requests = before.requests.filter(({ name, action, pilot }) =>
          data.requests.some(
            (request) => request.name === name && request.action === action && request.pilot === pilot,
          ),
        );
        if (!requests.length) return false;
        if (requests.length === before.requests.length) return true;
        card.data = { kind: 'social', requests };
      } else card.data = data;
      // A cancelled wait can turn back into a locked plan. Don't keep its 30-second deadline.
      const cancelled =
        before.kind === 'mission' && before.phase === 'ready' && data.kind === 'mission' && data.phase !== 'ready';
      if (story !== this.told) story.remaining = Math.min(story.remaining, lifetime(card.data));
      if (story === this.told && !this.leaving) {
        // A clock ticks in place. Anything else is drawn anew, and its rail goes on from the time left.
        const ticks = data.kind === 'mission' && data.phase !== 'pads' && data.seconds !== null;
        if (cancelled || !ticks) {
          this.pause();
          story.remaining = Math.min(story.remaining, NEWS_MS);
          this.place('var(--news-top)', story.remaining, NEWS_MS);
          this.schedule();
        }
        try {
          card.paint(this.line, card.data, before);
        } catch {
          return false;
        }
      }
      return true;
    };
    this.waiting = this.waiting.filter(keep);
    if (this.told && !keep(this.told)) this.next();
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
    if (cards.length && typeof this.told?.item === 'string') this.interrupt();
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
    if (typeof story.item === 'string' && !story.player) return;
    this.line.style.setProperty?.('--pr-play', 'running');
    this.exit = setTimeout(
      () => {
        if (this.told !== story || this.started === null) return;
        this.leaving = true;
        if (story.player) slideNews(this.line, finish);
        else popAway(this.line, finish);
      },
      Math.max(0, story.remaining - EXIT_MS),
    );
  }

  private next(): void {
    this.pause();
    if (this.told && (this.told.player || typeof this.told.item !== 'string')) this.releaseCard();
    this.told = null;
    this.leaving = false;
    while (!this.line.ownerDocument?.hidden && this.waiting.length) {
      const index = this.covered ? this.waiting.findIndex((story) => !story.player) : 0;
      if (index < 0) break;
      this.told = this.waiting.splice(index, 1)[0]!;
      const { item, remaining, player } = this.told;
      if (typeof item === 'string') {
        if (player) {
          this.lower();
          this.place('var(--news-top)', remaining, Math.max(remaining, lifetime(player.data)));
          this.line.className = 'playerNotice';
          try {
            player.paint(this.line, player.data);
            slideNews(this.line);
          } catch {
            // Keep the worker's plain text usable if optional art fails.
            this.put(item);
            Object.assign(this.line.style, NEWS);
          }
        } else {
          this.put(item);
          Object.assign(this.line.style, NEWS);
        }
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

  private place(top: string, remaining: number, duration: number) {
    const line = this.line;
    Object.assign(line.style, AT_FOOT, {
      top,
      bottom: 'auto',
      margin: '0 auto',
      width: 'fit-content',
      padding: '0',
      background: 'none',
      border: 'none',
      overflow: 'visible',
    });
    line.style.setProperty?.('--pr-duration', duration - EXIT_MS + 'ms');
    line.style.setProperty?.('--pr-delay', remaining - duration + 'ms');
  }

  private present(card: PromotionCard, remaining: number) {
    const line = this.line;
    this.lower();
    this.place(promotionTop, remaining, PROMOTION_MS);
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
    this.line.className = '';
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
