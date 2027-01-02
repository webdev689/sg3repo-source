import type { InspectionPicture, Paint } from '../platform/inspection.ts';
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
  private readonly pictures = new Map<number, (picture: InspectionPicture) => void>();

  readonly paint: Paint = (commander, draw) => {
    const ask = ++this.asks;
    this.pictures.set(ask, draw);
    this.choose({ kind: 'inspection', ask, commander });
    return () => this.pictures.delete(ask);
  };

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

  heard(said: Extract<MenuSaid, { kind: 'roster' | 'socialAnswer' | 'inspection' }>): void {
    if (said.kind === 'roster') {
      this.now = said.social;
      // A copy: a watcher may stop and watch again while it is called, and the set would come round to it for ever.
      for (const update of [...this.updates]) update();
      return;
    }
    if (said.kind === 'inspection') {
      const draw = this.pictures.get(said.ask);
      this.pictures.delete(said.ask);
      try {
        draw?.(said);
      } finally {
        said.vessel?.close();
      }
      return;
    }
    const { ask, refused } = said;
    this.waiting.get(ask)?.(refused === null ? { ok: true } : { ok: false, reason: refused });
    this.waiting.delete(ask);
  }
}
