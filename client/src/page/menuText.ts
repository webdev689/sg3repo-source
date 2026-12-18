// The words of The Hollow Orbit's menus, as ChatGPT built them (`src/interface.js`): its tables, and the markup of
// each menu as it writes it, made here from the state the game sends, so each line can be held against its source.
import type { Gun, Prefs } from '../platform/messages.ts';

export const originList = [
  'Orphan · unknown',
  'Mercury',
  'Venus',
  'Earth',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
];
export const historyList = [
  'No faction',
  'Crimson Foundry',
  'Jovian Syndicate',
  'Saturnian Collective',
  'Dorset Consortium',
  'Deep Reach theorist',
];
export const memories = [
  'The orphanage left my birthplace blank.',
  'My family kept a shade clock from Mercury.',
  'We have one picture of Venus, all cloud and no horizon.',
  'My family still measures a year in Earth seasons.',
  'My family brought a jar of red dust from Mars.',
  'My grandmother knew Jupiter by the shape of its storms.',
  'My family grew fruit under lamps in orbit around Saturn.',
  'My family left Uranus with a single trunk of books.',
  'My family carried a blue glass bead to remember Neptune.',
];
export const facts = [
  'On Raum, I slept above a repair shop and worked for my meals.',
  'Crimson gave me a bunk. At night I took my turn on the barricade.',
  'I worked the Syndicate fuel pumps for a bunk on the station.',
  'The Collective took me in. I still save every seed.',
  'Dorset gave me a bed under the armory. I woke to the sound of drills.',
  'I keep the Deep Reach prayers. I worship the great Axis in secret.',
];
export const names: Readonly<Record<string, string>> = {
  skin: 'Skin tone',
  hair: 'Hair',
  beard: 'Facial hair',
  color: 'Hair color',
  headset: 'Headset',
  outfit: 'Outfit',
  face: 'Face',
};
export const dyes: Readonly<Record<string, readonly string[]>> = {
  skin: ['#efb59a', '#e2a86c', '#c98c5a', '#b57c4e', '#965832', '#694739'],
  color: ['#181717', '#55392b', '#a74f2a', '#c69c61', '#827f82', '#beb8ae'],
  outfit: ['#685945', '#345895', '#3e7b53', '#8672a1'],
};
export const planetDyes = ['', '#999c9e', '#edbf74', '#4f98a9', '#ca6942', '#d5a981', '#dfca8a', '#9ddbd5', '#5384c5'];
export const recordActions: Readonly<Record<string, string>> = {
  survey: 'Outskirts',
  create: 'Appearance',
  history: 'History',
  search: 'Search party',
  breach: 'The passage',
  vault: 'The vault',
  exit: 'Outer lock',
  pad: 'Transmat defense',
  extract: 'Extraction',
  orbit: 'Orbit',
};

/** The settings a browser starts with, and returns to as its record is erased: reduced motion as it asks. */
export const freshPrefs = (steady: boolean): Prefs => ({
  steady,
  assist: true,
  story: false,
  volume: 0.78,
  sens: 1,
  saver: false,
});

/** How many team tags `tags` holds, one bit each. */
export const stampMask = (tags: number): number => (tags & 1) + ((tags >> 1) & 1) + ((tags >> 2) & 1);

/** The username registration takes, and what it says of one it does not. */
export const ALIAS = /^[A-Za-z][A-Za-z0-9_]{2,17}$/;
export const ALIAS_REFUSED = 'Use 3–18 letters, digits or underscores, starting with a letter.';
export const PASSWORD_REFUSED = 'Enter at least eight characters.';
/** The username a returning player signs in with: any the accounts take, which may be longer than registration's. */
export const NAMED = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
export const NAMED_REFUSED = 'Use 3–20 letters, digits or underscores, starting with a letter.';

/** Why registration's entry is refused, and the field it sends the player back to, or null where it is taken. A
 *  form the browser itself finds wanting (`valid`, asked only once the username passes) is refused with no words:
 *  the browser says why. */
export function entryRefusal(
  alias: string,
  password: string,
  valid: () => boolean,
  returning = false,
): { readonly why: string; readonly field: 'alias' | 'pass' } | null | 'invalid' {
  if (!(returning ? NAMED : ALIAS).test(alias.trim()))
    return { why: returning ? NAMED_REFUSED : ALIAS_REFUSED, field: 'alias' };
  if (!valid()) return 'invalid';
  if (password.length < 8) return { why: PASSWORD_REFUSED, field: 'pass' };
  return null;
}

export const crest =
  '<svg class="crest" viewBox="0 0 28 22" aria-hidden="true"><path fill="currentColor" d="M0 2h5l6 5-2 2H7L0 4zM0 7l8 6 2-2-7-5H0zM28 2h-5l-6 5 2 2h2l7-5zM28 7l-8 6-2-2 7-5h3zM14 0l2 8 4 3-4 2-2 9-2-9-4-2 4-3zM5 16h4v2H5zm14 0h4v2h-4z"/></svg>';
