// The record in the pause panel and the expanded ID share the same evidence.
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { serviceProgress, trainingSlots } from '../../../shared/crew/serviceRank.ts';
import type { ServiceReadings } from '../platform/fieldSoldier.ts';
import type { PortraitCondition } from './starfarerArt.ts';

export const plainText = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export interface Readings extends PortraitCondition, Partial<ServiceReadings> {
  /** The opening's search team, for a soldier in the field. */
  readonly fieldTeam?: string;
  /** Where a mission other than the intro is. */
  readonly place?: string;
  readonly stamina: number;
}

/** Each segment is a tenth of the current grade. Promotions settle at debrief. */
export function experience(person: Starfarer) {
  if (person.loan) return '<div class="sfXP sfLoan"><small>Faction loan</small><b>Ineligible for promotion</b></div>';
  const { next, span, earned, remaining } = serviceProgress(person.points);
  const progress = next ? `${remaining} SP to ${next}` : 'Highest rank';
  const label = `${person.points} service points. ${progress}.`,
    parts = Math.min(span, 10);
  return `<div class="sfXP" title="Service points are awarded at debrief.">
 <div><small>Experience</small><b>${person.points} SP</b><span>${progress}</span></div>
 <div class="sfProgress" role="progressbar" aria-label="Rank experience" aria-valuemin="0" aria-valuemax="${span}" aria-valuenow="${earned}" aria-valuetext="${label}">${Array.from({ length: parts }, (_slot, index) => (index < Math.floor((earned / span) * parts) ? '<i class="filled"></i>' : '<i></i>')).join('')}</div></div>`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
function health(run: Readings) {
  const max = run.maxHp ?? 100;
  const current = Math.max(0, Math.min(max, Math.ceil(run.hp)));
  return {
    current,
    max,
    condition: current <= 0 ? 'Down' : run.lowHp ? 'Low HP' : current < max ? 'Wounded' : 'Full health',
  };
}
export function conditionSummary(person: Starfarer, run: Readings) {
  const { condition, current, max } = health(run);
  const active = person.effects.length;
  return `<div class="sfCondition${current < max ? ' damaged' : ''}"><span><i class="sfCross"></i>${condition}</span>
 <span>${active ? plainText(person.effects[0]!.name) + (active > 1 ? ` +${active - 1}` : '') : 'No active effects'}</span></div>`;
}

export function injuries(person: Starfarer, run?: Readings) {
  const state = run && health(run);
  const entries = person.injuries.filter(
    (entry) => !person.bionics.some((limb) => entry.name === 'Bionic fitting, ' + limb),
  );
  const history = entries
    .map((entry) => plainText(entry.name) + (entry.count > 1 ? ` ×${entry.count}` : ''))
    .join(' · ');
  const fitted = person.bionics.map((limb) => plainText(capital(limb))).join(' · ');
  const showDamage = run && (run.damage || run.healed || run.downs);
  return `<section class="sfMedical" aria-label="Injuries">
 <div class="sfMedHead"><h3><i class="sfCross"></i> Injuries</h3>${state ? `<b class="${state.current < state.max ? 'damaged' : ''}" title="${state.condition}">${state.current} / ${state.max} HP</b>` : ''}</div>
 ${showDamage ? `<div class="sfTreatment"><span>${Math.ceil(run.damage ?? 0)} damage</span><span>${Math.floor(run.healed ?? 0)} healed</span><span>${run.downs ?? 0} downs</span></div>` : ''}
 <div class="sfLine"><small>History</small><b>${history || 'No injuries recorded'}</b></div>
 <div class="sfLine"><small>Bionics</small><b>${fitted || 'None fitted'}</b></div>
 </section>`;
}

export function training(person: Starfarer, run?: Readings) {
  const slots = trainingSlots(person.points);
  const drills = person.drills
    .map((entry) => `<div class="sfExtra"><b>${plainText(entry.name)}</b><p>${plainText(entry.text)}</p></div>`)
    .join('');
  const effects = person.effects
    .map(
      (
        effect,
      ) => `<div class="sfExtra"><b>${plainText(effect.name)}</b><small>${effect.remaining} ${effect.remaining === 1 ? 'deployment' : 'deployments'} left</small>
 <p>${plainText(effect.text)}</p></div>`,
    )
    .join('');
  return `<section class="sfAdditional">
 <section><h3>Training${slots ? ` <small>${person.drills.length}/${slots}</small>` : ''}</h3>
 ${drills || '<p>No drills learned</p>'}</section>
 <section><h3>Active effects</h3>${effects || '<p>None active</p>'}</section>
 ${run?.wind ? `<p class="sfWind">${plainText(run.wind)}</p>` : ''}
 </section>`;
}
