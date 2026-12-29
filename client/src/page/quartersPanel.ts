// The crew's quarters on the console (`consolePanel.ts`): the time until a hurt Starfarer is back on duty, what they
// say, their training, how the last mission left everyone, and the memorial.
import { fieldSources } from '../../../shared/crew/fieldSources.ts';
import { HEALS, risks, SOONER } from '../../../shared/crew/medical.ts';
import type { Bunk, Quarters } from '../../../shared/crew/quarters.ts';
import { rankNames, serviceThresholds } from '../../../shared/crew/serviceRank.ts';
import type { Starfarer } from '../../../shared/crew/starfarer.ts';
import { CARE, drills } from '../../../shared/crew/training.ts';
import { homecomings } from '../platform/outcome.ts';
import { missionResultStyle } from './commanderLook.ts';
import { deskTime, rail, tick } from './envoyPanel.ts';
import { plainText as text } from './starfarerService.ts';

type Report = NonNullable<Quarters['report']>;
type Settled = Report['results'][number];

const cross = '<i class="sfCross" aria-hidden="true"></i>';
const minutes = (span: number) => Math.round(span / 60_000);
const plural = (count: number, thing: string) => `${count} ${thing}${count === 1 ? '' : 's'}`;
/** What a drill or an effect does, as the ID card says it: of the limb it came with. */
const source = (id: string, limb?: string) => {
  const drill = drills.find((name) => name === id);
  return fieldSources({
    ...{ handling: '', skill: '', habit: '', conditioning: '' },
    drills: drill ? [drill] : [],
    effects: drill ? [] : [{ id, remaining: 1 }],
    bionics: limb ? [limb] : [],
  })[0];
};

export const resting = ({ recoveryUntil }: Bunk, now: number): boolean => recoveryUntil > now;
/** The mark over the portrait of someone off duty. */
export const hurtMark = `<span class="evPinMark cnHurt">${cross}</span>`;

/** How long until they are back, and what they say aboard. */
export function condition(bunk: Bunk, now: number): string {
  const { injury, recoveryUntil, says } = bunk;
  const care = resting(bunk, now)
    ? `<section class="cnCare" aria-label="Recovery"><div>${cross}<div><small>Recovering</small><b>${text(injury || 'Off duty')}</b></div>
 <strong role="timer" data-until="${recoveryUntil}">${deskTime(recoveryUntil, now)}</strong></div>
 <p>Each mission another Starfarer flies takes up to ${minutes(SOONER)} minutes off.</p></section>`
    : '';
  return care + says.map((line) => `<p class="evQuote cnSays">“${text(line)}”</p>`).join('');
}

/** The drills `drill` leaves `bunk` with when it is pressed: gone where it was held, and in the place of the one held
 *  where there is a single slot. */
export const pressed = ({ slots, drills: held }: Bunk, drill: Bunk['drills'][number]) =>
  held.includes(drill) ? held.filter((each) => each !== drill) : [...held, drill].slice(-slots);

/** Their drills, and the Veteran who looks after them, to choose from. */
export function schooling(person: Starfarer, { slots, drills: held, mentor, mentors }: Bunk): string {
  if (person.loan) return '';
  const [, , corporal, , veteran] = rankNames;
  const [, , first, , second] = serviceThresholds;
  const next = [`${corporal} opens the first drill, at ${first} SP.`, `${veteran} opens the second, at ${second} SP.`];
  const full = slots > 1 && held.length === slots;
  const buttons = drills
    .map((drill) => {
      const has = held.includes(drill);
      return `<button type="button" data-drill="${drill}" aria-pressed="${has}"${!slots || (full && !has) ? ' disabled' : ''}><b>${has ? tick : ''}${drill}</b><small>${text(source(drill)!.text)}</small></button>`;
    })
    .join('');
  const choice = (id: string, name: string) =>
    `<button type="button" data-mentor="${id}" aria-pressed="${id === mentor}">${text(name)}</button>`;
  const pairing = !mentors
    ? ''
    : `<div class="cnMentor"><small>Mentor</small>${
        mentors.length
          ? `<div role="group" aria-label="Mentor">${choice('', 'None')}${mentors.map(({ id, call }) => choice(id, call)).join('')}</div>
 <p>Complete an objective and get out with them for ${CARE} extra SP, once.</p>`
          : `<p>A ${veteran} aboard with no one to train can be their mentor.</p>`
      }</div>`;
  return `${rail('Training', `Drills <b>${held.length} / ${slots}</b>`)}
 <div class="cnDrills" role="group" aria-label="Drills">${buttons}</div>
 ${slots < next.length ? `<p class="cnNote">${next[slots]}</p>` : ''}${pairing}`;
}

