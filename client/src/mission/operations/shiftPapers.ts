// The desk has a working copy. The locker holds something a member of the
// shift kept. Neither needs the other, the safe or a particular visit order.
import type { ExpeditionPlan } from './expeditionPlan.ts';
import { contractOf } from './shiftContract.ts';
import { excerptOf } from './shiftRadio.ts';

export type Paper = 'desk' | 'locker';
type Slip = readonly [string, string];
type Papers = Record<'a' | 'b' | 'c', Record<Paper, Slip>>;
type Site = ExpeditionPlan['site'];

// Dates are transcribed from the paper. Nobody supplies an epoch, resolves
// a disputed reading or decides which name on a borrowed ticket is right.
const freight: Papers = {
  a: {
    desk: ['Boarding pass', 'Ren, age seven, has seat six from Earth to Mars.'],
    locker: ['Child’s mitten', 'Mom sewed my boarding pass inside the left thumb.'],
  },
  b: {
    desk: ['Terra school bill', 'We paid for the first classroom in year 38.'],
    locker: ['School key', 'The key leaves blue paint on the thumb of my mitten.'],
  },
  c: {
    desk: ['Dorset inspection', 'The girl in seat six had copper stitches in one shoe.'],
    locker: ['Mended shoe', 'Dad left the wire long so my toes could grow.'],
  },
};
const hollow: Papers = {
  a: {
    desk: ['Crimson rail book', 'On Mars the school bell hung above the crane shed.'],
    locker: ['Brass rubbing', 'A child rubbed the letters inside the bell with blue chalk.'],
  },
  b: {
    desk: ['Tool receipt', 'Jovian paid by weight for the brass from that school bell.'],
    locker: ['Bell rope', 'There’s a knot down low so Ren can reach.'],
  },
  c: {
    desk: ['Shaft survey', 'The hum shakes chalk loose from the letters inside the bell.'],
    locker: ['Saye’s notebook', 'My brother hears the bell through his teeth.'],
  },
};
const orbit: Papers = {
  a: {
    desk: ['Dorset watch log', 'The first Deep Reach vessel passed us with every window lit.'],
    locker: ['Search photograph', 'There’s a pear on each plate in the empty mess.'],
  },
  b: {
    desk: ['Search warrant', 'Dorset ordered another count of the empty berths above Raum.'],
    locker: ['Search tally', 'I put a pear in each bunk I’d checked.'],
  },
  c: {
    desk: ['Saturnian invoice', 'We packed those pears for Earth before we left Sol.'],
    locker: ['Fruit wrapper', 'The paper around my pear lists six girls named Ren.'],
  },
};
const water: Papers = {
  a: {
    desk: ['Ward survey', 'A waterline runs through the eyes of every child but Ren.'],
    locker: ['Class photograph', 'Ren wears one blue mitten in the first classroom on Earth.'],
  },
  b: {
    desk: ['Terra ward bill', 'We moved the beds upstairs when the school pumps failed.'],
    locker: ['Orr’s letter', 'Mom saved the class photograph by ironing it between towels.'],
  },
  c: {
    desk: ['Laundry book', 'Orr signed for six towels from the empty ward at 02:56.'],
    locker: ['Ward towel', 'A child’s face came off on the cloth under the iron.'],
  },
};
const pumps: Papers = {
  a: {
    desk: ['Pump test', 'The pump drew air at 02:53 and water at 02:56.'],
    locker: ['Water sample', 'Blue chalk settled in the neck of the bottle.'],
  },
  b: {
    desk: ['Crimson invoice', 'The pumps went from Mars to Earth on an empty ferry.'],
    locker: ['Fitter’s note', 'I wrote Saye inside the pump where nobody would paint.'],
  },
  c: {
    desk: ['Pump inspection', 'The waterline reaches the word Saye inside the spare pump.'],
    locker: ['Saye’s letter', 'Mom, how deep was the water in your classroom?'],
  },
};
const freightHold: Papers = {
  a: {
    desk: ['Passenger list', 'In year 8, seat six went to Ren’s school on Earth.'],
    locker: ['Ticket stub', 'Only the left half of a blue thumbprint remains.'],
  },
  b: {
    desk: ['Jovian fuel bill', 'Crimson bought fuel on Mars for six empty school boats.'],
    locker: ['Ren’s letter', 'Dad, why do they weigh us with the freight?'],
  },
  c: {
    desk: ['Hold inspection', 'The scale still reads the weight of a seven year old.'],
    locker: ['Scale ticket', 'My brother put his foot on the scale to come along.'],
  },
};
const buried: Papers = {
  a: {
    desk: ['Terra repair order', 'Run a copper wire from the school gate to bed nine.'],
    locker: ['Orr’s sketch', 'The wire ends in a loop around a woman’s finger.'],
  },
  b: {
    desk: ['Crimson parts bill', 'The wire for the ward came from a crane on Mars.'],
    locker: ['Cut glove', 'The scar on my finger goes all the way around.'],
  },
  c: {
    desk: ['Ward chart', 'Patient nine felt the hum first in her missing finger.'],
    locker: ['Orr’s note', 'She asked me to take off a ring she never wore.'],
  },
};
const wire: Papers = {
  a: {
    desk: ['Jovian mine survey', 'The copper wire ends six metres below the pump.'],
    locker: ['Saye’s glove', 'Someone stitched the empty finger shut with copper wire.'],
  },
  b: {
    desk: ['Mine phone book', 'Dial nine for the school on Earth during pump repairs.'],
    locker: ['Phone repair', 'I can hear the hum with the wire in my hand.'],
  },
  c: {
    desk: ['Cable test', 'The hum stopped when the fitter let go of the wire.'],
    locker: ['Fitter’s diary', 'I held it until the little girl finished spelling Ren.'],
  },
};
const lastWatch: Papers = {
  a: {
    desk: ['Deep Reach search', 'No crew aboard, just the hum and a ringing telephone.'],
    locker: ['Dorset patrol log', 'I let it ring nine times before I picked up.'],
  },
  b: {
    desk: ['Call slip', 'The caller wanted the night fitter on Earth.'],
    locker: ['Patrol diary', 'I told her the fitter had gone home years ago.'],
  },
  c: {
    desk: ['Phone inspection', 'The red telephone came from an empty Deep Reach vessel.'],
    locker: ['Patrol photograph', 'The cord ends in a clean cut beside the cradle.'],
  },
};
const lastWard: Papers = {
  a: {
    desk: ['Ward phone bill', 'The call to Uranus lasted from 02:56 until 03:10.'],
    locker: ['Orr’s diary', 'I held the telephone to her ear with my good hand.'],
  },
  b: {
    desk: ['Terra call slip', 'The school paid for one last call after Francis Hill died.'],
    locker: ['Pinned message', 'Dad, we’ll wait at the gate until you finish work.'],
  },
  c: {
    desk: ['Ward inventory', 'The red telephone went aboard with patient nine at 02:54.'],
    locker: ['Orr’s photograph', 'The red telephone hangs beside my bed in the empty ward.'],
  },
};
const deep: Papers = {
  a: {
    desk: ['Depth chart', 'Saye marked the waterline on the shaft wall every spring.'],
    locker: ['Chalk holder', 'Ren’s height on Earth fits between the last two marks.'],
  },
  b: {
    desk: ['Cage limit', 'The cage can take one stretcher or six children.'],
    locker: ['Saye’s tally', 'I counted six going down and five coming back.'],
  },
  c: {
    desk: ['Cage inspection', 'The lowest landing still has chalk on the call button.'],
    locker: ['Chalk drawing', 'Five children stand above the waterline holding a bell rope.'],
  },
};
const coldStore: Papers = {
  a: {
    desk: ['Saturnian recall', 'Keep the pears from row nine out of school kitchens.'],
    locker: ['Seed packet', 'Ren, save the seeds from row nine for Mars.'],
  },
  b: {
    desk: ['Crimson garden book', 'One pear tree took root in the school yard on Mars.'],
    locker: ['Pressed leaf', 'A girl in a blue mitten gave Dad this leaf.'],
  },
  c: {
    desk: ['Fruit inspection', 'The pears from row nine have no seeds.'],
    locker: ['Ren’s drawing', 'Our tree has six branches, one for each girl.'],
  },
};
const ward: Papers = {
  a: {
    desk: ['Isolation order', 'Separate the search crew who heard the hum above Raum.'],
    locker: ['Orr’s chart', 'We all drew the same tooth when the doctor asked.'],
  },
  b: {
    desk: ['Dental records', 'The pain moved when the Deep Reach wreck passed overhead.'],
    locker: ['Orr’s envelope', 'My first tooth came out biting a pear on Earth.'],
  },
  c: {
    desk: ['Terra dental card', 'Ren lost her first tooth at seven in year 8.'],
    locker: ['Class photograph', 'Ren smiles through the gap under a banner reading “Year 38.”'],
  },
};
const quarantine: Papers = {
  a: {
    desk: ['Shift order', 'Leave the lamps below until the search crew clears the shaft.'],
    locker: ['Saye’s letter', 'I lent my lamp to the man with the toothache.'],
  },
  b: {
    desk: ['Dorset search log', 'Lamp seven came off the empty Deep Reach vessel at 04:10.'],
    locker: ['Lamp repair', 'Ren asked me to leave the thumbprint under the glass.'],
  },
  c: {
    desk: ['Lamp inspection', 'The thumbprint under the glass belongs to a child.'],
    locker: ['Child’s letter', 'Dad, I left a pear in your helmet for later.'],
  },
};
const lowerHold: Papers = {
  a: {
    desk: ['Dorset salvage list', 'A watch from Mercury lay under six sacks of school shoes.'],
    locker: ['Ren’s receipt', 'The watch cost me my last week’s pay on Venus.'],
  },
  b: {
    desk: ['Watchmaker’s bill', 'Ren wanted a second hand big enough for the whole class.'],
    locker: ['Lesson plan', 'Have the children count the seconds between knocks.'],
  },
  c: {
    desk: ['Class exercise', 'Six children timed the knocks with one watch.'],
    locker: ['Exercise book', 'I got 04:10, but everyone else got 04:13.'],
  },
};

const files: Record<number, Partial<Record<Site, Papers>>> = {
  1: { wreck: freight, derelict: freightHold },
  2: { wreck: water, cave: pumps },
  3: { cave: hollow },
  4: { derelict: orbit },
  5: { wreck: buried, cave: wire },
  6: { wreck: lastWard, derelict: lastWatch },
  7: { wreck: ward, cave: quarantine, derelict: coldStore },
  8: { cave: deep, derelict: lowerHold },
};

export function papers({ seed, site }: ExpeditionPlan) {
  const kind = contractOf(seed);
  const sheet = files[kind]?.[site]?.[excerptOf(seed)];
  if (sheet) return { sheet, key: kind + '/' + site + '/' + excerptOf(seed) };
  return undefined;
}
