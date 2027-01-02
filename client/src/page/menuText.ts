// The words of The Hollow Orbit's menus, as ChatGPT built them (`src/interface.js`): its tables, and the markup of
// each menu as it writes it, made here from the state the game sends, so each line can be held against its source.
import { fieldKeys, movementKeys, orbitalHint } from '../platform/keyBindings.ts';
import type { Loading, Prefs, SkipLabel } from '../platform/messages.ts';
import type { LootBalance } from '../platform/loot.ts';
import { securedSummary } from './recovery.ts';
import { finishes, interiors } from '../platform/interiors.ts';
import { liveries, patterns } from '../platform/liveries.ts';
import { DEFAULT_VESSEL, NAME_LIMIT } from '../platform/vesselName.ts';
import { plainText } from './starfarerService.ts';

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
  'They left a space for my birthplace. It’s still blank.',
  'Our shade clock still keeps Mercury time.',
  'On the back of a picture of clouds, Gran wrote “Venus.”',
  'We still put our street on Earth down as a second address.',
  'On Mars my family slept under the crane rails.',
  'Gran taught me the names of Jupiter’s storms.',
  'My family grew pears under lamps near Saturn.',
  'We brought a trunk of books from Uranus. Every one got wet.',
  'That blue bead’s been in the family since Neptune.',
];
export const facts = [
  'I earned my keep fixing pumps downstairs from my room.',
  'Crimson gave me a bunk. I took the late watch.',
  'I could sleep through a shift change at the Syndicate pumps.',
  'The Collective taught me to put seed aside before we ate.',
  'I slept above a Dorset armory. I still wake up at roll call.',
  'I say the Deep Reach prayers to the Axis under my breath.',
];
export const names: Readonly<Record<string, string>> = {
  skin: 'Skin tone',
  hair: 'Hair',
  beard: 'Facial hair',
  color: 'Hair color',
  face: 'Portrait',
};
// The registry supplies the chosen pair of colors to every pattern sample.
const bands = 'var(--hull) 36%,var(--trim) 36% 48%,var(--hull) 48% 54%,var(--trim) 54% 60%,var(--hull) 60%';
const samples = {
  yard: 'linear-gradient(90deg,var(--hull) 46%,var(--trim) 46% 54%,var(--hull) 54%)',
  bands: `linear-gradient(115deg,${bands})`,
  chevron: `linear-gradient(30deg,${bands}) left / 50% 100% no-repeat,linear-gradient(-30deg,${bands}) right / 50% 100% no-repeat`,
  dazzle:
    'linear-gradient(61deg,transparent 37%,var(--hull) 37% 45%,transparent 45%),conic-gradient(from -30deg at 63% 85%,#101822 45deg,var(--hull) 45deg 73deg,var(--trim) 73deg 178deg,var(--hull) 178deg 327deg,var(--trim) 327deg)',
};
// The same for the inside: its steel, `--room`, under each finish.
const [groove, sheen] = ['#0006', '#fff3'];
const cells = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 20.8"><path d="M6 0v3.5L0 7v6.9l6 3.4v3.5M6 3.5L12 7v6.9l-6 3.4" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1.4"/></svg>',
);
const pressed = {
  plate: `linear-gradient(${sheen},transparent 14% 86%,${groove}),linear-gradient(90deg,transparent 48%,${groove} 48% 52%,transparent 52%),`,
  ribbed: `repeating-linear-gradient(90deg,${groove} 0 .12em,transparent .2em .36em,${sheen} .44em,${groove} .56em),`,
  quilted: `repeating-linear-gradient(45deg,transparent 0 .56em,${groove} .56em .66em),repeating-linear-gradient(-45deg,transparent 0 .56em,${groove} .56em .66em),`,
  hex: `url('data:image/svg+xml,${cells}') 0 0 / .9em 1.56em,`,
};
export const dyes: Readonly<Record<string, readonly string[]>> = {
  livery: liveries.map(({ paint, stripe }) => `linear-gradient(160deg,${paint} 68%,${stripe} 68%)`),
  pattern: patterns.map(({ id }) => samples[id]),
  interior: interiors.map(({ steel }) => `linear-gradient(160deg,${steel} 68%,#39434c 68%)`),
  finish: finishes.map(({ id }) => `${pressed[id]}var(--room)`),
  skin: ['#efb59a', '#e2a86c', '#c98c5a', '#b57c4e', '#965832', '#694739'],
  color: ['#181717', '#55392b', '#a74f2a', '#c69c61', '#827f82', '#beb8ae'],
};
export const planetDyes = ['', '#999c9e', '#edbf74', '#4f98a9', '#ca6942', '#d5a981', '#dfca8a', '#9ddbd5', '#5384c5'];
export const recordActions: Readonly<Record<string, string>> = {
  survey: 'Outskirts',
  boarding: 'Command bay',
  create: 'Appearance',
  history: 'History',
  foundries: 'The Foundries',
  search: 'Search party',
  breach: 'The passage',
  survivors: 'Quarantine',
  vault: 'The vault',
  exit: 'Outer lock',
  pad: 'Transmat defense',
  repair: 'Panther repair',
  chase: 'The road',
  tank: 'The Meerkat',
  axis: 'The second ring',
  orbit: 'Orbit',
};

