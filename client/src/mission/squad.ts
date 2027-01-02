// The soldiers of the player's squad, by the places on the pads the rules give them.
import type { Squadmate } from '../rules/squad.ts';
import { isPilotId } from '../platform/pilotGlyph.ts';
import { pairedAction, type CarryAction } from './recovery.ts';
import type { Player, Run } from './run.ts';

type State = Pick<Run, 'p' | 'squad'>;
type Body = Pick<Player, 'x' | 'z' | 'yaw' | 'vx' | 'vz' | 'bob' | 'motion'>;

export const mateAt = ({ squad }: Pick<Run, 'squad'>, slot: number): Squadmate | undefined =>
  squad?.mates.find((mate) => mate.slot === slot);

/** A relief pad can change hands mid-flight. Both the nameplate and the radio follow its current occupant. */
export function activePilot(company: Run['company'], { slot, seat, automated, away }: Squadmate) {
  // A reserve goes by the seat, which stays theirs when a player in Last Stand trades soldiers with them.
  const pilot = company?.airRoster?.[seat === undefined ? slot : company.owners.indexOf(seat)];
  if (!company || !pilot || !isPilotId(pilot.id)) return;
  if (!pilot.reserve) return seat === undefined && !automated && !away ? pilot : undefined;
  if (
    seat !== undefined &&
    seat !== company.seat &&
    away &&
    !company.badges?.[seat]?.account &&
    company.names[seat] === pilot.name
  )
    return pilot;
  return;
}

/** Of the squadmates `who` holds true of, the nearest to a place on the ground: whose a sound from there is. */
export function mateNear(
  { squad }: Pick<Run, 'squad'>,
  [x, z]: readonly [number, number],
  who: (mate: Squadmate) => boolean,
): Squadmate | undefined {
  const near = ({ p }: Squadmate) => Math.hypot(p.x - x, p.z - z);
  return squad?.mates.filter(who).sort((one, other) => near(one) - near(other))[0];
}

const bodyAt = (run: State, slot: number): Body | undefined => (slot === run.squad?.me ? run.p : mateAt(run, slot)?.p);

/** What a commander on the mission called and throws. */
type Hands = Partial<Pick<Squadmate, 'flight' | 'impact' | 'thrown' | 'frag'>>;
/** The same of every commander, the player first. */
export function handsOf({
  support,
  thrown,
  frag,
  squad,
}: Partial<Pick<Run, 'support' | 'thrown' | 'frag' | 'squad'>>): Hands[] {
  const own = {
    flight: support?.flight ?? null,
    impact: support?.impact ?? null,
    thrown: thrown ?? null,
    frag: frag ?? null,
  };
  return [own, ...(squad?.mates.filter(({ seat }) => seat !== undefined) ?? [])];
}

/** One of the squad in another's arms: who has them, how far along it is, and where each is. */
export interface Carry {
  readonly by: number;
  readonly slot: number;
  readonly action: CarryAction;
  readonly carrier: Body;
  readonly lying: Body;
}

/** Everyone of the squad who is being carried. */
export function carries(run: State): Carry[] {
  const { squad } = run;
  if (!squad) return [];
  return [{ slot: squad.me, fall: squad.fall, p: run.p }, ...squad.mates].flatMap(({ slot, fall, p }) => {
    if (!fall || fall.by === null || !pairedAction(fall.state)) return [];
    const carrier = bodyAt(run, fall.by);
    return carrier ? [{ by: fall.by, slot, action: { phase: fall.state, age: fall.age }, carrier, lying: p }] : [];
  });
}

/** The carry the player is part of, whoever has whom. */
export const ownCarry = (run: State) =>
  run.squad && carries(run).find(({ by, slot }) => by === run.squad!.me || slot === run.squad!.me);

/** How far the player's own soldier is from standing: on the ground, on one knee over somebody, or on their feet. */
export function stance({ squad }: Pick<Run, 'squad'>): 'down' | 'kneels' | 'stands' {
  if (squad?.fall) return 'down';
  return squad?.mates.some(({ fall }) => fall?.by === squad.me && fall.state === 'revive') ? 'kneels' : 'stands';
}

/** Whether the player's hands are on somebody, or they are on the ground: nothing of their arms shows or works. */
export const handsFull = ({ squad }: { readonly squad?: Run['squad'] | undefined }) =>
  !!squad && (!!squad.fall || squad.mates.some(({ fall }) => fall?.by === squad.me));
