import { memberDisplay, showcase } from './inspectionView.ts';
import { pilotWords } from '../platform/pilotGlyph.ts';
import { gearLabel } from './unionMarket.ts';
import type { Person, Sigil, Union } from '../../../shared/union/types.ts';
import {
  accents,
  bases,
  capacity,
  charterCost,
  enamels,
  frames,
  marks,
  metals,
  patterns,
  tasks,
} from '../../../shared/union/catalog.ts';
import { chartLabel } from '../platform/skyCatalog.ts';
import { readSigil, sigilKey, sigilColors } from '../platform/unionSigil.ts';
import { art, badge } from './unionArt.ts';
import { marketMark } from './marketArt.ts';
import { type Desk, text, metric, reading, heading, info, progress, placeName } from './unionDesk.ts';
import { plural } from './quantity.ts';

const layers = ['Device', 'Field', 'Trim', 'Designs'];
const designs = [
  ['Kestrel', '6M2-D134'],
  ['Warden', '1W1-E212'],
  ['Cinder', '2S7-J531'],
  ['Lancer', '8N6-C153'],
  ['Harbor', '4J8-M144'],
  ['Eclipse', '3K5-G465'],
  ['Beacon', '7L4-F324'],
  ['Garrison', '5X3-L516'],
] as const;
function layerChoices(desk: Desk) {
  const { sigil } = desk;
  function choices(key: keyof Sigil, title: string, items: string[]) {
    const selected = sigil[key] ?? 0;
    const color = key === 'accent' ? 6 : key === 'tint' ? 2 : 0;
    const inactive = key === 'accent' && !sigil.pattern && sigil.frame !== 5;
    return `<fieldset class="${color ? 'uhDyes' : ''}"><legend>${title} <em>${items[selected]}</em>${inactive ? ' · Select a pattern to show inlay' : ''}</legend><div class="uhChoices" style="--across:${items.length % 8 === 0 ? 8 : 6}">${items
      .map((item, index) => {
        const next = { ...sigil, [key]: index };
        const label = color ? title + ' ' + item : item;
        const preview = color
          ? `<i style="background:${sigilColors(next)[color]}"></i>`
          : badge(next, key === 'base' || key === 'pattern' || key === 'frame');
        return desk.button(preview, () => desk.revise(next), { label, hint: label, selected: index === selected });
      })
      .join('')}</div></fieldset>`;
  }
  if (desk.layer === 0) return choices('base', 'Shape', bases) + choices('mark', 'Device', marks);
  if (desk.layer === 1)
    return (
      choices('pattern', 'Pattern', patterns) + choices('tint', 'Enamel', enamels) + choices('accent', 'Inlay', accents)
    );
  if (desk.layer === 2) return choices('frame', 'Edge', frames) + choices('metal', 'Metal', metals);
  const loaded = readSigil(desk.code);
  return `<fieldset><legend>Starting designs</legend><div class="uhChoices uhDesigns">${designs.map(([name, code]) => desk.button(badge(readSigil(code)!) + name, () => desk.revise(readSigil(code)), { selected: sigilKey(sigil) === code })).join('')}</div></fieldset>
  <p>Keep the code below your sigil to use this design again. Paste any design code to preview it.</p>
  <div class="uhActions"><input aria-label="Design code" autocomplete="off" spellcheck="false" data-model="code" value="${text(desk.code)}" placeholder="6M2-D134" maxlength="12">${desk.button(
    'Load design',
    () => {
      if (loaded) desk.revise(loaded);
    },
    { disabled: !loaded },
  )}</div>
  ${desk.code && !loaded ? '<p class="uhAlert">Check the design code.</p>' : ''}`;
}
function editor(desk: Desk) {
  const { union, me } = desk.view;
  const { sigil } = desk;
  const name = desk.name.trim().replace(/ +/g, ' ');
  const tag = desk.tag.toUpperCase();
  const publish = union
    ? desk.action(
        'Raise new sigil',
        { type: 'sigil', sigil: { ...sigil } },
        'Change the sigil for every member?',
        !desk.modified,
        'uhPrimary',
      )
    : desk.action(
        'Reserve & found',
        { type: 'found', name, tag, sigil: { ...sigil } },
        'Found ' + name + ' [' + tag + ']?',
        !/^[A-Za-z][A-Za-z0-9 '-]{1,26}[A-Za-z0-9]$/.test(name) || !/^[A-Z]{4}$/.test(tag),
        'uhPrimary',
      );
  return `<div class="uhEditor">
  <section class="uhField">
  <div class="uhFlag">${badge(sigil)}</div>
  <h2 data-preview="name">${text(union?.name || name || 'Union charter')}</h2>
  <small data-preview="tag">[${text(union?.tag || tag || '‒‒‒‒')}] · ${union?.foundry ?? me.foundry}</small>
  <div class="uhSamples">${union ? `<div>${badge(union.sigil)}<small>Current</small></div>` : ''}<div>${art('banner', sigil)}<small>Banner</small></div><div>${badge(sigil)}<small>Insignia</small></div><div>${badge(sigil)}<small>Patch</small></div></div>
  <small>Design code <em class="uhNumber">${sigilKey(sigil)}</em></small>
  </section>
  <section class="uhAssembly" aria-label="Sigil editor"${desk.busy ? ' inert' : ''}>
  <div class="uhModes">${layers.map((title, index) => desk.button(title, () => (desk.layer = index), { selected: desk.layer === index })).join('')}</div>
  <div data-scroll="layer${desk.layer}" class="uhLayers">
  ${union ? '' : `<div class="uhNames"><label>Union name<input data-model="name" aria-label="Union name" value="${text(desk.name)}" maxlength="28" autocomplete="off" placeholder="3–28 characters"></label><label>Tag<input data-model="tag" value="${text(tag)}" maxlength="4" aria-label="Tag" autocapitalize="characters" placeholder="ABCD"></label></div>`}
  ${layerChoices(desk)}
  </div>
  <div class="uhEdits">${desk.button('Undo', () => desk.undo(), { disabled: !desk.past.length })}${desk.button('Redo', () => desk.undo(true), { disabled: !desk.future.length })}${desk.button('Reset', () => desk.revise(), { disabled: !desk.modified })}${publish}</div>
  </section></div>`;
}
export function charter(desk: Desk) {
  const { me, union } = desk.view;
  const sigil = desk.sigil;
  const locked = !desk.counter && !union;
  const approved = me.approved || !!union;
  const preview = `<div class="uhField"><div class="uhFlag">${badge(sigil)}</div><h2 data-preview="name">${text(union?.name || desk.name || 'Union charter')}</h2><small data-preview="tag">[${text(union?.tag || desk.tag.toUpperCase() || '‒‒‒‒')}] · ${union?.foundry ?? me.foundry}</small></div>`;
  if (!locked && approved) return editor(desk);
  const price = `${charterCost} Credits`;
  const controls = locked
    ? '<p>Follow the path from Sol Court to the city district. Speak to the Unionmaster inside the registry to start your charter.</p>'
    : `<p>The charter fee is charged once, upon approval. Then reserve your Union name and four-letter tag together.</p>
 <p>Your Union will commission a ${me.foundry} frigate. Invite other commanders to help fund it.</p>
 ${desk.action('Apply · ' + reading(price), { type: 'apply' }, 'Pay ' + price + ' for a Union charter?', me.credits < charterCost, 'uhPrimary')}${me.credits < charterCost ? `<p>Earn ${plural(charterCost - me.credits, 'more Credit')} to apply.</p>` : ''}`;
  return `<div class="uhPair">${preview}<section>${heading('Found a Union', reading(price))}${controls}</section></div>`;
}

export function orders(desk: Desk) {
  const { me, union } = desk.view;
  const own = union!;
  const next = 180 * own.level ** 2;
  return `<div class="uhPair"><section class="uhField"><div class="uhFlag">${badge(own.sigil)}</div>
 <h2>${text(own.name)}</h2><small>${own.culture} · ${reading(own.size + ' / ' + capacity)} members</small>
 <div class="uhStats">${info('Union level', String(own.level))}${info('Shared XP', metric(own.xp))}${own.level < 50 ? info('Next level', metric(next) + ' XP') : info('Status', 'Max level', false)}</div>
 ${own.level < 50 ? progress(own.xp, next, 'Shared XP') : ''}
 <div class="uhActions">${desk.link('Frigate', own.ship ? 'View frigate' : 'Fund a frigate')}${desk.link('Members', 'Crew roster')}</div></section>
 <section>${heading('Daily tasks', 'Reset ' + reading('00:00 UTC'))}
 <p>Fly with another member to earn shared XP. Task rewards go directly to your own Writ balance.</p>
 ${tasks
   .map(({ name, need, writs, xp }, i) => {
     const n = me.tasks[i] ?? 0;
     return `<div class="uhTask"><b>${name}</b><em>${n >= need ? 'Complete' : reading(n + ' / ' + need)}</em>${progress(n, need, name)}<small class="uhNumber">+${writs} Writs · +${xp} XP</small></div>`;
   })
   .join('')}
 ${heading('Orders', desk.view.me.rank)}
 <div class="uhStats">${info('Home', placeName(own.home), false)}${info('Rally', placeName(own.goal), false)}${info('Victories', metric(own.victories))}${info('Rescues', metric(own.rescues))}</div>
 ${own.log[0] ? `<p>${text(own.log[0].text)}</p>` : ''}</section></div>`;
}

export function archive(desk: Desk) {
  const own = desk.view.union!;
  return `${heading('Union archive', text(own.tag))}<div class="uhStats">${info('Founder', desk.who(own.founder), false)}${info('Age', plural(1 + desk.view.day - own.born, 'day'))}${info('Sorties', metric(own.missions))}${info('Defeats', metric(own.defeats))}${info('Rescues', metric(own.rescues))}</div>
 <p>Line of command · ${own.commanders.map((id) => desk.who(id)).join(' → ')}</p>
 <div class="uhActions">${['Recent activity', 'Milestones']
   .map((name, i) =>
     desk.button(
       name,
       () => {
         desk.log = !!i;
         desk.page = 0;
       },
       { selected: desk.log === !!i },
     ),
   )
   .join('')}</div>
 ${desk.list(desk.log ? own.annals : own.log, (event) => `<div class="uhRecord"><small>${event.day === desk.view.day ? 'Today' : reading(desk.view.day - event.day + 'd') + ' ago'}</small><span>${text(event.text)}</span></div>`, 'The log is empty.')}`;
}

export function invitations(desk: Desk) {
  const { me, directory } = desk.view;
  const invited = me.invites[0];
  const first = directory.find((row) => row.tag === invited?.tag);
  return `<div class="uhPair"><div class="uhField"><div class="uhFlag">${first ? badge(first.sigil) : marketMark(me.foundry)}</div>
 <h2>${desk.counter ? 'Unionmaster' : 'Union hall'}</h2><small>${reading(plural(directory.length, 'Union'))} · ${text(me.foundry)} commander</small>
 <p>${me.tag ? 'Accepting an invitation transfers you to that Union. Shared fittings and funds stay behind.' : 'Join a crew or start your own. Earn personal Writs together and build a home in orbit.'}</p>
 <div class="uhActions">${desk.link('Directory', 'Browse Unions')}${me.tag ? desk.link('Members', 'Roster') : desk.link('Charter', me.approved ? 'Finish charter' : 'Found a Union')}</div></div>
 <section>${heading('Invitations', reading(me.invites.length + ' / 4'))}
 ${
   me.invites
     .map(({ tag, day, reason, from }) => {
       const house = directory.find((row) => row.tag === tag);
       return `<article data-scope="invitation-${text(tag)}"><h3>${text(house?.name ?? tag)}</h3><small>From ${desk.who(from)} · ${reading(7 + day - desk.view.day + 'd')} left</small><p>${text(reason)}</p>
 <div class="uhActions">${desk.action('Join ' + text(tag), { type: 'accept', tag }, (me.tag ? 'Leave ' + me.tag + ' and join ' : 'Join ') + tag + '? All other invitations will be cleared.', false, 'uhPrimary')}${desk.action('Decline', { type: 'decline', tag }, 'Decline and block future invitations from ' + tag + '?')}</div></article>`;
     })
     .join('') || '<p>No invitations waiting.</p>'
 }
 ${heading('Recruitment', me.open ? 'Open' : 'Closed')}<p>Union leaders and officers can invite you directly.</p>
 ${desk.action(me.open ? 'Stop invitations' : 'Allow invitations', { type: 'recruitment', open: !me.open }, me.open ? 'Stop recruitment and clear all current invitations?' : undefined)}</section></div>`;
}

export function directory(desk: Desk) {
  const { directory, union, me } = desk.view;
  const choices = directory
    .filter(
      (row) =>
        row.tag !== me.tag &&
        [row.name, row.culture, row.tag, row.foundry, row.planet]
          .join(' ')
          .toLowerCase()
          .includes(desk.query.toLowerCase()),
    )
    .sort(
      (a, b) => Number(union?.requests.includes(b.tag) ?? false) - Number(union?.requests.includes(a.tag) ?? false),
    );
  return `${heading('Union directory', reading(plural(choices.length, 'Union')))}<div class="uhActions">${desk.search('a Union, culture or planet')}${union ? info('Allies', union.allies.length + '') + info('Rivals', union.rivals.length + '') : ''}</div>
 ${desk.list(
   choices,
   (row) => {
     const { tag } = row;
     const allies = union?.allies.includes(tag);
     const rivals = union?.rivals.includes(tag);
     const proposed = union?.requests.includes(tag);
     const label = allies ? 'Ally' : rivals ? 'Rival' : proposed ? 'Alliance proposed' : row.culture;
     const ally = desk.action(
       proposed ? 'Accept alliance' : 'Propose alliance',
       { type: 'ally', tag },
       proposed ? 'Allow mutual visits with ' + tag + '?' : undefined,
     );
     const rival = desk.action(
       'Declare rivalry',
       { type: 'rival', tag },
       'Declare ' + tag + ' a rival and end any existing alliance?',
     );
     const truce = desk.action('Neutral terms', { type: 'truce', tag }, 'Return to neutral terms with ' + tag + '?');
     return `<div class="uhRow" data-scope="directory-${text(tag)}">${badge(row.sigil)}<div><b>${text(row.name)} <em>[${text(tag)}]</em></b>
 <small>${label} · Lv ${reading(row.level)} · ${reading(row.size + '/' + capacity)} · ${text(row.foundry)}${row.planet ? ' · ' + text(chartLabel(row.planet)) : ''}</small>
 <small>Led by ${desk.who(row.leader)}</small></div><div class="uhActions">
 ${
   !union
     ? desk.action(
         row.size >= capacity ? 'Full' : 'Request to join',
         { type: 'request', tag },
         'Apply to join ' + tag + '?',
         row.size >= capacity,
       )
     : (allies && row.planet && desk.passage && tag !== me.aboard ? desk.action('Visit', { type: 'visit', tag }) : '') +
       (desk.foreman
         ? (!allies && !rivals ? ally : '') + (!rivals ? rival : '') + (rivals || allies || proposed ? truce : '')
         : '')
 }</div></div>`;
   },
   'No matching Unions.',
 )}`;
}

function memberDetails(person: Person, union: Union) {
  const gear = person.equipped?.map(gearLabel);
  const equipment = gear ? gear.join(' · ') || 'None' : 'Unavailable';
  return `<div class="uhStats uhMember" role="region" aria-label="${text(person.name)}">
  ${person.level === undefined ? '' : info('Level', metric(person.level))}
  ${showcase(memberDisplay(person, union), '', person.ai)}
  ${info('Union equipment', text(equipment), false)}</div>`;
}

export function members(desk: Desk) {
  const { me, union } = desk.view;
  const own = union!;
  if (!own.roster.some((person) => person.id === desk.inspectedMember)) desk.inspectedMember = '';
  return `${heading('Members', reading(own.size + ' / ' + capacity))}<div class="uhActions">${desk.search('a member')}${desk.foreman ? desk.link('Recruit', 'Recruit · ' + reading(plural(own.applications.length, 'application'))) : ''}
 ${desk.action('Leave Union', { type: 'leave' }, own.size === 1 ? 'Dissolve this Union and permanently lose all shared funds, fittings and the frigate?' : 'Leave the Union? Gifts stay aboard. If you lead, command will pass to a successor.', false, 'danger')}</div>
 ${desk.list(
   own.roster.filter((person) => person.name.toLowerCase().includes(desk.query.toLowerCase())),
   (person) => {
     const { id, rank, name, aboard } = person;
     const expanded = desk.inspectedMember === id;
     const identity = `${marketMark(person.foundry)}<span><b>${desk.who(id)}${id === me.id ? ' · You' : ''}</b>
 <small>${rank} · ${person.foundry}${aboard ? ' · Aboard ' + text(aboard) : ''}</small></span>`;
     const inspect = desk.button(
       identity + '<em>' + (expanded ? 'Close' : 'Inspect') + '</em>',
       () => {
         desk.inspectedMember = expanded ? '' : id;
       },
       {
         css: 'uhInspect',
         more: 'aria-expanded="' + expanded + '"',
         label: 'Inspect ' + name + (person.ai ? ' · ' + pilotWords : ''),
       },
     );
     return `<div class="uhRow uhPerson" data-scope="member-${text(id)}">${inspect}
 ${expanded ? memberDetails(person, own) : ''}
 ${
   expanded && me.rank === 'Leader' && id !== me.id
     ? `<div class="uhActions">${rank === 'Member' ? desk.action('Promote', { type: 'promote', id }, ['Make ', id, ' an officer?']) : desk.action('Demote', { type: 'demote', id }, ['Return ', id, ' to member rank?'])}
 ${desk.action('Transfer command', { type: 'transfer', id }, ['Make ', id, ' the new leader? You become an officer.'])}
 ${desk.action('Remove', { type: 'remove', id }, ['Remove ', id, ' from the Union?'], false, 'danger')}</div>`
     : ''
 }</div>`;
   },
   'No matching members.',
 )}`;
}

export function recruit(desk: Desk) {
  const { union, people } = desk.view;
  const own = union!;
  const targets = people.filter(
    (person) =>
      (!person.tag || (person.rank === 'Member' && person.tag !== own.tag)) &&
      !own.applications.includes(person.id) &&
      (desk.filter === 'All' || !!person.tag === (desk.filter === 'In a Union')) &&
      [person.name, person.foundry, person.tag, person.vessel]
        .join(' ')
        .toLowerCase()
        .includes(desk.query.trim().toLowerCase()),
  );
  return `${heading('Applications', reading(own.applications.length) + ' waiting')}
 ${own.applications.map((id) => `<div class="uhRow" data-scope="applicant-${text(id)}"><div>${desk.who(id)}</div>${desk.action('Admit', { type: 'admit', id }, undefined, own.size >= capacity, 'uhPrimary')}${desk.action('Reject', { type: 'reject', id })}</div>`).join('')}
 ${heading('Recruit commanders', reading(own.size + ' / ' + capacity))}
 <div class="uhActions">${desk.search('a commander or Union tag')}${['All', 'Independent', 'In a Union']
   .map((filter) =>
     desk.button(
       filter,
       () => {
         desk.filter = filter;
         desk.page = 0;
       },
       { selected: desk.filter === filter },
     ),
   )
   .join('')}</div>
 ${desk.list(targets, (person) => `<div class="uhRow" data-scope="recruit-${text(person.id)}">${marketMark(person.foundry)}<div><b>${desk.who(person.id)}</b><small>${person.foundry}${person.vessel ? ' · ' + text(person.vessel) : ''}</small></div>${desk.action('Invite', { type: 'invite', id: person.id }, undefined, own.size >= capacity, 'uhPrimary')}</div>`, 'No available commanders.')}`;
}