export { freshPrefs, readPrefs } from '../platform/fieldPreferences.ts';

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
  password: string | null,
  valid: () => boolean,
  returning = false,
): { readonly why: string; readonly field: 'alias' | 'pass' } | null | 'invalid' {
  if (!(returning ? NAMED : ALIAS).test(alias.trim()))
    return { why: returning ? NAMED_REFUSED : ALIAS_REFUSED, field: 'alias' };
  if (!valid()) return 'invalid';
  if (password !== null && password.length < 8) return { why: PASSWORD_REFUSED, field: 'pass' };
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
  '<div id="portrait"><div class="idphoto"><canvas class="avatar" id="face" width="56" height="56" aria-label="Commander portrait"></canvas></div><div>' +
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
    '</span><button type="button" class="l" data-side="prev" id="l' +
    key +
    '" aria-label="Previous ' +
    label.toLowerCase() +
    '"></button><output id="v' +
    key +
    '" aria-live="polite"></output><button type="button" class="r" data-side="next" id="r' +
    key +
    '" aria-label="Next ' +
    label.toLowerCase() +
    '"></button>' +
    swatches +
    '</div>'
  );
}

export const localPilotCard = (): string =>
  card(
    badge('Stargrim', 'Solo campaign') +
      title('Choose a callsign') +
      '<p class="lead">Your crew will know their commander by this name.</p>' +
      '<form id="signup" autocomplete="off"><div class="fieldhead"><label for="alias">Callsign</label><span id="counter">0 / 18</span></div>' +
      '<input id="alias" type="text" required minlength="3" maxlength="18" placeholder="3–18 letters, 0–9 or _" autocomplete="off" spellcheck="false" autocapitalize="off" enterkeyhint="go" aria-describedby="err">' +
      '<div id="err" role="alert"></div><p class="note" id="saves">' +
      'Your campaign saves in this browser. Return here to continue.' +
      '</p><button id="submitLocal" type="submit" class="primary">Continue</button></form>',
    bar('Raum  /  Orbit', 'The Hollow Orbit'),
  );

/** Registration, or a `returning` player's sign-in. Where `discord` keeps the account already, registration
 *  asks no password. */
export const accountCard = (returning = false, discord = false): string => {
  const bare = discord && !returning;
  return card(
    badge('Stargrim', 'Online account') +
      title(returning ? 'Sign in' : bare ? 'Choose a username' : 'Create account') +
      '<p class="lead">' +
      (returning
        ? 'Enter your username and password.'
        : bare
          ? 'Discord is linked. Your username is also your commander’s callsign.'
          : 'Your username is also your commander’s callsign.') +
      '</p><form id="signup" autocomplete="off"><div class="fieldhead"><label for="alias">Username</label><span id="counter">0 / ' +
      (returning ? '20' : '18') +
      '</span></div><input id="alias" type="text" required minlength="3" maxlength="' +
      (returning ? '20' : '18') +
      '" placeholder="' +
      (returning ? '3–20' : '3–18') +
      ' letters, 0–9 or _" autocomplete="' +
      (returning ? 'username' : 'off') +
      '" spellcheck="false" autocapitalize="off" enterkeyhint="' +
      (bare ? 'go' : 'next') +
      '" aria-describedby="err">' +
      (bare
        ? ''
        : '<div class="fieldhead"><label for="pass">Password</label><span>8+ characters</span></div>' +
          (returning
            ? '<input id="pass" required type="password" placeholder="Your password" autocomplete="current-password" minlength="8">'
            : '<input id="pass" required type="password" placeholder="Choose a password" autocomplete="new-password" minlength="8">')) +
      (returning ? '' : legal) +
      '<div id="err" role="alert"></div><p class="note">' +
      (returning
        ? 'Forgot your password? Sign in with Discord if you linked it, then set a new one in Settings.'
        : 'Your progress is saved to your account.' + (bare ? '' : ' Your password is never stored as you type it.')) +
      '</p><div class="row"><button id="submitLocal" type="submit" class="primary">' +
      (returning ? 'Sign in' : bare ? 'Continue' : 'Create account') +
      '</button>' +
      (bare ? '' : button('discord', 'Use Discord')) +
      '</div>' +
      '<p class="note">' +
      (returning ? 'New here? ' : 'Already have an account? ') +
      '<button type="button" class="link" id="switchAccount">' +
      (returning ? 'Create account' : 'Sign in') +
      '</button></p></form>',
    bar('Raum  /  Orbit', 'The Hollow Orbit'),
  );
};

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
    : '<p>Stargrim keeps these on its servers: your callsign, your password as a salted hash, your progress, and when you last played. This browser keeps your sign-in and your settings.</p><p>Progress is your vessel, appearance, history, Foundry pledge, checkpoint, recovered tags, supplies, weapon, service record and last orbit.</p><p>If you link Discord, Stargrim also keeps your Discord ID, and its bot shows your commander’s name and faction on the Stargrim server.</p><p>If you add friends, Stargrim also keeps your friends, requests, blocks and Company. Your friends and your Company can see when you play and when you are in Sol Court.</p><p>AI commanders who fly with you remember how you fought beside them. They forget you within hours of your account being deleted, or once you have not flown with them for 180 days.</p><p>Delete your account, and all of this with it, in Settings.</p><p>To slow abuse, the servers count requests by network address for about two hours. Cloudflare, which hosts Stargrim, counts visits to its pages with Cloudflare Web Analytics.</p><p>Use Settings in the pause menu to clear what this browser keeps. Private windows can limit or reset browser storage.</p>') +
  button('backPolicy', 'Back to sign-up', true) +
  '</div>';

