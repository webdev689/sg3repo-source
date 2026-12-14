// What the testground's panel offers and asks, apart from the elements that show it: each choice's words and values,
// the ask each choice makes of the figure, the value each shows for the figure as it is, a move's name in plain words,
// and the controls' list, read from the bindings so the list never says other than the keys do.
import { type Ask, BINDINGS, HAIRS, type Shown, SIGHTS, SKINS, WEAPONS } from '../../platform/testground.ts';

/** A choice in the panel: its name, its label, and its options' values and words. */
export interface Choice {
  readonly name: 'skin' | 'hair' | 'outfit' | 'helmet' | 'weapon' | 'view' | 'sight';
  readonly label: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
}

const words = (pairs: readonly (readonly [string, string])[]) => pairs.map(([value, label]) => ({ value, label }));

export const CHOICES: readonly Choice[] = [
  {
    name: 'skin',
    label: 'Skin tone',
    options: words(SKINS.map((skin) => [skin, { skin_fair: 'Fair', skin_mid: 'Medium', skin_deep: 'Deep' }[skin]])),
  },
  {
    name: 'hair',
    label: 'Hair',
    options: words(HAIRS.map((hair) => [hair, hair.charAt(0).toUpperCase() + hair.slice(1)])),
  },
  {
    name: 'outfit',
    label: 'Outfit',
    options: words([
      ['usc_patrol', 'USC patrol'],
      ['meridian', 'Meridian'],
      ['none', 'None'],
    ]),
  },
  {
    name: 'helmet',
    label: 'Helmet',
    options: words([
      ['on', 'On'],
      ['off', 'Off'],
    ]),
  },
  {
    name: 'weapon',
    label: 'Weapon',
    options: words(WEAPONS.map((weapon) => [weapon, { none: 'None', blade: 'Blade', rifle: 'Rifle' }[weapon]])),
  },
  {
    name: 'view',
    label: 'View',
    options: words([
      ['third', 'Third person'],
      ['first', 'First person'],
    ]),
  },
  {
    name: 'sight',
    label: 'Rifle sight',
    options: words(SIGHTS.map((sight) => [sight, { iron: 'Iron sights', reddot: 'Red dot', optic: 'Optic' }[sight]])),
  },
];

/** The value each choice shows for the figure as `shown`. */
export function valuesOf(shown: Shown): Readonly<Record<Choice['name'], string>> {
  const { dress } = shown;
  return {
    skin: dress.skin,
    hair: dress.hair,
    outfit: dress.outfit,
    helmet: dress.helmet ? 'on' : 'off',
    weapon: shown.weapon,
    view: shown.firstPerson ? 'first' : 'third',
    sight: shown.sight,
  };
}

/** The ask choosing `value` in `name` makes; null for a value the choice does not offer. */
export function askOf(name: Choice['name'], value: string): Ask | null {
  const offered = CHOICES.find((choice) => choice.name === name)?.options.some((option) => option.value === value);
  if (!offered) return null;
  switch (name) {
    case 'skin':
      return { kind: 'dress', dress: { skin: value as Shown['dress']['skin'] } };
    case 'hair':
      return { kind: 'dress', dress: { hair: value as Shown['dress']['hair'] } };
    case 'outfit':
      return { kind: 'dress', dress: { outfit: value as Shown['dress']['outfit'] } };
    case 'helmet':
      return { kind: 'dress', dress: { helmet: value === 'on' } };
    case 'weapon':
      return { kind: 'arm', weapon: value as Shown['weapon'] };
    case 'view':
      return { kind: 'person', first: value === 'first' };
    case 'sight':
      return { kind: 'sight', sight: value as Shown['sight'] };
  }
}

/** A move's name in plain words: `blade_over` is "blade over". */
export const moveWords = (move: string): string => move.replaceAll('_', ' ');

/** A key or a button as a player knows it. */
export function keyWords(name: string): string {
  const named: Readonly<Record<string, string>> = {
    button0: 'Left button',
    button2: 'Right button',
    button3: 'Back side button',
    Space: 'Space',
    ShiftLeft: 'Shift',
    ArrowLeft: 'Left arrow',
    ArrowRight: 'Right arrow',
    ArrowUp: 'Up arrow',
    ArrowDown: 'Down arrow',
  };
  return named[name] ?? name.replace(/^(Key|Digit)/, '');
}

/** What each control does, in the order the list shows them. */
const DOES: readonly (readonly [readonly (keyof typeof BINDINGS)[], string])[] = [
  [['forward', 'left', 'back', 'right'], 'move'],
  [['turnLeft', 'turnRight', 'lookUp', 'lookDown'], 'look'],
  [['run'], 'run'],
  [['crouch'], 'crouch'],
  [['jump'], 'jump, mantle or vault'],
  [['person'], 'first or third person'],
  [['blade'], 'draw or put away the blade'],
  [['rifle'], 'draw or put away the rifle'],
  [['ready'], 'draw or put away'],
  [['swing'], 'swing the blade; with empty hands, draw the last weapon'],
  [['aim'], 'aim the rifle: over the shoulder, or down the sights in first person'],
  [['fire'], 'fire the rifle; with empty hands, draw the last weapon'],
  [['reload'], 'reload'],
  [['helmet'], 'helmet on or off'],
];

/** The controls' list: each line its keys and what they do; the mouse turns the look once the canvas is clicked. */
export function controlLines(): string[] {
  const unshifted = (names: readonly string[]) => names.filter((name) => name !== 'ShiftRight');
  const lines = DOES.map(([actions, does]) => {
    const keys = actions.flatMap((action) => unshifted(BINDINGS[action]).map(keyWords));
    return `${keys.join(', ')}: ${does}`;
  });
  return ['Click the view, then the mouse looks', ...lines, 'Wheel: camera nearer or farther'];
}
