// The vessel's registry opened over the deck of a vessel in service: the form it was commissioned with, its hull shown
// in the deck's place while the player chooses.
import type { Shell } from './shell.ts';

export class DeckRegistry {
  /** When it opened, on the run's clock. */
  private since = 0;
  private readonly shell: Shell;

  constructor(shell: Shell) {
    this.shell = shell;
  }

  /** How long the hull has shown, seconds; undefined on the deck. */
  get age(): number | undefined {
    const { route, stage, run } = this.shell;
    return route === 'commission' && stage?.screen === 'hub' ? run!.t - this.since : undefined;
  }

  open(): void {
    const { run } = this.shell;
    if (!run) return;
    this.shell.release();
    this.since = run.t;
    this.shell.choose({ kind: 'click' });
    this.shell.openMenu('commission');
  }

  /** Back to the deck, the vessel as it was. */
  leave(): void {
    if (this.age === undefined) return;
    this.shell.edits = {};
    this.shell.closeMenu();
  }
}
