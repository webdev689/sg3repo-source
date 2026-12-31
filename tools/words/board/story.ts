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
const Moss = { who: 'Moss' };
const Kovac = { who: 'Kovac' };
const Adair = { who: 'Adair' };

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
      { from: 'passageDialogue/passages.breach', nth: [3] },
      { from: 'dialogue/breakerTalk' },
      { from: 'dialogue/breakersUp' },
    ],
  ],
  [
    'The archive',
    [
      { from: 'passageDialogue/passages.survivors' },
      { from: 'specimen/specimen_contact', ...Venn },
      { from: 'dialogue/tape' },
      { from: 'passageDialogue/afterArchive', nth: [1, 2] },
      { from: 'passageDialogue/afterArchive', nth: [3] },
      { from: 'specimen/ossuary_contact', ...Venn },
    ],
  ],
  [
    'Calling in the Gatling',
    [
      { from: 'steps/enter.Throw' },
      { from: 'dialogue/OrbitDialogue.read.inbound' },
      { from: 'dialogue/OrbitDialogue.read.heavy' },
    ],
  ],
  [
    'The vault and the Bulwark',
    [
      { from: 'steps/enter.Vault' },
      { from: 'steps/enter.Awaken', when: 'Read out by a screen reader' },
      { from: 'steps/enter.Boss' },
      { from: 'brood/call_brood', when: 'Read out by a screen reader' },
      { from: 'fire/wound' },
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
      { from: 'finale/DRIVE' },
      { from: 'finale/enter_finale', nth: [2] },
      { from: 'finale/ROAD_CALLS', nth: [1], ...Moss },
      { from: 'finale/CONTACTS', nth: [1], ...Moss },
      { from: 'finale/chase_beats', nth: [3], when: 'You have not fired yet' },
      { from: 'finale/CONTACTS', nth: [2], ...Moss },
      { from: 'finale/ROAD_CALLS', nth: [2], ...Kovac },
      { from: 'finale/ROAD_CALLS', nth: [3], ...Adair },
      { from: 'finale/CONTACTS', nth: [3], ...Moss },
      { from: 'finale/ROAD_CALLS', nth: [4], ...Kovac },
      { from: 'finale/ROAD_CALLS', nth: [5], ...Kovac },
      { from: 'finale/CONTACTS', nth: [4], ...Moss },
      { from: 'finale/ROAD_CALLS', nth: [6], ...Adair },
      { from: 'finale/CONTACTS', nth: [5], ...Moss },
      { from: 'finale/ROAD_CALLS', nth: [7], ...Adair },
      { from: 'finale/ROAD_CALLS', nth: [8], ...Kovac },
      { from: 'finale/CONTACTS', nth: [6], ...Moss },
      { from: 'finale/ROAD_CALLS', nth: [9], ...Moss },
      { from: 'finale/CONTACTS', nth: [7], ...Moss },
      { from: 'finale/ROAD_CALLS', nth: [10], ...Adair },
      { from: 'finale/ROAD_CALLS', nth: [11], ...Kovac },
      { from: 'finale/CONTACTS', nth: [8], ...Moss },
      { from: 'finale/chase_beats', nth: [1, 2], ...Moss, when: 'No side road for them to join from' },
    ],
  ],
  [
    'The Meerkat',
    [
      { from: 'finale/enter_finale', nth: [3] },
      { from: 'finale/tank_beats', nth: [1, 2], ...Moss },
      { from: 'finale/tank_beats', nth: [3, 4, 5, 6, 7] },
    ],
  ],
  ['The second ring', [{ from: 'finale/AXIS' }]],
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
