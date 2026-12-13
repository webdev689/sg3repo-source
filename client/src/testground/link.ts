// The testground's own messages on its game thread: the panel's asks kept as they arrive, to be taken each frame, and
// what the figure is and can play sent back to the page.
import { type Ask, isTestground, type Said, type ToTestPage } from '../platform/testground.ts';

export class TestLink {
  private asks: Ask[] = [];
  private readonly send: (message: ToTestPage) => void;

  constructor(send: (message: ToTestPage) => void) {
    this.send = send;
  }

  /** Keeps `message` if it is the testground's own; answers whether it was. */
  heard(message: { readonly kind: string }): boolean {
    if (!isTestground(message)) return false;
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
    this.send({ kind: 'testground', said });
  }
}
