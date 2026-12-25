// The order a player hears The Hollow Orbit in, for the text board: its moments, and the code that holds each one's
// lines. Where a recording or a call waits on the player, it stands where they first can hear it.

/** Lines of one place in the code, its file's name and gameWords.ts's `from`. */
interface Part {
  readonly from: string;
  /** Which of them, counted from 1, and in what order; without it, all. */
  readonly nth?: readonly number[];
  /** Who says them, where the code does not say it beside them. */
  readonly who?: string;
  /** What must be so for a player to hear them. */
  readonly when?: string;
}

const Venn = { who: 'Venn' };

export const STORY: readonly (readonly [string, readonly Part[]])[] = [
  ['Search Four finds the wreck', [{ from: 'dialogue/scenes.survey' }]],
  ['The hatch opens', [{ from: 'dialogue/scenes.descent' }]],
  ['You wake, and the commander calls', [{ from: 'dialogue/scenes.radio' }]],
  [
    'Hale',
    [
      { from: 'rescueDialogue/rescueLines.find' },
      { from: 'rescueDialogue/rescueLines.lift' },
      { from: 'rescueDialogue/rescueLines.carry' },
      { from: 'rescueDialogue/rescueLines.lower' },
      { from: 'rescueDialogue/rescueLines.blast' },
      { from: 'rescueDialogue/rescueLines.revive' },
      { from: 'rescueDialogue/rescueLines.loss' },
    ],
  ],
  [
    'The walk to the sealed intake',
    [{ from: 'passageDialogue/passages.search' }, { from: 'passageDialogue/approachSeal' }],
  ],
  ['First contact', [{ from: 'dialogue/scenes.breach' }]],
  [
    'The two breakers',
    [
      { from: 'passageDialogue/passages.breach', nth: [1, 2] },
      { from: 'dialogue/tagLines', nth: [1], who: 'Iles', when: 'Iles’s tag' },
      { from: 'passageDialogue/passages.breach', nth: [3] },
      { from: 'dialogue/breakerTalk' },
      { from: 'dialogue/breakersUp' },
    ],
  ],
  [
    'The archive',
    [
      { from: 'passageDialogue/passages.survivors', nth: [1] },
      { from: 'specimen/specimen_contact', ...Venn },
      { from: 'dialogue/tagLines', nth: [2], who: 'Okafor', when: 'Okafor’s tag' },
      { from: 'passageDialogue/passages.survivors', nth: [2] },
      { from: 'dialogue/tape' },
      { from: 'passageDialogue/afterArchive', nth: [1, 2] },
      { from: 'dialogue/tagLines', nth: [3], who: 'Reyes', when: 'Reyes’s tag' },
      { from: 'passageDialogue/afterArchive', nth: [3] },
    ],
  ],
  [
    'Calling in the Gatling',
    [
      { from: 'dialogue/OrbitDialogue.read.throw.text', ...Venn },
      { from: 'dialogue/OrbitDialogue.read.inbound' },
      { from: 'dialogue/OrbitDialogue.read.heavy' },
    ],
  ],
  [
    'The vault and the Bulwark',
    [
      { from: 'dialogue/OrbitDialogue.read.vault' },
      { from: 'steps/enter.Boss', ...Venn },
      { from: 'dialogue/OrbitDialogue.read.boss.text', ...Venn },
    ],
  ],
  ['Out of the wreck', [{ from: 'dialogue/scenes.exit' }, { from: 'dialogue/scenes.emerge' }]],
  [
    'The relay yard',
    [
      { from: 'dialogue/scenes.pad' },
      { from: 'dialogue/yardCall', nth: [1], ...Venn, when: 'First relay' },
      { from: 'dialogue/yardCall', nth: [2], ...Venn, when: 'Both, riflemen left' },
      { from: 'dialogue/OrbitDialogue.read.text', ...Venn, when: 'Riflemen cleared' },
      { from: 'dialogue/yardCall', nth: [3], ...Venn, when: 'Both, yard clear' },
    ],
  ],
  ['Holding the transmat', [{ from: 'dialogue/scenes.siege' }, { from: 'dialogue/scenes.strafe' }]],
  [
    'Mending the Panther',
    [
      { from: 'finale/enter_finale', nth: [1] },
      { from: 'finale/repair_beats', nth: [1] },
      { from: 'finale/pick_up_tool' },
      { from: 'finale/repair_beats', nth: [2, 3] },
      { from: 'finale/repair_beats', nth: [4], when: 'Riflemen at the fence' },
      { from: 'finale/repair_beats', nth: [5] },
    ],
  ],
  [
    'The chase',
    [
      { from: 'finale/enter_finale', nth: [2] },
      { from: 'finale/chase_beats', nth: [1], who: 'Moss', when: 'One Panther' },
      { from: 'finale/chase_beats', nth: [4], when: 'You have not fired yet' },
      { from: 'finale/chase_beats', nth: [2], who: 'Moss', when: 'Two Panthers' },
      { from: 'finale/chase_beats', nth: [3], who: 'Adair', when: 'Three Panthers' },
    ],
  ],
  ['The Meerkat', [{ from: 'finale/enter_finale', nth: [3] }, { from: 'finale/tank_beats' }]],
  ['The second ring', [{ from: 'finale/' }]],
  ['The commander over Raum', [{ from: 'dialogue/scenes.boarding' }]],
  ['Talking the Foundries over', [{ from: 'dialogue/scenes.foundries' }]],
  ['The last order', [{ from: 'dialogue/scenes.meeting' }]],
  [
    'Names on the captions',
    [
      { from: 'dialogue/OrbitDialogue.read.speaker' },
      { from: 'dialogue/OrbitDialogue.read.alias' },
      { from: 'dialogue/OrbitDialogue.read.label' },
    ],
  ],
];
