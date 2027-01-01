import { type Starfarer } from '../../../shared/crew/starfarer.ts';
import { experience, injuries, training, conditionSummary, plainText, type Readings } from './starfarerService.ts';
export { plainText, type Readings } from './starfarerService.ts';
import { crest } from './menuText.ts';
import { factionGlyph } from './starfarerArt.ts';

function meter(name: string, value: number, max = 100, low = false) {
  const amount = Math.max(0, Math.min(max, Math.ceil(value)));
  return `<div class="pMeter${low ? ' low' : ''}" role="meter" aria-label="${name}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${amount}" title="${name} ${amount} / ${max}">${name === 'Health' ? '<i class="sfCross"></i>' : '<i class="pBolt"></i>'}<i class="pTrack"><b style="width:${(100 * amount) / max}%"></b></i><strong>${amount}</strong></div>`;
}
export const idIcon =
  '<svg class="sfIdIcon" viewBox="0 0 24 18" aria-hidden="true"><path d="M1 1h22v16H1zM14 6h6m-6 4h5" fill="none" stroke="currentColor" stroke-width="2"/><path fill="currentColor" d="M6 4h4v5H6zM4 10h8v4H4z"/></svg>';

export const closeCaption = 'Close <i aria-hidden="true"></i>';

export function inspectionTitle(
  prefix: 'chat' | 'cg' | 'sf' | 'sfItem' | 'sfGun' | 'cc' | 'ccLog' | 'fund' | 'ev' | 'ti' | 'so' | 'fo',
  label: string,
  icon: string,
) {
  return `<div class="sfTop"><h2 id="${prefix}Title">${icon} ${label}</h2>
 <div class="sfWing" aria-hidden="true">${crest}</div>
 <button id="${prefix}Close" type="button" ${prefix === 'fo' ? 'data-fo="close"' : 'autofocus'} aria-label="Close ${label}">${closeCaption}</button></div>`;
}

/** Only the opening's search has a team to name: on a mission, as aboard, a soldier stands under their faction. */
const teamOf = (run?: Readings) => (run?.place ? undefined : run?.fieldTeam);

export function starfarerPanel(person: Starfarer | null, run: Readings, footer = '') {
  const meters = `<div class="pVitals">${meter('Health', run.hp, run.maxHp, run.hp <= (run.maxHp ?? 100) * 0.25)}${meter('Stamina', run.stamina, run.maxStamina, run.tired)}</div>`;
  if (!person)
    return `<article class="pPane pCard sfAbsent"><div class="pHead"><div><h4>Starfarer</h4><h2>Unassigned</h2></div>${meters}</div><div class="pDock"></div>${footer}</article>`;
  const { call, rank, birthplace } = person;
  const body = run.fieldTeam ? 'data-field-actor' : 'data-star="body"';
  return `<article class="pPane pCard sfProfile">
 <div class="sfHero"><div class="pHead"><span class="sfMini"><canvas data-star="portrait" aria-hidden="true"></canvas></span>
 <div><h4>${rank}</h4><h2 title="${plainText(call)}">${plainText(call)}</h2></div>${meters}</div>${experience(person)}</div>
 <div class="pDock"><span class="sfPennant" aria-hidden="true">${teamOf(run) ? crest : factionGlyph(person.faction)}</span><canvas class="sfBody" ${body} aria-label="${plainText(person.name)}"></canvas></div>
 <div class="sfInspect"><div class="sfOrigin"><div><small>Birthplace</small><b>${plainText(birthplace)}</b></div>
 <button id="sfOpen" type="button" aria-haspopup="dialog" aria-controls="sfCard" aria-label="View Starfarer ID and traits">${idIcon} View ID</button></div>${conditionSummary(person, run)}</div>
 ${footer}</article>`;
}

const kinds: Record<string, readonly [string, string]> = {
  H: ['Handling', 'M3 10h4m10 0h4M12 2v5m0 6v6M5 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M11 10h2'],
  F: ['Field skill', 'M3 7h18v12H3zM8 7V4h8v3M9 13h6m-3-3v6'],
  T: ['Habit', 'M2 11h5l3-7 4 14 3-7h5'],
  C: ['Conditioning', 'M13 2 5 13h6l-1 7 9-12h-6z'],
};
/** A trait's kind and its badge, by its id: a Starfarer may lack any kind, so its place in the list does not tell. */
export const traitKind = (id: string) => kinds[id[0] ?? ''] ?? ['', ''];
export function identityCard(person: Starfarer, run?: Readings, equipment = ''): string {
  const assignment = teamOf(run);
  const { call, rank, name, id, birthplace, job, faction, personality, missions, kills, rescues } = person;
  const emblem = assignment ? crest : factionGlyph(faction);
  const traits = person.traits
    .map((trait) => {
      const [kind, badge] = traitKind(trait.id);
      return `<li><i><svg viewBox="0 0 24 22" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="${badge}"/></svg></i>
 <div><div class="sfTrait"><b>${plainText(trait.name)}</b><small>${kind}</small></div>
 <p>${plainText(trait.text)}</p></div></li>`;
    })
    .join('');
  const field = (title: string, value: string) => `<div><small>${title}</small><b>${plainText(value)}</b></div>`;
  return `<dialog id="sfCard" aria-labelledby="sfTitle">
 ${inspectionTitle('sf', 'Starfarer ID', idIcon)}
 <div class="sfSpread">
 <section class="sfPaper" aria-label="Service record">
 <div class="sfSeal">${emblem}<div><small>${assignment ? 'Assignment' : 'Faction'}</small><strong>${plainText(assignment ?? faction)}</strong></div><span class="sfSerial">${plainText(id)}</span></div>
 <div class="sfIdentity"><span class="sfWatermark" aria-hidden="true">${emblem}</span><div class="sfPhoto"><canvas data-star="portrait" aria-label="${plainText(name)}"></canvas></div>
 <div class="sfName"><small>${rank}</small><h2>${plainText(call)}</h2><b>${plainText(name)}</b></div></div>
 ${experience(person)}
 <div class="sfInfo">${field('Birthplace', birthplace)}${field('Former trade', job)}${field('Personality', personality)}</div>
 <div class="sfStats">${field('Missions', String(missions))}${field('Kills', String(kills))}${field('Rescues', String(rescues))}</div>
 ${injuries(person, run)}</section>
 <section class="sfTraits"><h3>Traits</h3><ul>${traits}</ul>${training(person, run)}${equipment}</section></div></dialog>`;
}