export const paintNames = liveries.map(({ name }) => name);
export const patternNames = patterns.map(({ name }) => name);
export const interiorNames = interiors.map(({ name }) => name);
export const finishNames = finishes.map(({ name }) => name);

/** A vessel's name and paint, as its registry and the large screen's first page both ask for them. */
export const registryFields =
  '<div class="fieldhead"><label for="hullName">Vessel name</label><span id="counter"></span></div>' +
  '<div class="row"><input type="text" id="hullName" required minlength="3" maxlength="' +
  NAME_LIMIT +
  '" spellcheck="false" autocorrect="off" autocapitalize="words" enterkeyhint="done" aria-describedby="err">' +
  button('suggest', 'Suggest') +
  '</div>' +
  '<div id="err" role="alert"></div>' +
  '<div class="set">' +
  row('livery', 'Hull colors', paintNames) +
  row('pattern', 'Pattern', patternNames) +
  '</div><div class="fieldhead hullSlots" aria-label="Insignia slots"><span data-hull-foundry>Foundry · No pledge</span><button id="unionGear" type="button" aria-haspopup="dialog" disabled>Union · Empty</button></div>';

/** The steel inside the vessel, which the large screen alone asks for. */
export const interiorFields =
  '<div class="set">' +
  row('interior', 'Interior color', interiorNames) +
  row('finish', 'Texture', finishNames) +
  '</div>';

/** The ship is the live preview. The registry only contains the decisions that change it. */
export const commissionCard = (recruit: string): string =>
  card(
    badge('Command record', '03 / 03') +
      title('Name your vessel') +
      '<p class="lead"><strong>' +
      plainText(recruit) +
      '</strong> is safely aboard.</p>' +
      '<form id="registry" autocomplete="off" novalidate>' +
      registryFields +
      '<p class="note">A pledge adds your faction’s insignia.</p>' +
      '<button type="submit" class="primary" id="go">Commission vessel</button></form>',
  );

/** The two identity screens share the same physical location. */
const aboard = (name: string) => bar('Raum  /  Command bay', plainText(name));

/** Appearance choices only. Wardrobe and headgear are set by the campaign. */
export const features = (options: Readonly<Record<string, readonly string[]>>) =>
  Object.entries(options).filter(([key]) => Object.hasOwn(names, key));

export const createCard = (options: Readonly<Record<string, readonly string[]>>, vessel?: string): string =>
  card(
    badge(vessel ? 'Command record' : 'Search Team 04', vessel ? '01 / 03' : '01 / 02') +
      person('Commander') +
      '<div class="set">' +
      features(options)
        .map(([key, list]) => row(key, names[key]!, list))
        .join('') +
      '</div>' +
      '<div class="fieldKit"><span>' +
      (vessel ? 'Fleet officer' : 'Militia fatigues') +
      '</span><span>Unaffiliated</span></div>' +
      '<div class="row tail">' +
      button('undoLook', 'Reset') +
      button('go', 'Confirm appearance', true) +
      '</div>',
    (vessel ? aboard(vessel) : bar('Deep Reach  /  Wreck', 'Field record')) +
      '<div role="group" aria-label="Commander preview" class="choice" id="rotation">' +
      '<button type="button" aria-label="Turn left" data-side="prev" class="l" id="turnLeft"></button>' +
      '<output id="heading" aria-live="polite">Front</output>' +
      '<button type="button" aria-label="Turn right" data-side="next" class="r" id="turnRight"></button></div>',
  );

