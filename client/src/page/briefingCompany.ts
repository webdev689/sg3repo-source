// A Company at the pads together, as each page of it shows it: whose each pad is, who is ready, and what the player
// waits for. Whoever leads chooses the mission, and all of them say they are ready.
import { padsOf } from '../../../shared/rooms/rally.ts';
import type { BriefCompany } from '../platform/briefing.ts';
import type { PanelCue } from './panelSound.ts';
import { plainText as text } from './starfarerService.ts';

type Mate = BriefCompany['mates'][number];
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
    here = mates.filter(({ down }, i) => !down || i === you),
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
  sides: 'Only commanders pledged to one side of that front can fight there.',
};

const list = (names: readonly string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}` : names[0];

/** How the Company's pads stand for the player at `step`: `shown` is whether the map of the mission is there, and
 *  `squad` what is said of who stands on the player's own pads; one in no Company has them all to themselves, unless
 *  `gathered`. */
export function sharedFoot(
  company: BriefCompany | null | undefined,
  step: number,
  shown: boolean,
  {
    squad: [stands, words],
    fixed,
    gathered = true,
  }: { readonly squad: readonly [boolean, string]; readonly fixed: boolean; readonly gathered?: boolean },
): Foot {
  const act = step ? 'Ready up' : 'Squad',
    held = (said: string): Foot => ({ act, said, can: !step && shown });
  if (!company) return held(gathered ? 'Joining your Company.' : 'Reaching the front.');
  const { mates, you, led, ready, plan, count, refused, flown } = company,
    leads = leading(company),
    first = mates[0]!.name;
  if (flown === 'yours') return { act: 'Rejoin', said: 'Your squad is still on the mission.', can: true };
  if (flown) return held('Your Company is on a mission. You go on the next one.');
  if (count !== null) return { act: 'Cancel', said: `Transmat in ${count}`, can: true, counting: true };
  if (!led && !ready) return held('Waiting for whoever leads your Company.');
  if (!plan)
    return held(leads ? 'Set a landing site at the galaxy table first.' : `Waiting for ${first} to choose a mission.`);
  if (refused) return held(leads ? barred[refused] : `Waiting for ${first} to choose another.`);
  if (!step) {
    const picks = shown && !fixed ? 'Pick a point on the map to land there.' : '';
    return { act, said: leads ? picks : `${first} chooses the mission.`, can: shown };
  }
  if (!ready) return { act, said: words, can: shown && stands };
  const late = mates.filter((mate, i) => i !== you && !mate.ready).map(({ name }) => name);
  if (!led) late.unshift('whoever leads');
  return { act: 'Cancel', said: late.length ? `Waiting for ${list(late)!}.` : 'Everyone is ready.', can: true };
}

/** The sound of what changed at the pads: the count, or another who is ready. */
export function companyCue(was: BriefCompany | null, now: BriefCompany | null): PanelCue | undefined {
  if (!now) return undefined;
  if (now.count !== null && now.count !== was?.count) return was?.count ? 'menu.move' : 'menu.open';
  const set = now.mates.some(
    ({ name, ready }, i) => ready && i !== now.you && !was?.mates.some((mate) => mate.name === name && mate.ready),
  );
  return set ? 'menu.move' : undefined;
}

/** Everyone of the Company who is at the pads or still down, and how they stand, for the step whose pads are not
 *  shown. */
export const matesPanel = (company: BriefCompany | null | undefined) =>
  company && company.mates.length > 1
    ? company.mates
        .map(({ name, ready, down }, i) => {
          const how = down ? 'On the mission' : (i === company.you ? company.ready : ready) ? 'Ready' : 'Not ready';
          return `<li${how === 'Ready' ? ' data-ready' : ''}><i aria-hidden="true"></i><span><b>${text(i === company.you ? 'You' : name)}</b><small>${how}</small></span></li>`;
        })
        .join('')
    : '';
