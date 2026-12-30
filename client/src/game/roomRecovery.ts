// Keep crew reads and deferred mission payments tied to the active account when the network returns.
import type { AccountLink } from '../net/accounts.ts';
import type { MissionLink } from '../net/missionLink.ts';
import type { Platform } from '../platform/platform.ts';
import type { Mission } from '../rules/mission.ts';
import type { CrewDesk } from './crewDesk.ts';
import { crewUpdates } from './foundry.ts';
import { Settlement } from './settlement.ts';

interface Room {
  networkBack(): void;
}

interface Parts {
  readonly accounts: AccountLink | null;
  readonly mission: Pick<Mission, 'profile'>;
  readonly slot: () => number;
  readonly crew: Pick<CrewDesk, 'ask'> | null;
  readonly platform: Pick<Platform, 'menus'>;
  readonly link: Pick<MissionLink, 'networkBack' | 'rejoin'>;
  readonly war: { stale(): void } | null;
  readonly court: Room | undefined;
  readonly company: Room | null;
  readonly squad: Room | null;
}

export function roomRecovery(parts: Parts) {
  const { accounts, mission, slot, crew, platform, link, war, court, company, squad } = parts;
  const settlement =
    accounts &&
    new Settlement(
      () => {
        const file = mission.profile();
        return JSON.stringify([accounts.revision, slot(), file?.alias, file?.intro?.seed]);
      },
      (seat, receipt) => accounts.paid(seat, receipt),
      () => {
        crew?.ask(slot());
        link.rejoin();
      },
    );
  // Online the accounts keep the crew, and the page has it from them; alone the page keeps it.
  const enlist = crewUpdates((owner, slot) => {
    if (crew) crew.ask(slot);
    else platform.menus({ kind: 'enlist', slot, owner });
  });
  addEventListener('online', () => {
    settlement?.networkBack();
    war?.stale();
    // A failed first read left the crew unknown. Let the next frame ask again for the current slot.
    if (crew) enlist(undefined, slot());
    [link, court, company, squad].forEach((room) => room?.networkBack());
  });
  const settled = (receipt?: string) => {
    if (receipt) settlement?.forget(receipt);
    crew?.ask(slot());
  };
  return { settlement, enlist, settled };
}