function fate(one: Settled): string {
  const risk = risks(one);
  const effect = one.effect && source(one.effect.id, one.effect.limb);
  const odds = [
    ['death', risk.death],
    ['a lost limb', risk.limb],
    ['injury', Math.round(risk.injury)],
  ].flatMap(([what, chance]) => (chance ? [`${what} ${chance}%`] : []));
  const state = one.outcome === 'dead' ? 'Fallen' : one.injury || 'Fit for duty';
  return `<article class="cnFate"><div><b>${text(one.call)}</b><small>${homecomings[one.status]}</small>
 <strong class="${one.outcome === 'fit' ? '' : 'hurt'}">${text(state)}</strong><span>+${one.points} SP</span></div>
 <p>${plural(one.kills, 'kill')} · ${plural(one.rescued.length, 'rescue')} · Down ${one.downs}× · ${Math.round(one.damage)} HP lost</p>
 ${odds.length ? `<p>Risk of ${odds.join(', of ')}${one.injury ? `. ${minutes(HEALS)} minutes to recover.` : ''}</p>` : ''}
 ${effect && one.outcome !== 'dead' ? `<p><b>${text(effect.name)}</b> ${text(effect.text)} ${plural(one.effect.duration ?? 1, 'mission')}.</p>` : ''}</article>`;
}

/** How the last mission left everyone who flew it. */
export function lastMission({ report }: Quarters): string {
  if (!report) return '';
  const { place, objective, success, primary, results, saved } = report;
  const state = success ? 'Success' : primary ? 'Partial' : 'Failed';
  const sooner = saved
    .map((each) => `${text(each.call)} is back ${plural(Math.max(1, minutes(each.sooner)), 'minute')} sooner.`)
    .join(' ');
  return `${rail('Last mission', `<span class="ccResult ${state.toLowerCase()}">${state}</span>`)}
 <p class="cnNote"><b>${text(place)}</b> ${text(objective)}</p>
 ${results.map(fate).join('')}${sooner ? `<p class="cnNote">${sooner}</p>` : ''}`;
}

/** The fallen, what was left for them, and who can answer it. */
export function memorial({ memorial: names }: Quarters): string {
  if (!names.length) return '';
  const stones = names
    .map(
      ({ id, call, name, rank, place, cause, missions, kills, rescues, messages, answers }) =>
        `<article class="cnFate"><div><b>${text(call)}</b><small>${text(name)}</small><strong>${text(rank)}</strong></div>
 <p>${text(place)}${cause === 'Unknown' ? '' : ` · ${text(cause)}`}</p>
 <p>${plural(missions, 'mission')} · ${plural(kills, 'kill')} · ${plural(rescues, 'rescue')}</p>
 ${messages.map((line) => `<p class="cnSaid">${text(line)}</p>`).join('')}
 ${answers.map((one) => `<button type="button" data-fallen="${id}" data-author="${one.id}">Reply as ${text(one.call)}</button>`).join('')}</article>`,
    )
    .join('');
  return `${rail('Memorial', `<b>${names.length}</b>`)}${stones}`;
}

