// The messages the layout starts the server with, as the modules' settings hold them, and the checklist it keeps in
// the staff channel. Their colours are the website's, and say what kind of message each is: its gold for welcome and
// news, its ice for patch notes, its brass line for rules and help.

import { blankEmbed } from '../law/message.ts';
import type { Settings } from '../law/settings.ts';
import { LINK_WORDS } from '../modules/game.ts';

export const GOLD = '#ffc880';
export const ICE = '#b8c5d4';
export const BRASS = '#bd925b';

export const SITE = 'https://stargrim.com/';
export const PLAY = 'https://stargrim.com/play/';
/** The website's share picture: the Stargrim logo beside Raum. */
const SHARE_PICTURE = 'https://stargrim.com/art/Raum-Share-1200x630.png';

/** The ids the layout's parts have in a server, by their keys; '' for a part not there. */
export interface Ids {
  readonly channel: (key: string) => string;
  readonly role: (key: string) => string;
}

/** A message setting, as the message law holds one. */
export interface Message {
  readonly content: string;
  readonly embeds: readonly Settings[];
  readonly buttons: readonly Settings[];
}

const field = (name: string, value: string, inline = true): Settings => ({ name, value, inline });
const button = (label: string, url: string): Settings => ({ label, emoji: '', url });
const mention = (ids: Ids, key: string) => (ids.channel(key) ? `<#${ids.channel(key)}>` : `#${key}`);

/** The guide pinned in #welcome: what the game is, where everything is, and how progress is kept. */
export function guideMessage(ids: Ids): Message {
  const lines = (...keys: string[]) => keys.map((key) => mention(ids, key)).join('\n');
  return {
    content: '',
    embeds: [
      blankEmbed({
        color: GOLD,
        title: 'Welcome to Stargrim',
        url: SITE,
        description:
          'Stargrim is a competitive PvE shooter for one to four players, set in Andromeda after the loss of Sol. ' +
          'You command a vessel, pledge to one of four factions and choose where to send your soldiers. On the ' +
          'ground you play one of them.\n\nStargrim is in development. Its early build plays the first mission, ' +
          'The Hollow Orbit, in your browser with WebGPU, on a desktop, a tablet or a phone held sideways, alone or ' +
          'online.',
        image: SHARE_PICTURE,
      }),
      blankEmbed({
        color: BRASS,
        title: 'Find your way',
        fields: [
          field('Start here', lines('rules', 'announcements', 'patchNotes')),
          field('Talk', lines('general', 'screenshots', 'lookingForGroup')),
          field('Feedback and help', lines('bugReports', 'suggestions', 'support')),
          field('Voice', `Join ${mention(ids, 'makeRoom')} for a room of your own.`),
        ],
      }),
      blankEmbed({
        color: BRASS,
        title: 'Keep your progress',
        description:
          'You play straight away as a guest. Register a username to keep your progress and play on any device.\n\n' +
          "Link Discord in the game's Settings, and your commander's faction role appears here beside your name.",
      }),
    ],
    buttons: [button('Play the early build', PLAY), button('Website', SITE)],
  };
}

/** The code of conduct, numbered so a moderator can name the rule a member broke. */
export const RULES: readonly (readonly [string, string])[] = [
  ['Be decent', 'No harassment, hate speech, slurs or personal attacks. Argue with ideas, not people.'],
  ['Keep it clean', 'No sexual, violent or shocking content, in messages, names or avatars.'],
  [
    'No spam or advertising',
    'No ads, server invites or unasked-for DMs. Share your own videos and streams in #screenshots.',
  ],
  [
    'Play fair',
    'No cheating, exploits or selling accounts. Found an exploit? Report it privately in #support, never in public.',
  ],
  ['Respect privacy', "Never share anyone's personal information."],
  ['Use the right channel', 'Bugs in #bug-reports, ideas through /suggest, help in #support.'],
  ['English in public channels', 'So everyone, moderators included, can follow along.'],
  ["Discord's rules apply", "Follow Discord's Terms of Service and Community Guidelines."],
];

export function rulesMessage(ids: Ids): Message {
  const linked = (text: string) =>
    text
      .replace('#screenshots', mention(ids, 'screenshots'))
      .replace('#support', mention(ids, 'support'))
      .replace('#bug-reports', mention(ids, 'bugReports'));
  return {
    content: '',
    embeds: [
      blankEmbed({
        color: BRASS,
        title: 'Code of conduct',
        description:
          'Stargrim is a place for every kind of commander. These rules keep it that way. By taking part here, you ' +
          'agree to them.',
        fields: [
          ...RULES.map(([name, value], index) => field(`${index + 1}. ${name}`, linked(value), false)),
          field(
            'If a rule is broken',
            'A warning, then a timeout, then a kick, then a ban. Serious breaches go straight to a ban. To report ' +
              `someone, open a ticket in ${mention(ids, 'support')}.`,
            false,
          ),
        ],
        footer: 'Staff have the final word.',
        timestamp: true,
      }),
    ],
    buttons: [],
  };
}

