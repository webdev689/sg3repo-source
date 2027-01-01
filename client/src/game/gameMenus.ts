import type { AccountLink } from '../net/accounts.ts';
import { SAVES_REFUSED, SAVES_UNREAD } from '../platform/accountMessages.ts';
import type { MenuSaid } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import type { CourtReports } from './courtReports.ts';
import type { DeckCompany } from './deckCompany.ts';
import type { FriendsDesk } from './friendsDesk.ts';
import type { Shell } from './shell.ts';
import { berthed } from './unionTravel.ts';

export function gameMenu(
  said: MenuSaid,
  platform: Platform,
  shell: Shell,
  accounts: AccountLink | null,
  friends: FriendsDesk | null,
  company: DeckCompany | null,
  reports: CourtReports | null,
) {
  // A sign-in that lapsed, or saves the browser did not give back, are said on the commander screen, whose slots
  // are a guest's or empty then, and under the account form, as the accounts' refusals are.
  const lost = platform.store.unread ? SAVES_UNREAD : (accounts?.said ?? null);
  const menu = said.kind === 'menu' ? said.menu : null;
  if (reports && menu?.kind === 'outcome') reports.remember(shell.run?.sent?.at, menu);
  if (said.kind === 'menu' && menu?.kind === 'commanders')
    return platform.menus({ ...said, menu: { ...menu, refused: menu.refused ?? lost } });
  platform.menus(
    said.kind === 'menu' && menu?.kind === 'paused' && friends
      ? { ...said, menu: friends.opens(berthed(company?.over(menu) ?? menu)) }
      : said,
  );
  // Alone, the form promises that the browser keeps the campaign, so it says where the browser will not.
  const why = lost ?? (!accounts && platform.store.keepsNothing ? SAVES_REFUSED : null);
  if (menu?.kind === 'account' && why) platform.menus({ kind: 'accountRefused', why });
}
