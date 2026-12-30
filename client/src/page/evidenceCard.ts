// What the player brought back, one record at a time, as it was found.
import { sources, type Evidence } from '../platform/fieldEvidence.ts';
import type { EvidenceBook } from './evidenceBook.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';
import { mark } from './weaponInspection.ts';

export function evidenceButton(book?: EvidenceBook) {
  return book
    ? `<button class="foAction" type="button" id="evOpen" aria-haspopup="dialog" aria-controls="evCard">${mark('focus')} Archive${book.unavailable ? '' : ' <b>' + book.pages.length + '</b>'}</button>`
    : '';
}

function card({ who, kind, site, world, district, room, text: words }: Evidence) {
  return `<article class="ccReport evPage">
  <div class="ccEvent"><small>${text(sources[kind])}</small></div>
  <h3>${text(who)}</h3>
  <p>${text(words)}</p>
  <div class="evPlace"><strong>${text(site + ' · ' + room)}</strong><small>${text(world)} · ${text(district)}</small></div>
  </article>`;
}

function entries(book: EvidenceBook) {
  const rows = book.list.map(
    ({ site, kind, who, text: words }, index) =>
      `<li><button type="button" data-ev="entry-${index}"${index === book.index ? ' aria-current="true"' : ''}>
      <strong>${text(who)}</strong><small>${text(sources[kind])} · ${text(site)}</small>
      <span>${text(words.split('\n')[0]!)}</span></button></li>`,
  );
  return `<ol class="evIndex" aria-label="Recovered records">${rows.join('')}</ol>`;
}

export function evidenceContents(book: EvidenceBook) {
  if (book.unavailable) return '<p class="evBlank">Check browser storage to open the archive.</p>';
  if (!book.pages.length) return '<p class="evBlank">No records yet. Expedition finds stay in this browser.</p>';
  const { page, section } = book;
  const amount = book.list.length;
  const control = (action: string, name: string, extras = '') =>
    `<button type="button" data-ev="${text(action)}"${extras}>${text(name)}</button>`;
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
  const step = amount > 1 ? '' : ' disabled';
  const tools = `<div class="evTools" role="group" aria-label="Filter records">${index}${filters}</div>`;
  if (book.browsing) return tools + `<div id="evView">${entries(book)}</div>`;
  return `${tools}
  <div id="evView" aria-live="polite">${page ? card(page) : ''}</div>
  <div class="evTools evFoot"><small>Saved in this browser</small>
  ${control('previous', 'Previous', step)}<span>${book.index + 1} / ${amount}</span>${control('next', 'Next', step)}
  </div>`;
}

export function evidenceDialog(book?: EvidenceBook) {
  return book
    ? `<dialog id="evCard" aria-labelledby="evTitle">${inspectionTitle('ev', 'Expedition archive', mark('focus'))}<div class="evBody">${evidenceContents(book)}</div></dialog>`
    : '';
}
