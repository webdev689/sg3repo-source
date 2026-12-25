// The Social tab's host on the page: who the game's thread says is there, and its answer to each thing the tab asks.
import type { Choice, MenuSaid } from '../platform/messages.ts';
import {
  type SocialAction,
  type SocialHost,
  type SocialResult,
  type SocialSnapshot,
  soloRoster,
} from '../platform/social.ts';

export class SocialDesk implements SocialHost {
  private readonly choose: (choice: Choice) => void;
  private readonly waiting = new Map<number, (result: SocialResult) => void>();
  private readonly updates = new Set<() => void>();
  private now = soloRoster('', 'space', '');
  private asks = 0;

  constructor(choose: (choice: Choice) => void) {
    this.choose = choose;
  }

  snapshot(): SocialSnapshot {
    return this.now;
  }

  act(action: SocialAction, id: string): Promise<SocialResult> {
    const ask = ++this.asks;
    return new Promise((answered) => {
      this.waiting.set(ask, answered);
      this.choose({ kind: 'social', ask, action, id });
    });
  }

  subscribe(update: () => void): () => void {
    this.updates.add(update);
    return () => this.updates.delete(update);
  }

  heard(said: Extract<MenuSaid, { kind: 'roster' | 'socialAnswer' }>): void {
    if (said.kind === 'roster') {
      this.now = said.social;
      // A copy: a watcher may stop and watch again while it is called, and the set would come round to it for ever.
      for (const update of [...this.updates]) update();
      return;
    }
    const { ask, refused } = said;
    this.waiting.get(ask)?.(refused === null ? { ok: true } : { ok: false, reason: refused });
    this.waiting.delete(ask);
  }
}
