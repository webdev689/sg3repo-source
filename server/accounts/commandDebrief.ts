// A pilot has one crew and one deployment at a time. Admission and the durable receipt cursor belong
// to the population. The crew gets the same cumulative mission bank and settlement as a player.
import { applyMissions } from '../../shared/crew/commanderCrew.ts';
import type { PilotPayment } from '../../shared/crew/commandPayment.ts';
import { REPORTS_MOST } from '../../shared/crew/debrief.ts';
import { deployed, type Roster } from '../../shared/crew/recruitRoster.ts';
import { sortieOf } from '../../shared/crew/sortie.ts';
import { saveGrids, storageOf } from '../../shared/crew/storage.ts';
import { fieldValue } from '../../shared/fieldCargo.ts';
import { addCurrency } from '../../shared/loot.ts';
import { creditsFor, validMissionPay } from '../../shared/missionPay.ts';

/** Reports already roll over into the player's lifetime tally. Keep their owners, recent memorials
 * and each weapon's origin. Never discard a holding, a serial counter or a level to save space. */
function compact(crew: Roster) {
  if (crew.memorial.length > REPORTS_MOST) {
    const named = new Set(crew.reports.flatMap(({ results }) => results.map(({ id }) => id)));
    crew.memorial = crew.memorial.filter(({ id }, index) => index < REPORTS_MOST || named.has(id));
  }
  for (const { history } of crew.guns)
    if (history.length > REPORTS_MOST) history.splice(REPORTS_MOST - 1, history.length - REPORTS_MOST);
}

export function settlePilot(crew: Roster, payment: PilotPayment): boolean {
  const { faction } = crew;
  const { alloy, shards } = payment;
  const sortie = sortieOf(payment.sortie);
  if (!faction || !sortie || sortie.level === undefined || sortie.cargo?.length !== 1) return false;
  if (!validMissionPay('alloy', alloy) || !validMissionPay('shards', shards)) return false;
  const { id, team, at, primary, level, credits } = sortie;
  if (id === crew.settledFlight || crew.reports.some((report) => report.id === id)) return false;
  const pack = sortie.cargo[0]!;
  const member = deployed(crew).find((one) => one.id === pack.id);
  const sent = team.find((one) => one.id === pack.id);
  if (
    !member ||
    !sent ||
    sent.name !== member.name ||
    sent.call !== member.call ||
    !pack.down ||
    team.some((one, pad) => one.id !== pack.id && one.id !== 'other-' + pad)
  )
    return false;
  if (!member.loan && (member.weapon !== pack.equipped || member.secondary !== pack.secondary)) return false;
  const won = primary && team.some(({ status }) => status === 'standing');
  if (!won && (shards || alloy || pack.items.length)) return false;
  if (credits !== creditsFor(level, { primary, won }) + fieldValue(pack.items).credits) return false;
  const owner = {
    alias: crew.commander,
    faction,
    earned: addCurrency(crew.banked ?? 0, credits),
    shards: addCurrency(crew.found ?? 0, shards),
    sorties: [sortie],
  };
  if (!applyMissions(crew, owner, at)) return false;
  // Match the player save's final placement of a fallen soldier's or returned loan's belongings.
  if (!crew.soldiers.includes(member) || member.status === 'retired') saveGrids(crew, storageOf(crew));
  compact(crew);
  return true;
}
