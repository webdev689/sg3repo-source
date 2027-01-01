// The background flight resolves a single dangerous contact. Keep the actual
// patients and helpers on the pad report used by both medicine and title credit.
import type { PilotResult } from '../../shared/crew/commandPayment.ts';
import { roll } from '../../shared/crew/recruitIdentity.ts';

type Team = PilotResult['team'];

// Even a Grim Defense has two shared revives. Stay within that budget on every
// mission. A survivor can also carry one soldier aboard after the revives.
const revives = 2;
export function aid(team: Team, seed: number, level: number, won: boolean): Team {
  if (team.length < 2 || team.some((one) => one.status !== 'standing' || one.lastStand || one.rescued.length))
    return team;
  // Withdrawals already have casualties. On a win, resolve who fell before
  // extraction from exposure, difficulty and the wounds taken on this flight.
  const exposed = team.map(({ damage, maxHp, downs }, pad) => ({
    pad,
    risk: downs ? 1 : won ? 0.08 + 0.04 * level + (0.3 * damage) / maxHp : 0,
    draw: roll(seed, pad, 'casualty'),
  }));
  const fallen = exposed.filter(({ draw, risk }) => draw < risk).sort((a, b) => a.draw - a.risk - (b.draw - b.risk));
  if (!fallen.length) return team;
  // A victory needs a survivor to do the lifting. On withdrawal never invent
  // a rescuer when all we know is that every soldier went down.
  if (won && fallen.length === team.length) fallen.pop();
  const standing = exposed.filter((one) => !fallen.includes(one));
  if (!standing.length) return team;

  const result = team.map((one) => ({ ...one, rescued: [] as number[] }));
  // As in Squad::count_down, this is the count before anyone gets back up.
  if (standing.length === 1) result[standing[0]!.pad]!.lastStand = true;
  const carry = won && (fallen.length > revives || roll(seed, 'lift') < 0.18);
  for (const [index, { pad }] of fallen.entries()) {
    const lifted = carry && index === fallen.length - 1;
    if (!lifted && index >= revives) break;
    const helper = standing[Math.floor(roll(seed, pad, 'helper') * standing.length)]!.pad;
    const patient = result[pad]!;
    if (!patient.downs) {
      patient.downs = 1;
      patient.damage += patient.maxHp;
    }
    if (lifted) {
      patient.status = 'carried';
      patient.damage = patient.maxHp;
    }
    result[helper]!.rescued.push(pad);
  }
  return result;
}
