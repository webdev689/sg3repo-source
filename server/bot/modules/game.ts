// The game: a member's linked commander in the bot's messages, read from the accounts through their service binding,
// their faction's role (`factionRoles.ts`), and /link, which says how to link one. The link itself is the accounts'
// own (Discord sign-in).

import { FACTIONS, GAME_SLOTS } from '../law/gameShape.ts';
import { textOf } from '../law/settings.ts';
import { errorWords, privateReply } from '../kit.ts';
import { factionRoleKeeping } from './factionRoles.ts';
import type { ServerModule } from './module.ts';

/** Where the game is played. */
export const GAME_URL = 'https://stargrim.com/play/';
/** /link's answer, in the words of the game's own Settings (`client/src/page/menuPauseText.ts`). */
export const LINK_WORDS =
  `Play Stargrim at ${GAME_URL}, open Settings from the pause menu, then Account, and choose Link Discord. ` +
  "Your commander's faction role appears here within ten minutes.";

export const gameModule: ServerModule = {
  id: 'game',
  ...factionRoleKeeping,
  commands: [{ name: 'link', description: 'How to link your Stargrim commander', type: 1, contexts: [0] }],
  command: () => Promise.resolve(privateReply(LINK_WORDS)),
  slots: {
    names: GAME_SLOTS,
    async fill(context, guildId, user, _vars, fresh) {
      // A server that has not turned the module on shows no member's commander, whatever its messages name.
      const kept = await context.config(guildId, 'game');
      if (!kept?.enabled) return { commander: '', commander_faction: '' };
      const accounts = context.vars.ACCOUNTS;
      const found =
        accounts && user.id
          ? await accounts.linked(textOf(user.id)).catch((error: unknown) => {
              context.log(`[bot] game: the accounts did not answer: ${errorWords(error)}`);
              return null;
            })
          : null;
      if (!found) {
        const unlinked = textOf((fresh ?? kept.config).notLinked ?? '');
        return { commander: unlinked, commander_faction: unlinked };
      }
      const faction = FACTIONS.find(({ value }) => value === found.faction);
      return { commander: found.name ?? '', commander_faction: faction?.label ?? '' };
    },
  },
};
