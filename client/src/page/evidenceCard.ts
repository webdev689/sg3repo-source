// Keep the two records as they were found. Their order and any connection are the player's choice.
import { schoolGate, sources, type Evidence } from '../platform/fieldEvidence.ts';
import { highlight, keywords } from './evidenceLinks.ts';
import type { EvidenceBook } from './evidenceBook.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';
import { mark } from './weaponInspection.ts';

export function evidenceButton(book?: EvidenceBook) {
  return book
    ? `<button class="foAction" type="button" id="evOpen" aria-haspopup="dialog" aria-controls="evCard">${mark('focus')} Archive${book.unavailable ? '' : ' <b>' + book.pages.length + '</b>'}</button>`
    : '';
}

function print({ print }: Evidence) {
  if (!print) return '';
  const stroke = schoolGate.map((points) => 'M' + points.join(' ')).join('');
  return `<svg class="evDrawing ${print}" aria-label="Gate with a broken hinge" role="img" viewBox="0 0 120 76">
    <path fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" d="${stroke}"/>
    <path fill="none" stroke="currentColor" opacity=".36" transform="translate(1 1)" d="${stroke}"/></svg>`;
}

function card(page: Evidence, pinned: boolean, compare?: Evidence) {
  const { who, kind, site, world, district, room } = page;
  const origin = room === who ? site : site + ' · ' + room;
  return `<article class="ccReport evPage">
  <div class="ccEvent"><small>${pinned ? 'Pinned · ' : ''}${text(sources[kind])}</small></div>
  <h3>${text(who)}</h3>
  ${print(page)}
  <p>${compare ? highlight(page, keywords(compare), text) : text(page.text)}</p>
  <div class="evPlace"><strong>${text(origin)}</strong><small>${text(world)} · ${text(district)}</small></div>
  </article>`;
}

// List only what the player saw. The opening words distinguish several records
// from the same room without matching clues or summarising what they mean.
function entries(book: EvidenceBook) {
  const pin = book.pinned;
  const heading = pin ? '<p class="evBound">Pinned · ' + text(pin.who) + ' · ' + text(pin.site) + '</p>' : '';
  const linked = book.linked;
  const terms = pin && book.section === 'Matches' && keywords(pin);
  const rows = book.list.map((page, index) => {
    const { site, district, who } = page;
    return `<li><button type="button" data-ev="entry-${index}"${index === book.index ? ' aria-current="true"' : ''}>
      <strong>${text(who)}</strong><small>${linked.has(page.id) ? 'Linked · ' : ''}${text(site)} · ${text(district)}</small>
      <span>${terms ? highlight(page, terms, text) : text(page.text)}</span></button></li>`;
  });
  return `${heading}<ol class="evIndex" aria-label="Recovered records">${rows.join('')}</ol>`;
}

export function evidenceContents(book: EvidenceBook) {
  if (book.unavailable) return '<p class="evBlank">Check browser storage to open the archive.</p>';
  if (!book.pages.length) return '<p class="evBlank">No records yet. Expedition finds stay in this browser.</p>';
  const { page, pinned, section } = book;
  const amount = book.list.length;
  const control = (action: string, name: string, extras = '') =>
    `<button type="button" data-ev="${action}"${extras}>${name}</button>`;
  const index =
    book.pages.length > 1
      ? control(
          'browse',
          book.browsing ? 'Read record' : 'Index',
          ' aria-expanded="' + book.browsing + '" aria-controls="evView"',
        )
      : '';
  const filters = book.sections
    .map((name) => control(name, name, ' aria-pressed="' + (name === section) + '"'))
    .join('');
  const notice = book.failed
    ? 'Reopen Pause to save changes.'
    : book.temporary
      ? 'This session only'
      : 'Saved in this browser';
  const counter = amount ? '<span>' + (book.index + 1) + ' / ' + amount + '</span>' : '';
  const step = amount > 1 ? '' : ' disabled';
  const tools = `<div class="evTools" role="group" aria-label="Filter records">${index}${filters}</div>`;
  const matches = section === 'Matches';
  const linked = page && book.linked.has(page.id);
  const comparison =
    pinned && page
      ? control('link', linked ? 'Unlink' : 'Link', ' aria-pressed="' + !!linked + '"') + control('swap', 'Swap')
      : '';
  if (book.browsing) return tools + `<div id="evView">${entries(book)}</div>`;
  return `${tools}
  <div id="evView" class="evPair" aria-live="polite">
  ${pinned ? card(pinned, true, matches ? page : undefined) : ''}
  ${page ? card(page, false, matches ? pinned : undefined) : ''}
  </div>
  <div class="evTools evFoot"><small role="status">${notice}</small>${comparison}
  ${book.pages.length > 1 ? control('pin', pinned ? 'Unpin' : 'Pin', ' class="foAction" aria-pressed="' + !!pinned + '"') : ''}
  ${control('previous', 'Previous', step)}${counter}${control('next', 'Next', step)}
  </div>`;
}

export function evidenceDialog(book?: EvidenceBook) {
  return book
    ? `<dialog id="evCard" aria-labelledby="evTitle">${inspectionTitle('ev', 'Expedition archive', mark('focus'))}<div class="evBody">${evidenceContents(book)}</div></dialog>`
    : '';
}
