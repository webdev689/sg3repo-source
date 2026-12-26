// The vessel's large screen open over the deck of a vessel in service. The page shows it and the game keeps it to the
// commander's file: it says the file again as it changes, and asks the run for what the player buys or saves.
import type { Choice } from '../platform/messages.ts';
import type { RefitChoice, ShipShown } from '../platform/operations.ts';
import { validInterior } from '../platform/interiors.ts';
import { validLivery } from '../platform/liveries.ts';
import { validVesselName } from '../platform/vesselName.ts';
import type { Shell } from './shell.ts';

export class Refit {
  /** The ship as the player tries it there. */
  shown: ShipShown | null = null;
  private said = '';
  private readonly shell: Shell;

  constructor(shell: Shell) {
    this.shell = shell;
  }

  get open(): boolean {
    return this.shell.route === 'operations';
  }

  enter(): void {
    if (!this.shell.run) return;
    this.shell.release();
    this.shown = null;
    this.shell.choose({ kind: 'click' });
    this.say();
  }

  /** Back to the deck, what was tried and not saved forgotten. */
  leave(): void {
    if (this.open) this.shell.closeMenu();
  }

  /** The run moved on: the screen follows what it changed of the file. */
  follow(): void {
    if (this.open && this.said !== this.standing()) this.say();
  }

  heard(choice: RefitChoice | Extract<Choice, { kind: 'commission' }>): void {
    if (!this.open) return;
    switch (choice.kind) {
      case 'refit':
        if (validLivery(choice.livery) && validInterior(choice.interior)) this.shown = choice;
        return;
      case 'module':
        return this.shell.act({ module: { module: choice.module, level: choice.level } });
      case 'ordnance':
        return this.shell.act({ ordnance: { id: choice.id, rank: choice.rank } });
      case 'bring':
        return this.shell.act({ bring: { place: choice.place, id: choice.id } });
      case 'commission':
        const { name, livery, interior = 0 } = choice;
        if (validVesselName(name) && validLivery(livery) && validInterior(interior))
          this.shell.act({ commission: { name, livery, interior } });
    }
  }

  /** The parts of the file the screen shows, and what it is worked with. */
  private standing(): string {
    const { run, padMode, touchMode, out } = this.shell;
    const { planet, intro, haul } = run!.profile;
    return JSON.stringify([planet, intro, haul?.bank, padMode, touchMode, out.settled()]);
  }

  private say(): void {
    this.said = this.standing();
    this.shell.openMenu('operations');
  }
}