export const quartersStyle = `${missionResultStyle.replaceAll('#pause', '#envoy')}
#envoy .cnHurt{color:#ff9386}
#envoy .cnHurt .sfCross{width:.9em}
#envoy .cnCare{margin:.4em 0 .8em;padding:.7em 1em;background:linear-gradient(100deg,#4a2a2c8c,#1b2b3b75);border:1px solid #8a5a55;box-shadow:var(--raised)}
#envoy .cnCare>div{display:flex;align-items:center;gap:.9em}
#envoy .cnCare .sfCross{width:1.5em;flex:none;color:#ff9386}
#envoy :is(.cnCare,.cnMentor) small{font:.95em var(--small);letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
#envoy .cnCare b{display:block;font-size:1.2em}
#envoy .cnCare strong{margin-left:auto;font:1.5em DM,monospace;color:var(--gold)}
#envoy .cnCare p{margin-top:.5em;line-height:1.35;color:#d1dce3}
#envoy .cnSays{margin:.2em 0 .6em}
#envoy .cnDrills{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.6em;margin-bottom:.8em}
#envoy .cnDrills button{display:grid;grid-template-columns:minmax(0,1fr);align-content:start;justify-items:start;gap:.3em;padding:.7em .9em;text-align:left;background:var(--plate);border-color:#496078;box-shadow:var(--raised)}
#envoy .cnDrills b{display:flex;align-items:center;gap:.4em;font:1.35em/1.1 var(--title);letter-spacing:.04em;text-transform:uppercase}
#envoy .cnDrills small{font-size:.98em;line-height:1.3;color:#c8d5db}
#envoy :is(.cnDrills,.cnMentor) button[aria-pressed=true]{border-color:#62bdb1;background:linear-gradient(164deg,#215653,#143c3b)}
#envoy :is(.cnDrills,.cnMentor) button[aria-pressed=true]:is(button,button b){color:#a0f8e3}
#envoy .cnDrills button:disabled{opacity:.72}
#envoy .cnNote{margin:.6em 0;font-size:1.04em;line-height:1.35;color:#a8bdc9}
#envoy .cnNote b{color:var(--text)}
#envoy .cnMentor{display:flex;flex-wrap:wrap;align-items:center;gap:.5em 1em;margin:.6em 0 .8em}
#envoy .cnMentor>div{display:flex;flex-wrap:wrap;gap:.5em}
#envoy .cnMentor button,#envoy .cnFate button{min-height:2.7em;padding:0 1.1em;font:1.05em var(--small);letter-spacing:.04em}
#envoy .cnMentor p{flex:1 0 100%;line-height:1.35;color:#a8bdc9}
#envoy .cnStores+.evRail,#envoy .cnFate+.evRail{margin-top:.8em}
#envoy .cnFate{margin-bottom:.6em;padding:.7em 1em;background:var(--plate);border:1px solid #496078;box-shadow:var(--raised)}
#envoy .cnFate>div{display:flex;flex-wrap:wrap;align-items:baseline;gap:.2em .9em}
#envoy .cnFate>div b{font:1.5em/1.1 var(--title);letter-spacing:.03em;text-transform:uppercase;color:var(--gold)}
#envoy .cnFate>div small{font:.95em var(--small);letter-spacing:.05em;color:var(--muted)}
#envoy .cnFate>div strong{margin-left:auto;color:var(--ice)}
#envoy .cnFate>div strong.hurt{color:#ff958a}
#envoy .cnFate>div span{font:1em DM,monospace;color:var(--ice)}
#envoy .cnFate p{margin-top:.35em;line-height:1.35;color:#c8d5db}
#envoy .cnFate p b{color:var(--text)}
#envoy .cnFate .cnSaid{padding-left:.7em;border-left:2px solid #62bdb1}
#envoy .cnFate button{margin:.6em .5em 0 0}
@media (max-width:760px){#envoy .cnDrills{grid-template-columns:1fr}}
`;