export const badge = (text: string, detail: string): string =>
  '<div class="badge">' + crest + '<span>' + text + '</span><i></i><em>' + detail + '</em></div>';
export const title = (text: string): string => '<h1 id="dialogTitle">' + text + '</h1>';
export const button = (id: string, label: string, primary = false): string =>
  '<button type="button" id="' + id + '"' + (primary ? ' class="primary"' : '') + '>' + label + '</button>';
export const bar = (top: string, name: string): string =>
  '<section id="brief"><div>' + top + '</div><strong>' + name + '</strong></section>';
export const person = (what: string): string =>
  '<div id="portrait"><div class="idphoto"><canvas class="avatar" id="face" width="56" height="56" aria-label="Headset portrait"></canvas></div><div>' +
  title(what) +
  '<strong id="callsign"></strong></div></div>';
/** The card every menu is drawn on, and what stands beside it. */
export const card = (html: string, side = '', wide = false): string =>
  '<section class="card' +
  (wide ? ' wide' : '') +
  '" role="dialog" aria-modal="true" aria-labelledby="dialogTitle" tabindex="-1"><div class="contents">' +
  html +
  '</div></section>' +
  side;

/** The swatches of a selector, by its key: the planets for the family's origin. */
export const picksOf = (key: string): readonly string[] | undefined => (key === 'origin' ? planetDyes : dyes[key]);

/** One selector: its label, its arrows, what it shows, and its swatches where it has them. */
export function row(key: string, label: string, options: readonly string[]): string {
  const picks = picksOf(key);
  const swatches = picks
    ? '<div class="chips">' +
      picks
        .map(
          (color, j) =>
            '<button tabindex="-1" type="button" data-pick="' +
            j +
            '" id="pick-' +
            key +
            j +
            '" style="--color:' +
            (color || '#182735') +
            '" aria-label="' +
            options[j] +
            '" title="' +
            options[j] +
            '"><i>' +
            (key === 'origin' && !j ? '?' : '') +
            '</i></button>',
        )
        .join('') +
      '</div>'
    : '';
  return (
    '<div role="group" aria-label="' +
    label +
    '" class="choice at-' +
    key +
    '"><span>' +
    label +
    '</span><button class="l" data-side="prev" id="l' +
    key +
    '" aria-label="Previous ' +
    label.toLowerCase() +
    '"></button><output id="v' +
    key +
    '" aria-live="polite"></output><button class="r" data-side="next" id="r' +
    key +
    '" aria-label="Next ' +
    label.toLowerCase() +
    '"></button>' +
    swatches +
    '</div>'
  );
}

/** Registration, the progress kept where `storable`. */
export const accountCard = (storable: boolean, returning = false): string =>
  card(
    badge('Stargrim', 'Online account') +
      title(returning ? 'Sign in' : 'Create account') +
      (returning
        ? '<p class="lead">Enter your callsign and password.</p>'
        : '<p class="lead">Choose a callsign and a password.</p>') +
      '<form id="signup" autocomplete="off"><div class="fieldhead"><label for="alias">Username</label><span id="counter">0 / ' +
      (returning ? '20' : '18') +
      '</span></div><input id="alias" type="text" required minlength="3" maxlength="' +
      (returning ? '20' : '18') +
      '" placeholder="' +
      (returning ? '3–20' : '3–18') +
      ' letters, digits or _" autocomplete="' +
      (returning ? 'username' : 'off') +
      '" spellcheck="false" autocapitalize="off" enterkeyhint="next" aria-describedby="err">' +
      '<div class="fieldhead"><label for="pass">Password</label><span>8+ characters</span></div>' +
      (returning
        ? '<input id="pass" required type="password" placeholder="Your password" autocomplete="current-password" minlength="8">'
        : '<input id="pass" required type="password" placeholder="Choose a password" autocomplete="new-password" minlength="8">') +
      (returning ? '' : legal) +
      '<div id="err" role="alert"></div><p class="note">' +
      (storable ? 'Your progress is saved to your account.' : 'Progress lasts this session.') +
      ' Your password is kept only as a salted hash.</p><button id="submitLocal" type="submit" class="primary">' +
      (returning ? 'Sign in' : 'Create account') +
      '</button><p class="note">' +
      (returning ? 'New here? ' : 'Already have an account? ') +
      '<button type="button" class="link" id="switchAccount">' +
      (returning ? 'Create account' : 'Sign in') +
      '</button></p></form>',
    bar('Raum  /  Orbit', 'Iron Vow'),
  );

