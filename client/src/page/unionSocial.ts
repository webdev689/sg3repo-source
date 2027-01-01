import { bases, capacity, charterCost, marks, tasks } from '../../../shared/union/catalog.ts';
import { chartLabel } from '../platform/skyCatalog.ts';
import { badge } from './unionArt.ts';
import { marketMark } from './marketArt.ts';
import { plural } from './quantity.ts';
import { type Desk, text, metric, heading, info, progress, placeName } from './unionDesk.ts';

export function charter(desk: Desk) {
  const { me, union } = desk.view;
  const sigil = desk.sigil;
  const locked = !desk.counter && !union;
  const approved = me.approved || !!union;
  const preview = `<div class="uhField"><div class="uhFlag">${badge(sigil)}</div><h2 data-preview="name">${text(union?.name || desk.name || 'Union charter')}</h2><small data-preview="tag">[${text(union?.tag || desk.tag.toUpperCase() || '‒‒‒‒')}] · ${union?.foundry ?? me.foundry}</small></div>`;
  const price = `${charterCost} Credits`;
  const name = desk.name.trim().replace(/ +/g, ' ');
  const tag = desk.tag.toUpperCase();
  const controls = locked
    ? '<p>Follow the path from Sol Court to the city district. Speak to the Unionmaster inside the registry to start your charter.</p>'
    : !approved
      ? `<p>The charter fee is charged once, upon approval. Then reserve your Union name and four-letter tag together.</p>
 <p>Your Union will commission a ${me.foundry} frigate. Invite other commanders to help fund it.</p>
 ${desk.action('Apply · ' + price, { type: 'apply' }, 'Pay ' + price + ' for a Union charter?', me.credits < charterCost, 'primary')}${me.credits < charterCost ? `<p>Earn ${plural(charterCost - me.credits, 'more Credit')} to apply.</p>` : ''}`
      : `${union ? '' : `<div class="uhNames"><label>Union name<input data-model="name" aria-label="Union name" value="${text(desk.name)}" maxlength="28" autocomplete="off" placeholder="3–28 characters"></label><label>Tag<input data-model="tag" value="${text(tag)}" maxlength="4" aria-label="Tag" autocapitalize="characters" placeholder="ABCD"></label></div>`}
 <fieldset><legend>Ground · ${bases[sigil.base]}</legend><div class="uhSwatches">${bases.map((base, index) => desk.button(badge({ ...sigil, base: index }), () => (sigil.base = index), { label: base, selected: index === sigil.base })).join('')}</div></fieldset>
 <fieldset><legend>Device · ${marks[sigil.mark]}</legend><div class="uhSwatches">${marks.map((mark, index) => desk.button(badge({ ...sigil, mark: index }), () => (sigil.mark = index), { label: mark, selected: index === sigil.mark })).join('')}</div></fieldset>
 ${desk.colors('Enamel', sigil.tint, (n) => (sigil.tint = n))}
 ${
   union
     ? desk.action(
         'Raise new sigil',
         { type: 'sigil', sigil: { ...sigil } },
         'Change the sigil for every member?',
         false,
         'primary',
       )
     : desk.action(
         'Reserve & found',
         { type: 'found', name, tag, sigil: { ...sigil } },
         'Found ' + name + ' [' + tag + ']?',
         !/^[A-Za-z][A-Za-z0-9 '-]{1,26}[A-Za-z0-9]$/.test(name) || !/^[A-Z]{4}$/.test(tag),
         'primary',
       )
 }`;
  return `<div class="uhPair">${preview}<section>${heading(union ? 'Sigil editor' : approved ? 'Reserve your charter' : 'Found a Union', approved ? 'Approved' : price)}${controls}</section></div>`;
}

export function orders(desk: Desk) {
  const { me, union } = desk.view;
  const own = union!;
  const next = 180 * own.level ** 2;
  return `<div class="uhPair"><section class="uhField"><div class="uhFlag">${badge(own.sigil)}</div>
 <h2>${text(own.name)}</h2><small>${own.culture} · ${own.size} / ${capacity} members</small>
 <div class="uhStats">${info('Union level', String(own.level))}${info('Shared XP', metric(own.xp))}${own.level < 50 ? info('Next level', metric(next)) : ''}</div>
 ${own.level < 50 ? progress(own.xp, next) : ''}
 <div class="uhActions">${desk.link('Frigate', own.ship ? 'View frigate' : 'Fund a frigate')}${desk.link('Members', 'Crew roster')}</div></section>
 <section>${heading('Daily tasks', 'Reset 00:00 UTC')}
 <p>Fly with another member to earn shared XP. Task rewards go directly to your own Writ balance.</p>
 ${tasks
   .map(({ name, need, writs, xp }, i) => {
     const n = me.tasks[i] ?? 0;
     return `<div class="uhTask"><b>${name}</b><em>${n >= need ? 'Complete' : n + ' / ' + need}</em>${progress(n, need)}<small>+${writs} Writs · +${xp} XP</small></div>`;
   })
   .join('')}
 ${heading('Orders', desk.view.me.rank)}
 <div class="uhStats">${info('Home', placeName(own.home))}${info('Rally', placeName(own.goal))}${info('Victories', metric(own.victories))}${info('Rescues', metric(own.rescues))}</div>
 ${own.log[0] ? `<p>${text(own.log[0].text)}</p>` : ''}</section></div>`;
}

