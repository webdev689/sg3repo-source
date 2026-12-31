// A pilot may fly in one room at a time. Claim only the AI actually going down during
// the final roster check and hold those names until the last trusted receipt is written.
import type { Foundry } from '../../shared/armory.ts';
import { type AtPads, pilotsOf, type Whose } from './missionSeats.ts';

export interface Reservations {
  readonly reserve?: (receipt: string, leader: Whose, pilots: readonly string[]) => Promise<boolean>;
  /** AI bodies currently under human control. The flight keeps its lease for reconnects. */
  readonly seated?: (receipt: string, inactive: string[]) => Promise<void>;
  readonly release?: (receipt: string) => Promise<void>;
}

interface Duty {
  readonly receipt: string;
  readonly roster: string;
  approved: boolean;
  flying: boolean;
}

export class FlightReservations {
  private readonly parts: Reservations;
  private pending: Duty | undefined;

  constructor(parts: Reservations) {
    this.parts = parts;
  }

  /** A retry of the same countdown must use its first receipt, even after an RPC timeout. */
  async check(all: readonly AtPads[], side?: Foundry) {
    const pilots = pilotsOf(all, side);
    if (!this.parts.reserve || !pilots.length) return true;
    const { account, slot } = all[0]!;
    const roster = JSON.stringify([account, slot, pilots]);
    const duty = (this.pending ??= { receipt: crypto.randomUUID(), roster, approved: false, flying: false });
    if (duty.roster !== roster) return false;
    const approved = await this.parts.reserve(duty.receipt, { account, slot }, pilots);
    if (duty !== this.pending) {
      // The service could have written the claim after the pad cancelled it.
      if (approved && !duty.flying) this.release(duty.receipt);
      return false;
    }
    duty.approved ||= approved;
    return duty.approved;
  }

  cancel() {
    const duty = this.pending;
    this.pending = undefined;
    if (duty) this.release(duty.receipt);
  }

  /** Consume the checked receipt exactly once, only for the roster that was approved. */
  take(all: readonly AtPads[], side?: Foundry) {
    const pilots = pilotsOf(all, side);
    if (!this.parts.reserve || !pilots.length) return crypto.randomUUID();
    const { account, slot } = all[0]!;
    const duty = this.pending;
    if (!duty?.approved || duty.roster !== JSON.stringify([account, slot, pilots])) return null;
    duty.flying = true;
    this.pending = undefined;
    return duty.receipt;
  }

  release(receipt: string) {
    // Expiry is the backstop if the accounts are temporarily unavailable.
    void this.parts.release?.(receipt).catch((error: unknown) => {
      console.error('Failed to release a flight reservation', error);
    });
  }
}