/** The first announcement, ready in the panel for the owner to send. */
export function openingNews(ids: Ids): Message {
  return {
    content: '',
    embeds: [
      blankEmbed({
        color: GOLD,
        title: 'Welcome to the Stargrim Discord',
        url: SITE,
        description:
          "The game's home is open. News and patch notes are posted here first, and you can find a fireteam, report " +
          `a bug or suggest an idea. Start in ${mention(ids, 'welcome')}.\n\nThe website is live too: read what ` +
          'Stargrim is, and play its early build in your browser.',
      }),
    ],
    buttons: [button('Play the early build', PLAY), button('Visit the website', SITE)],
  };
}

/** The first patch notes, ready in the panel: the latest update, in the order every patch note keeps. */
export function firstPatchNotes(): Message {
  return {
    content: '',
    embeds: [
      blankEmbed({
        color: ICE,
        title: 'Update, 18 December 2026',
        description: 'Stargrim has a home at stargrim.com, and the early build has its new sound.',
        fields: [
          field(
            'New',
            '• stargrim.com: what Stargrim is, its universe, its factions and its media, with the early build at ' +
              'stargrim.com/play/.\n• A new mix of 66 sounds: the music, the rooms and every effect.',
            false,
          ),
          field(
            'Changed',
            '• The sound carries on from the opening film into the mission, with no second tap.\n• The Dorset, the ' +
              'Jovian and the Gatling sound as the magazine comes out and again as it goes in. Switching weapons ' +
              'mid-reload stops the second sound.',
            false,
          ),
          field('Fixed', '• Most effects played quieter than they were mixed. They now play at their level.', false),
        ],
      }),
    ],
    buttons: [button('Play the update', PLAY)],
  };
}

/** What a new member is greeted with in #general: a line and their welcome card. */
export function joinMessage(ids: Ids): Message {
  return {
    content: `Welcome to Stargrim, {user}! Start in ${mention(ids, 'welcome')}.`,
    embeds: [blankEmbed({ color: GOLD, image: '{welcome_card}' })],
    buttons: [],
  };
}

export const TICKET_PANEL_TEXT =
  'Press the button to open a private ticket with the staff. Use a ticket for:\n' +
  '• An account or sign-in problem\n• Reporting a player\n• An exploit you found\n• Appealing a moderation ' +
  'decision\n\nBugs go in #bug-reports, and ideas go through /suggest.';

export const TICKET_OPEN_TEXT =
  'Hello {user}. Tell us what you need, and a moderator will answer here. Screenshots help.';

const words = (content: string): Message => ({ content, embeds: [], buttons: [] });

/** Answers to what is asked again and again, by `/tag` or `!name`. */
export function tags(ids: Ids): readonly Settings[] {
  return [
    {
      name: 'webgpu',
      reply: words(
        'Stargrim runs in your browser with WebGPU, on a desktop, a tablet or a phone held sideways. If the game ' +
          'says WebGPU is not available, update your browser, turn on its hardware acceleration, and try again.',
      ),
      roles: [],
    },
    {
      name: 'bug',
      reply: words(
        `Post it in ${mention(ids, 'bugReports')}, one bug per post: what you did, what you expected, what happened ` +
          'instead, your browser and graphics card, and a screenshot or a clip if you can.',
      ),
      roles: [],
    },
    { name: 'link', reply: words(LINK_WORDS), roles: [] },
    {
      name: 'play',
      reply: words(`Play the early build of Stargrim in your browser at ${PLAY}. There is nothing to download.`),
      roles: [],
    },
  ];
}

/** One thing left for the server's owner: what to do, and how. */
export interface Todo {
  readonly name: string;
  readonly how: string;
}

/**
 * The checklist the layout keeps in #staff: what only the server's owner can do, or "finished" when nothing is left.
 * It is Discord's own message shape, posted by the layout rather than a module.
 */
export function checklistPayload(todos: readonly Todo[]): Record<string, unknown> {
  const finished = todos.length === 0;
  return {
    embeds: [
      {
        color: Number.parseInt(BRASS.slice(1), 16),
        title: finished ? 'The server is finished' : 'Finish the server',
        description: finished
          ? 'Everything the layout needs is done. Press Build in the panel again after any change to it.'
          : "The layout is built. These are left for the server's owner, and this list updates each time Build runs.",
        fields: todos.slice(0, 25).map((todo) => ({ name: todo.name.slice(0, 256), value: todo.how.slice(0, 1024) })),
      },
    ],
    allowed_mentions: { parse: [] },
  };
}
