// The testspace's own messages on its game thread: the panel's asks kept as they arrive, to be taken each frame, and
// what the ship can be painted with sent back to the page.
import { type Ask, isTestspace, type Said, type ToSpacePage } from '../platform/testspace.ts';

export class SpaceLink {
  private asks: Ask[] = [];
  private readonly send: (message: ToSpacePage) => void;

  constructor(send: (message: ToSpacePage) => void) {
    this.send = send;
  }

  /** Keeps `message` if it is the testspace's own; answers whether it was. */
  heard(message: { readonly kind: string }): boolean {
    if (!isTestspace(message)) return false;
    if ('ask' in message) this.asks.push(message.ask);
    return true;
  }

  /** The asks since the last taken, oldest first. */
  take(): readonly Ask[] {
    const taken = this.asks;
    this.asks = [];
    return taken;
  }

  said(said: Said): void {
    this.send({ kind: 'testspace', said });
  }
}
