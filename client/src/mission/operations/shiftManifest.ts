// The desk and the locker give the crew access. Only the soldier who opens
// the safe reads this paper. Each receipt adds a detail to another survey.
import type { ExpeditionPlan } from './expeditionPlan.ts';
import { excerptOf, type Excerpts } from './shiftRadio.ts';
import { papers } from './shiftPapers.ts';
import type { ExpeditionState } from '../../rules/operation.ts';

const slips: Excerpts<string> = {
  'Cinder coast': {
    a: 'Ren’s thumb covered the seven when I punched his ticket.',
    b: 'The boat left Earth with six empty seats.',
    c: 'Who signed for six children on Mars in Ren’s hand?',
  },
  'White shelf': {
    a: 'Orr set the dock clock by his watch every morning.',
    b: 'I buried that watch with the baby’s milk teeth.',
    c: 'Orr wound it at supper with his good hand.',
  },
  'Salt marsh': {
    a: 'Salvage both hinges from the blue school gate.',
    b: 'Dad wore the missing hinge inside his boot to Mars.',
    c: 'Our daughter drew the gate with both hinges on backwards.',
  },
  'Basalt flues': {
    a: 'We found the school bell under two feet of basalt.',
    b: 'Ren’s name was still chalked inside the bell.',
    c: 'I sold that bell on Earth to pay our fare.',
  },
  'Blue ice': {
    a: 'Save the bottom bunk for the boy with the lamp.',
    b: 'They sealed his lamp on Earth in front of me.',
    c: 'There’s a fresh thumbprint inside the glass.',
  },
  'Root vault': {
    a: 'Every time the pump stops, a woman starts counting children.',
    b: 'She gets to five and waits for a man to answer.',
    c: 'Ren asked why we’d put his voice on the tape.',
  },
  'Low orbit': {
    a: 'The girl handed up her ticket with both hands.',
    b: 'The auditor wants S-417 filed with the freight.',
    c: 'Both tickets tore where my thumb slipped.',
  },
  'Shatter belt': {
    a: 'Each shoebox held a left shoe.',
    b: 'I stitched that split toe with copper wire on Mars.',
    c: 'You can see my stitches in the class photograph from Earth.',
  },
  'Red giant': {
    a: 'Six yellow slips blew out when we opened the airlock.',
    b: 'I know the dates but I’ve never heard of these stations.',
    c: 'Orr, hold the boat until Ren comes down with the children.',
  },
};
export function manifest(plan: ExpeditionPlan) {
  return ['S-417', slips[plan.district][excerptOf(plan.seed)]] as const;
}
export function examinedPaper(plan: ExpeditionPlan, s: ExpeditionState) {
  const c = s.cargo;
  if (!c?.source || c.index === undefined) return;
  const f = s.finds[c.index];
  if (!f?.searched) return;
  if (f.container === 'safe' && f.cache === 'vault' && f.seals === 3)
    return { kind: 'manifest', note: manifest(plan), point: f } as const;
  if (f.container !== 'desk' && f.container !== 'locker') return;
  const stack = papers(plan);
  if (stack) return { kind: f.container, note: stack.sheet[f.container], point: f } as const;
  return undefined;
}