const legacyIssue =
  '<div class="issue"><span>Starting weapon</span><i aria-hidden="true" id="starterIcon" class="weaponArt" hidden></i><strong id="issued"></strong></div>' +
  '<p class="note">This changes your first weapon only.</p>';

export const historyCard = (vessel?: string): string =>
  card(
    badge(vessel ? 'Command record' : 'Search Team 04', vessel ? '02 / 03' : '02 / 02') +
      person(vessel ? 'Background' : 'Your history') +
      '<div class="set">' +
      row('origin', 'Family origin', originList) +
      row('path', vessel ? 'Past ties' : 'Shelter or faith', historyList) +
      '</div>' +
      '<blockquote id="memory" aria-live="polite"></blockquote>' +
      (vessel ? '<p class="note">Your past is separate from the Foundry you will choose.</p>' : legacyIssue) +
      '<div class="row tail">' +
      button('editLook', 'Edit look') +
      button('go', vessel ? 'Confirm background' : 'Resume search', true) +
      '</div>',
    vessel ? aboard(vessel) : bar('Raum  /  Exploratory search', 'Deep Reach wreck'),
  );

/** The same recollection is shown on the commander's record in orbit. */
export function memoryOf(history: { readonly origin: number; readonly path: number }): string {
  return '“' + memories[history.origin] + ' ' + facts[history.path] + '”';
}

/** The recruit down, retried at `respawn`'s checkpoint, with reduced damage as the settings have it. */
export const defeatCard = (respawn: string, story: boolean): string =>
  card(
    badge('Signal lost', 'Team 04') +
      title('Recruit down') +
      '<p>Return to <strong>' +
      recordActions[respawn]! +
      '</strong> with full health and ammo.</p>' +
      button('retry', 'Retry checkpoint', true) +
      button('easy', story ? 'Retry: normal damage' : 'Retry: reduced damage'),
  );

/** The mission's end, with what was brought home. */
export const completeCard = (practice: boolean, bank?: LootBalance, vessel = DEFAULT_VESSEL): string =>
  card(
    badge('Extraction complete', practice ? 'Practice' : plainText(vessel)) +
      title('The Hollow Orbit') +
      (!practice && bank ? securedSummary(bank, vessel) : '') +
      (practice
        ? '<p>Practice complete. Your campaign save is unchanged.</p>'
        : '<p>Next launch resumes aboard your vessel in orbit.</p>') +
      (practice ? '' : button('board', 'Return to vessel', true)) +
      button('finish', 'Back to title', practice),
  );

/** What the skip button reads, by its label. */
export const SKIP: Readonly<Record<SkipLabel, string>> = {
  scene: 'Skip scene ››',
  cancel: 'Cancel transfer',
  pad: 'A &nbsp; Skip',
  touch: 'Skip ››',
  keys: 'Enter &nbsp; Skip ››',
};

/** What the canvas is named while the player takes the controls, by where. */
export function playingLabels(prefs: Prefs) {
  const keys = fieldKeys(prefs);
  const open = orbitalHint(prefs) + (prefs.ordnanceMode === 'hold' ? ' and' : ', then');
  return {
    title: 'Stargrim. Press Enter to start, B for the throw drill or V for the vault encounter.',
    drill: `Throw drill. ${open} press 1 to call the Gatling. ${keys.grenade} for frag, H for hands, P for menu.`,
    orbit:
      'Aboard your vessel in orbit. P opens the pause menu. At Raum, hold N, Y on a controller, or the Sol Court button to go there.',
    court:
      'Sol Court on Raum. Tab or View opens the city directory. P, Esc or Start opens the pause menu. Hold N, Y on a controller, or the Vessel button to board your vessel.',
    mission: `On a mission. Move with ${movementKeys(prefs)}. Hold ${keys.interact} by a gate to shut it. ${open} hold a displayed number to aim an orbital. Release the number to throw. ${keys.codex} for your codex, P or Esc to pause.`,
    raum: `Raum. Move with ${movementKeys(prefs)}. ${open} press a displayed number to call an orbital. ${keys.codex} for your codex, P or Esc to pause.`,
  };
}

/** What covers the stage, by why. */
export const covering = (loading: Loading): string =>
  loading.kind === 'signal' ? 'ACQUIRING SIGNAL' : 'Could not enter Raum. ' + loading.why;
