// The game's modules' shapes. Patch notes: where the game's patch notes go, and whom they mention.

import type { BotModule } from './modules.ts';
import { CHANNEL_KIND } from './settings.ts';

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
