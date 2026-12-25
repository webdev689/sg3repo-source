// Those at the pads together, one player or a Company, as each page shows them: whose each pad is, who is ready, where
// each would land, and what the player waits for. Whoever leads chooses the mission, and all of them say they are
// ready.
import { padsOf } from '../../../shared/rooms/rally.ts';
import type { BriefCompany } from '../platform/briefing.ts';
import type { PanelCue } from './panelSound.ts';
import { plainText as text } from './starfarerService.ts';

type Mate = BriefCompany['mates'][number];
const atPads = ({ at, down }: Mate) => at === 'pads' && !down;
/** A pad: which of its commander's own it is, and that commander, where they are not the player. */
export interface Spot {
  readonly nth: number;
  readonly mate?: Mate;
}
export const own: readonly Spot[] = [0, 1, 2, 3].map((nth) => ({ nth }));

/** Whose each of the four pads is, every one the player's until the Company's room is heard. */
export function spotsOf(company: BriefCompany | null | undefined): readonly Spot[] {
  if (!company) return own;
  const { mates, you } = company,
    here = mates.filter((mate, i) => atPads(mate) || i === you),
    filled = here.map(() => 0);
  return padsOf(here.length).map((seat) => {
    const mate = here[seat]!,
      nth = filled[seat]!++;
    return mate === mates[you] ? { nth } : { nth, mate };
  });
}

/** Whether the mission is the player's to choose, which it is until their Company's room is heard. */
export const leading = (company: BriefCompany | null | undefined) => !company || (company.led && !company.you);

/** What the button that goes on does, whether it can, and the line beside it. */
export interface Foot {
  readonly act: string;
  readonly said: string;
  readonly can: boolean;
  readonly counting?: boolean;
}

/** Why a mission cannot be begun, for whoever chose it. */
const barred: Readonly<Record<NonNullable<BriefCompany['refused']>, string>> = {
  ground: 'That mission did not start. Choose another.',
  quiet: 'No fighting there now. Set a landing site on a front.',
  sides: 'Everyone in your Company must be on the same side of that front.',
};

const sentence = (words: string) => words[0]!.toUpperCase() + words.slice(1);
/** Where one is who is not at the pads. */
const whereabouts = ({ at, down }: Mate) => (down ? 'on the mission' : at === 'city' ? 'in Sol Court' : 'aboard');
const list = (names: readonly string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}` : names[0];

/** How the Company's pads stand for the player at `step`: `shown` is whether the map of the mission is there, and
 *  `squad` what is said of who stands on the player's own pads. */
export function sharedFoot(
  company: BriefCompany | null | undefined,
  step: number,
  shown: boolean,
  { squad: [stands, words], fixed }: { readonly squad: readonly [boolean, string]; readonly fixed: boolean },
): Foot {
  const act = step ? 'Ready up' : 'Squad',
    held = (said: string): Foot => ({ act, said, can: !step && shown });
  if (!company) return held('Connecting to the transmat.');
  const { mates, you, led, ready, plan, count, wait, refused, flown } = company,
    leads = leading(company),
    first = mates.find((mate) => mate.leads)?.name ?? 'whoever leads your Company';
  if (flown === 'yours') return { act: 'Rejoin', said: 'Your squad is still on the mission.', can: true };
  if (flown) return held('Your Company is on a mission. You go on the next one.');
  if (count !== null) return { act: 'Cancel', said: `Transmat in ${count}`, can: true, counting: true };
  if (!plan)
    return held(leads ? 'Set a landing site on the galaxy map first.' : `Waiting for ${first} to choose a mission.`);
  if (refused) return held(leads ? barred[refused] : `Waiting for ${first} to choose another.`);
  if (!step) {
    const picks = leads
      ? 'Pick a point on the map to land there.'
      : `Mark where you would land. ${sentence(first)} chooses.`;
    return { act, said: shown && !fixed ? picks : leads ? '' : `${sentence(first)} chooses the mission.`, can: shown };
  }
  if (!ready) return { act, said: words, can: shown && stands };
  const names = (those: readonly Mate[]) => list(those.map(({ name }) => name))!,
    late = mates.filter((mate, i) => i !== you && atPads(mate) && !mate.ready),
    // Nobody goes without whoever leads, and the rest who are elsewhere are waited for a while.
    away = mates.filter((mate, i) => i !== you && !atPads(mate)),
    chief = away.find((mate) => mate.leads);
  const said = late.length
    ? `Waiting for ${names(late)}.`
    : !led
      ? `Waiting for ${chief ? `${chief.name}, ${whereabouts(chief)}` : first}.`
      : wait !== null && away[0]
        ? `Waiting ${wait} s for ${away[1] ? names(away) : `${away[0].name}, ${whereabouts(away[0])}`}.`
        : 'Everyone is ready.';
  return { act: 'Cancel', said, can: true };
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
  company?.mates.flatMap(({ name, mark }, mate) =>
    mark ? [{ mate, name, yours: mate === company.you, x: mark.x, z: mark.z }] : [],
  ) ?? [];

/** Who else has marked a landing since `was`, for a screen reader; '' for nobody. */
export function marked(was: BriefCompany | null, now: BriefCompany | null): string {
  const before = marksOf(was);
  const fresh = marksOf(now).filter(
    ({ name, yours, x, z }) => !yours && !before.some((mark) => mark.name === name && mark.x === x && mark.z === z),
  );
  return fresh.map(({ name }) => `${name} marked a landing.`).join(' ');
}

/** The sound of what changed at the pads: the count, another who is ready, or a landing marked. */
export function companyCue(was: BriefCompany | null, now: BriefCompany | null): PanelCue | undefined {
  if (!now) return undefined;
  if (now.count !== null && now.count !== was?.count) return was?.count ? 'menu.move' : 'menu.open';
  const set = now.mates.some(
    ({ name, ready }, i) => ready && i !== now.you && !was?.mates.some((mate) => mate.name === name && mate.ready),
  );
  return set || marked(was, now) ? 'menu.move' : undefined;
}

/** Everyone of the Company who is in the game, and how they stand, for the step whose pads are not shown. */
export const matesPanel = (company: BriefCompany | null | undefined) =>
  company && company.mates.length > 1
    ? company.mates
        .map((mate, i) => {
          const { name, ready } = mate,
            here = i === company.you || atPads(mate),
            how = here
              ? (i === company.you ? company.ready : ready)
                ? 'Ready'
                : 'Not ready'
              : sentence(whereabouts(mate));
          return `<li${how === 'Ready' ? ' data-ready' : ''}><i aria-hidden="true"></i><span><b>${text(i === company.you ? 'You' : name)}</b><small>${how}</small></span></li>`;
        })
        .join('')
    : '';
