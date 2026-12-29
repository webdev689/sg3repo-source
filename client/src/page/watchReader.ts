// Read the same crew book as the console. A local order in this tab does not emit a storage event,
// so the caller refreshes once more on leaving the desk or settling a mission.
import { localCrew } from '../../../shared/crew/starfarer.ts';
import { watchMembers, type WatchRequest, type WatchReply } from '../platform/deckRoster.ts';
import type { CrewBook } from './crewBook.ts';

export class WatchReader {
  private stop: (() => void) | undefined;
  private update: (() => void) | undefined;
  private readonly send: (answer: WatchReply) => void;

  constructor(send: (answer: WatchReply) => void) {
    this.send = send;
  }

  read({ commander, request }: WatchRequest, book: CrewBook | null) {
    this.close();
    if (!book || !commander) return;
    let previous: string | undefined;
    const refresh = () => {
      if (this.update !== refresh) return;
      const members = watchMembers(localCrew(book.open, commander), commander, book.now());
      // Changes to a commander's inventory alone don't require a new set of poses in the game.
      const snapshot = JSON.stringify(members);
      if (snapshot === previous) return;
      previous = snapshot;
      this.send({ kind: 'crewWatch', request, members });
    };
    this.update = refresh;
    this.stop = book.watch(refresh, true);
    refresh();
  }

  close() {
    this.update = undefined;
    this.stop?.();
    this.stop = undefined;
  }

  refresh() {
    this.update?.();
  }
}
