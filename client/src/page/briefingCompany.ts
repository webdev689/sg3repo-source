import { unionName } from '../platform/unionTags.ts';
// Those a mission is planned with, one player or a Company, as each page shows them: whose each pad is, where each
// would land, and what the player waits for. Whoever leads chooses the mission, and the rest their own squad.
import { padsOf } from '../../../shared/rooms/rally.ts';
import type { BriefCompany, MissionKind } from '../platform/briefing.ts';
import type { PanelCue } from './panelSound.ts';
import { plainText as text } from './starfarerService.ts';

type Mate = BriefCompany['mates'][number];
/** A pad: which of its commander's own it is, and that commander, where they are not the player. */
export interface Spot {
  readonly nth: number;
  readonly mate?: Mate;
  readonly reserves?: Mate['squad'];
}
export const own: readonly Spot[] = [0, 1, 2, 3].map((nth) => ({ nth }));

/** Whose each of the four pads is if everyone comes, all of them the player's until the Company's room is heard. */
export function spotsOf(company: BriefCompany | null | undefined): readonly Spot[] {
  if (!company) return own;
  const { mates, you } = company,
    here = mates.filter((mate, i) => !mate.down || i === you),
    filled = here.map(() => 0);
  return padsOf(here.length).map((seat) => {
    const mate = here[seat]!,
      nth = filled[seat]!++;
    const owner = mate === mates[you] ? { nth } : { nth, mate };
    return nth && mate.relief ? { ...owner, reserves: mate.relief } : owner;
  });
}

/** What the button that goes on does, whether it can, and the line beside it. */
export interface Foot {
  readonly act: string;
  readonly said: string;
  readonly can: boolean;
}
export const nexts = ['Squad', 'Lock in'] as const;

/** Why a mission cannot be begun, for whoever chose it. */
const barred: Readonly<Record<NonNullable<BriefCompany['refused']>, string>> = {
  ground: 'That mission did not start. Choose another.',
  war: 'The front could not be checked. Try again.',
  quiet: 'No fighting there now. Choose another landing site.',
  sides: 'Everyone in your Company must be on the same side of that front.',
};

const sentence = (words: string) => words[0]!.toUpperCase() + words.slice(1);
/** Where one of them is. */
const whereabouts = ({ at, down, ready }: Mate) =>
  down
    ? 'on the mission'
    : { city: 'in Sol Court', vessel: 'aboard', console: 'at the galaxy map', pads: ready ? 'ready' : 'at the pads' }[
        at
      ];

/** How far the mission is decided for the player at `step`: `shown` is whether its map is there, `squad` what is said
 *  of who stands on the player's own pads, and `leads` whether the mission is theirs to choose. */
export function sharedFoot(
  company: BriefCompany | null | undefined,
  step: number,
  shown: boolean,
  {
    squad: [stands, words],
    fixed,
    leads,
  }: Pick<Decided, 'fixed' | 'leads'> & { readonly squad: readonly [boolean, string] },
): Foot {
  const act = nexts.at(step)!,
    held = (said: string): Foot => ({ act, said, can: !step && shown });
  if (!company) return held('Connecting.');
  const { mates, plan, locked, refused, flown } = company,
    leader = mates.find((mate) => mate.leads),
    first = leader ? unionName(leader.name, leader.tag) : 'your leader';
  if (flown === 'yours') return held('Your squad is still on a mission. Rejoin it at a transmat pad.');
  if (flown) return held('Your Company is deployed. Check the transmat pad for a relief seat.');
  if (!plan) return held(leads ? 'Preparing the mission.' : `Waiting for ${first} to choose a mission.`);
  if (refused) return held(leads ? barred[refused] : `Waiting for ${first} to choose another.`);
  if (leads)
    return {
      act,
      said: step ? words : pickWords({ shown, fixed, locked }, plan.kind),
      can: shown && (!step || stands),
    };
  const chose = `${sentence(first)} ${locked ? 'locked in the mission.' : 'chooses the mission.'}`;
  if (step) return { act, said: stands ? `${words} ${chose}` : words, can: shown && stands };
  return { act, said: shown && !fixed && !locked ? `Mark where you would land. ${chose}` : chose, can: shown };
}

interface Decided {
  readonly shown: boolean;
  /** The ground has one place to land. */
  readonly fixed: boolean;
  readonly locked: boolean;
  readonly leads: boolean;
}
/** What whoever chooses the mission is told beside its map. */
export function pickWords({ shown, fixed, locked }: Omit<Decided, 'leads'>, kind: MissionKind) {
  if (locked) return 'Locked in. A change closes the pads.';
  if (!shown || fixed) return '';
  return kind === 'conquest'
    ? 'Pick a point to land by the nearest friendly post.'
    : 'Pick a point on the map to land there.';
}

/** Where the Company would land, as each has marked it on the map, by their place among the mates. */
export interface Mark {
  readonly mate: number;
  readonly name: string;
  readonly yours: boolean;
  readonly x: number;
  readonly z: number;
}
export const marksOf = (company: BriefCompany | null | undefined): readonly Mark[] =>
  company?.mates.flatMap(({ name, tag, mark }, mate) =>
    mark ? [{ mate, name: unionName(name, tag), yours: mate === company.you, x: mark.x, z: mark.z }] : [],
  ) ?? [];

/** Who else has marked a landing since `was`, for a screen reader; '' for nobody. */
export function marked(was: BriefCompany | null, now: BriefCompany | null): string {
  const before = marksOf(was);
  const fresh = marksOf(now).filter(
    ({ name, yours, x, z }) => !yours && !before.some((mark) => mark.name === name && mark.x === x && mark.z === z),
  );
  return fresh.map(({ name }) => `${name} marked a landing.`).join(' ');
}

/** The sound of what another did: locked in the mission, or marked a landing. */
export function companyCue(was: BriefCompany | null, now: BriefCompany | null): PanelCue | undefined {
  if (now?.locked && was && !was.locked && !now.mates[now.you]?.leads) return 'menu.open';
  return marked(was, now) ? 'menu.move' : undefined;
}

/** Everyone of the Company who is in the game, and where they are. */
export const matesPanel = (company: BriefCompany | null | undefined) =>
  company && company.mates.length > 1
    ? company.mates
        .map((mate, i) => {
          const where = whereabouts(mate),
            how = mate.leads ? `Leads, ${where}` : sentence(where);
          return `<li${mate.ready ? ' data-ready' : ''}${mate.leads ? ' data-leads' : ''}><i aria-hidden="true"></i><span><b>${text(i === company.you ? 'You' : unionName(mate.name, mate.tag))}</b><small>${how}</small></span></li>`;
        })
        .join('')
    : '';
