// The Last Shift, as it is read: the log the power brings back and the roll the squad came for. The same names stand
// in the roll room and at the memorial in Sol Court. The one who stayed is the last of each.
import { calls, type Place } from './lastShiftCalls.ts';
import type { Source } from './fieldEvidence.ts';

export type Fragment = readonly [source: string, line: string];
type Papers = { readonly log: Fragment; readonly roll: Fragment; readonly names: readonly string[] };

export const records: Record<Place, Papers> = {
  wreck: {
    log: ['Ward log', 'At 04:10 the ward went dark with nine patients still in bed.'],
    roll: ['Ward roll', 'Under the nine patients, someone has written in Orr.'],
    names: [
      'A. Marek',
      'V. Tran',
      'M. Birch',
      'L. Strand',
      'N. Abbas',
      'K. Novak',
      'R. Cole',
      'T. Ilves',
      'O. Haas',
      'S. Orr',
    ],
  },
  cave: {
    log: ['Winch log', 'At 04:10 the cage went down with the brake held by hand.'],
    roll: ['Crew roll', 'One Saye is crossed out and another is written in.'],
    names: [
      'D. Pruitt',
      'N. Okoye',
      'C. Brandt',
      'W. Tamm',
      'E. Sokol',
      'J. Varga',
      'R. Farrow',
      'T. Greaves',
      'M. Saye',
    ],
  },
  derelict: {
    log: ['Ship log', 'At 04:10 the cold store was sealed from the outside.'],
    roll: ['Crew roll', 'Five names are ticked at the cold store, and Ren’s isn’t.'],
    names: ['P. Noor', 'G. Moll', 'I. Castell', 'L. Tully', 'H. Dace', 'B. Ren'],
  },
};

interface StoryPage {
  readonly id: string;
  readonly kind: Source;
  readonly place: Place;
  readonly who: string;
  readonly text: string;
}
/** Every page the Archive can hold, in the order the story is told. A kept page shows the words the game has now. */
export const storyPages: readonly StoryPage[] = (Object.keys(records) as Place[]).flatMap((place) => {
  const { log, roll, names } = records[place];
  const heard = calls[place].opened;
  const page = (kind: Source, [who, text]: Fragment): StoryPage => ({ id: kind + '/' + place, kind, place, who, text });
  return [
    page('document', log),
    page('roll', [roll[0], roll[1] + '\n' + names.join(', ')]),
    page('recording', [heard.at(-1)![1], heard.map(([, who, words]) => who + ': ' + words).join('\n')]),
  ];
});