/** Registration's consent to the terms and the privacy policy. */
const legal =
  '<div class="legal"><div class="check"><input id="consent" type="checkbox" required aria-label="I accept the Terms of Service"><label for="consent">I accept the</label><button type="button" class="link" id="tos">Terms of Service</button></div>' +
  '<div class="check"><input id="read" type="checkbox" required aria-label="I have read the Privacy Policy"><label for="read">I’ve read the</label><button type="button" class="link" id="privacy">Privacy Policy</button></div></div>';

/** The terms, or the privacy policy, that registration links to. */
export const policyContents = (tos: boolean): string =>
  '<div class="contents">' +
  badge('Stargrim', 'Online account') +
  '<h1>' +
  (tos ? 'Terms of Service' : 'Privacy Policy') +
  '</h1>' +
  (tos
    ? '<p>Stargrim is in development. Registration creates an online account that holds your callsign and your progress, so you can continue where you left off. There are no purchases.</p><p>Callsigns that hold blocked words, or claim to speak for the game, are refused.</p>'
    : '<p>Stargrim keeps your callsign, your password as a salted hash, and your progress (appearance, history, checkpoint, recovered tags and last orbit) on its servers. This browser keeps your sign-in and your settings.</p><p>To slow abuse, the servers count requests by network address for about an hour. Use Settings in the pause menu to clear what this browser keeps. Private windows can limit or reset browser storage.</p>') +
  button('backPolicy', 'Back to registration', true) +
  '</div>';

/** Character creation, a selector for each of the crew's options in their order. */
export const createCard = (options: Readonly<Record<string, readonly string[]>>): string =>
  card(
    badge('Search team 04', '01 / 02') +
      person('Commander') +
      '<div class="set">' +
      Object.keys(options)
        .map((key) => row(key, names[key] || key, options[key] ?? []))
        .join('') +
      '</div>' +
      '<div class="row tail">' +
      button('undoLook', 'Reset') +
      button('go', 'Confirm appearance', true) +
      '</div>',
    bar('Deep Reach  /  Wreck', 'Field record'),
  );

/** The recruit's history. */
export const historyCard = (): string =>
  card(
    badge('Search team 04', '02 / 02') +
      person('Your history') +
      '<div class="set">' +
      row('origin', 'Family origin', originList) +
      row('path', 'Shelter or faith', historyList) +
      '</div>' +
      '<blockquote id="memory" aria-live="polite"></blockquote><div class="issue"><span>Starting weapon</span><i aria-hidden="true" id="starterIcon" class="weaponArt" hidden></i><strong id="issued"></strong></div>' +
      '<p class="note">This changes your first weapon only. Pledge later.</p>' +
      '<div class="row tail">' +
      button('editLook', 'Edit look') +
      button('go', 'Resume search', true) +
      '</div>',
    bar('Raum  /  Exploratory search', 'Deep Reach wreck'),
  );

/** The memory a history tells, and the weapon it issues: its name, or a random issue, and its icon's row. */
export function memoryOf(
  history: { readonly origin: number; readonly path: number },
  issue: readonly (Gun | null)[],
): { readonly memory: string; readonly issued: string; readonly icon: number | null } {
  const gun = issue[history.path] ?? null;
  return {
    memory: '“' + memories[history.origin] + ' ' + facts[history.path] + '”',
    issued: gun ? gun.name : 'Random issue',
    icon: gun ? gun.icon : null,
  };
}

/** The record's erasing, confirmed. */
export const clearCard = (): string =>
  card(
    badge('Local record', 'Confirm') +
      title('Erase progress?') +
      '<p>Erase this pilot, saved checkpoint and preferences from this browser?</p><div class="row tail">' +
      button('keep', 'Keep pilot', true) +
      button('erase', 'Erase') +
      '</div>',
  );

/** The recruit down, retried at `respawn`'s checkpoint, with reduced damage as the settings have it. */
export const defeatCard = (respawn: string, story: boolean): string =>
  card(
    badge('Signal lost', 'Team 04') +
      title('Recruit down') +
      '<p>Return to <strong>' +
      (recordActions[respawn] || 'Search team') +
      '</strong> with full health and ammunition.</p>' +
      button('retry', 'Retry checkpoint', true) +
      button('easy', story ? 'Retry with standard damage' : 'Retry with reduced damage'),
  );

/** The mission's end, with the team tags recovered. */
export const completeCard = (tags: number, practice: boolean): string =>
  card(
    badge('Extraction complete', 'Iron Vow') +
      title('The Hollow Orbit') +
      '<div class="tags"><span>Team tags recovered</span>' +
      [1, 2, 4].map((mask) => '<b aria-hidden="true" class="' + (mask & tags ? 'found' : '') + '"></b>').join('') +
      stampMask(tags) +
      ' / 3</div>' +
      (practice
        ? '<p>Practice complete. Your campaign save is unchanged.</p>'
        : '<p>Next launch resumes aboard your vessel in orbit.</p>') +
      button('finish', 'Return to title', true),
  );