export function archive(desk: Desk) {
  const own = desk.view.union!;
  return `${heading('Union archive', text(own.tag))}<div class="uhStats">${info('Founder', desk.who(own.founder))}${info('Age', plural(1 + desk.view.day - own.born, 'day'))}${info('Sorties', metric(own.missions))}${info('Defeats', metric(own.defeats))}${info('Rescues', metric(own.rescues))}</div>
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
 ${desk.list(desk.log ? own.annals : own.log, (event) => `<div class="uhRecord"><small>${event.day === desk.view.day ? 'Today' : desk.view.day - event.day + 'd ago'}</small><span>${text(event.text)}</span></div>`, 'The log is empty.')}`;
}

export function invitations(desk: Desk) {
  const { me, directory } = desk.view;
  const invited = me.invites[0];
  const first = directory.find((row) => row.tag === invited?.tag);
  return `<div class="uhPair"><div class="uhField"><div class="uhFlag">${first ? badge(first.sigil) : marketMark(me.foundry)}</div>
 <h2>${desk.counter ? 'Unionmaster' : 'Union hall'}</h2><small>${plural(directory.length, 'Union')} · ${text(me.foundry)} commander</small>
 <p>${me.tag ? 'Accepting an invitation transfers you to that Union. Shared fittings and funds stay behind.' : 'Join a crew or start your own. Earn personal Writs together and build a home in orbit.'}</p>
 <div class="uhActions">${desk.link('Directory', 'Browse Unions')}${me.tag ? desk.link('Members', 'Roster') : desk.link('Charter', me.approved ? 'Finish charter' : 'Found a Union')}</div></div>
 <section>${heading('Invitations', me.invites.length + ' / 4')}
 ${
   me.invites
     .map(({ tag, day, reason, from }) => {
       const house = directory.find((row) => row.tag === tag);
       return `<article><h3>${text(house?.name ?? tag)}</h3><small>From ${desk.who(from)} · ${7 + day - desk.view.day}d left</small><p>${text(reason)}</p>
 <div class="uhActions">${desk.action('Join ' + text(tag), { type: 'accept', tag }, (me.tag ? 'Leave ' + me.tag + ' and join ' : 'Join ') + tag + '? All other invitations will be cleared.', false, 'primary')}${desk.action('Decline', { type: 'decline', tag }, 'Decline and block future invitations from ' + tag + '?')}</div></article>`;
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
  return `${heading('Union directory', plural(choices.length, 'Union'))}<div class="uhActions">${desk.search('a Union, culture or planet')}${union ? info('Allies', union.allies.length + '') + info('Rivals', union.rivals.length + '') : ''}</div>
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
     return `<div class="uhRow">${badge(row.sigil)}<div><b>${text(row.name)} <em>[${text(tag)}]</em></b>
 <small>${label} · Lv ${row.level} · ${row.size}/${capacity} · ${text(row.foundry)}${row.planet ? ' · ' + text(chartLabel(row.planet)) : ''}</small>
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

export function members(desk: Desk) {
  const { me, union } = desk.view;
  const own = union!;
  return `${heading('Members', own.size + ' / ' + capacity)}<div class="uhActions">${desk.search('a member')}${desk.foreman ? desk.link('Recruit', 'Recruit · ' + plural(own.applications.length, 'application')) : ''}
 ${desk.action('Leave Union', { type: 'leave' }, own.size === 1 ? 'Dissolve this Union and permanently lose all shared funds, fittings and the frigate?' : 'Leave the Union? Gifts stay aboard. If you lead, command will pass to a successor.', false, 'danger')}</div>
 ${desk.list(
   own.roster.filter((person) => person.name.toLowerCase().includes(desk.query.toLowerCase())),
   (person) => {
     const { id, rank, name, aboard } = person;
     return `<div class="uhRow">${marketMark(person.foundry)}<div><b>${desk.who(id)}${id === me.id ? ' · You' : ''}</b>
 <small>${rank} · ${person.foundry}${aboard ? ' · Aboard ' + text(aboard) : ''}</small></div>
 ${
   me.rank === 'Leader' && id !== me.id
     ? `<div class="uhActions">${rank === 'Member' ? desk.action('Promote', { type: 'promote', id }, 'Make ' + name + ' an officer?') : desk.action('Demote', { type: 'demote', id }, 'Return ' + name + ' to member rank?')}
 ${desk.action('Transfer command', { type: 'transfer', id }, 'Make ' + name + ' the new leader? You become an officer.')}
 ${desk.action('Remove', { type: 'remove', id }, 'Remove ' + name + ' from the Union?', false, 'danger')}</div>`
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
  return `${heading('Applications', own.applications.length + ' waiting')}
 ${own.applications.map((id) => `<div class="uhRow"><div>${desk.who(id)}</div>${desk.action('Admit', { type: 'admit', id }, undefined, own.size >= capacity, 'primary')}${desk.action('Reject', { type: 'reject', id })}</div>`).join('')}
 ${heading('Recruit commanders', own.size + ' / ' + capacity)}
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
 ${desk.list(targets, (person) => `<div class="uhRow">${marketMark(person.foundry)}<div><b>${desk.who(person.id)}</b><small>${person.foundry}${person.vessel ? ' · ' + text(person.vessel) : ''}</small></div>${desk.action('Invite', { type: 'invite', id: person.id }, undefined, own.size >= capacity, 'primary')}</div>`, 'No available commanders.')}`;
}
