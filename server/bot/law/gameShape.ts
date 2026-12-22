// The game's modules' shapes. The game: a linked member's commander in the bot's messages, the words shown for a
// member whose Discord is linked to no account, and the role each faction's members hold. Patch notes: where the
// game's patch notes go, and whom they mention.

import { FACTION_NAMES } from '../../../shared/armory.ts';
import type { BotModule } from './modules.ts';
import { CHANNEL_KIND } from './settings.ts';

/** The placeholders the game module fills, which a message about one member may use. */
export const GAME_SLOTS: readonly string[] = Object.freeze(['commander', 'commander_faction']);

/** The factions a commander pledges to: the foundry a pledge is kept as, and the name players read. */
export const FACTIONS: readonly { value: string; label: string }[] = Object.entries(FACTION_NAMES).map(
  ([value, label]) => ({ value, label }),
);

export const GAME_SHAPE: BotModule = {
  id: 'game',
  title: 'Stargrim',
  blurb:
    "A linked member's commander in the bot's messages, their faction's role, and /link, which says how to link one.",
  group: 'Game',
  view: 'manager',
  edit: 'manager',
  schema: {
    notLinked: {
      type: 'text',
      label: 'Words for a member not linked',
      help: 'What {commander} and {commander_faction} show for a member who has not linked Discord in the game. Empty shows nothing.',
      max: 100,
      default: '',
    },
    factions: {
      type: 'list',
      label: 'Faction roles',
      help: 'The bot gives each linked member the role of the faction their commander is pledged to, and takes it back when that changes or they unlink.',
      max: FACTIONS.length,
      default: [],
      unique: 'faction',
      of: {
        type: 'group',
        label: 'Faction role',
        fields: {
          faction: { type: 'enum', label: 'Faction', values: FACTIONS, default: 'Crimson' },
          role: { type: 'role', use: 'give', label: 'Role', default: '' },
        },
      },
    },
  },
};

export const PATCH_NOTES_SHAPE: BotModule = {
  id: 'patchnotes',
  title: 'Patch notes',
  blurb: "The game's patch notes, posted as each update comes.",
  group: 'Game',
  view: 'manager',
  edit: 'manager',
  schema: {
    channel: {
      type: 'channel',
      kinds: [CHANNEL_KIND.TEXT, CHANNEL_KIND.ANNOUNCEMENT],
      label: 'Channel',
      help: "Each update's patch notes go here as it comes.",
      default: '',
    },
    role: {
      type: 'role',
      use: 'mention',
      label: 'Role to mention',
      help: 'Mentioned once on each post of patch notes. Empty mentions no one.',
      default: '',
    },
  },
};
