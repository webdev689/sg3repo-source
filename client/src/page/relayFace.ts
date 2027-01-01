import { plainText as text } from './starfarerCard.ts';
import type { Paused } from '../platform/messages.ts';

import { panels } from '../platform/relay.ts';
export { panels };
const guidance = [
  'Join a Company or post a mission',
  'Outfits, banners and weapon finishes',
  'Fallen crew and recovered records',
  'Conquest reports and deliveries',
] as const;

// Three masks, a cut shard, the solar memorial and an envelope keep distinct silhouettes in monochrome.
const helmet =
  '<path d="M-14 -5L-12 -12L-6 -17H6L12 -12L14 -5V3L11 4L9 11L4 14H-4L-9 11L-11 4L-14 3Z"/><path d="M-14 -6L0 -4L14 -6L10 1L0 4L-10 1Z" fill="currentColor" fill-opacity=".3"/><path d="M-5 13V7H5V13M-12 -10L-6 -8M12 -10L6 -8M0 -16V-10"/>';
const seals = [
  `<path d="M6 67V59L17 53L26 60L36 55M90 67V59L79 53L70 60L60 55M22 73V66L35 57L48 68L61 57L74 66V73" fill="currentColor" fill-opacity=".2"/>
  <g opacity=".7" transform="translate(21 39) scale(.83)">${helmet}</g>
  <g opacity=".7" transform="translate(75 39) scale(.83)">${helmet}</g>
  <g transform="translate(48 34) scale(1.28)">${helmet}</g><path d="M6 22V11H17M79 11H90V22M1 45H8M88 45H95" fill="none" opacity=".6"/>`,
  `<path d="M44 72L13 54L8 30L29 37M51 71L75 58L83 28L64 38" fill="currentColor" fill-opacity=".16"/>
  <path d="M47 72L27 29L50 5L66 25Z M50 5L47 38L27 29M47 38L66 25M47 38V72"/>
  <path fill="currentColor" fill-opacity=".55" d="M50 5L47 38L66 25Z"/>
  <path fill="currentColor" fill-opacity=".25" d="M27 29L47 38V72Z"/>
  <path d="M8 30L24 46L41 68M83 28L71 46L56 65M15 18H25M20 13V23M72 12H80M76 8V16" opacity=".8" fill="none"/>`,
  `<g fill="none"><circle cx="48" cy="35" r="26" opacity=".65"/><circle cx="48" cy="35" r="31" stroke-dasharray="1 6" opacity=".6"/>
  <path d="M7 33H27M69 33H89M14 39L20 54L31 62M82 39L76 54L65 62M22 74H74"/>
  <path d="M9 42L17 46M12 50L20 54M18 58L26 60M87 42L79 46M84 50L76 54M78 58L70 60"/></g>
  <path d="M28 68H68L60 61H36ZM41 59L44 26L53 15L56 59Z"/><path fill="currentColor" fill-opacity=".37" d="M49 22L53 16L56 59H49Z"/>
  <path d="M34 36H62M48 2V12"/>`,
  `<path d="M19 24H82V64H19ZM19 24L50 48L82 24M19 63L41 41M82 63L59 41"/>
  <path fill="currentColor" fill-opacity=".25" d="M19 24L50 48L82 24Z"/>
  <path d="M35 16H71M48 9H64M12 70H40" opacity=".6" fill="none"/><path stroke-width="3" d="M5 35H26M1 43H17M10 51H24"/>
  <circle cx="79" cy="58" r="11"/><path d="M74 58L78 62L85 54" fill="none"/>`,
];
const surrounds = [
  '<path d="M15 9L48 2L81 9V45L48 77L15 45Z" stroke-dasharray="4 3"/>',
  '<path d="M9 40L48 3L87 40L48 77ZM19 40L48 13L77 40L48 67Z" stroke-dasharray="2 4"/>',
  '<path d="M4 70V44A44 43 0 0 1 92 44V70M10 69V44A38 38 0 0 1 86 44V69"/>',
  '<circle cx="48" cy="40" r="38" stroke-dasharray="3 5"/><ellipse cx="48" cy="40" rx="47" ry="25" transform="rotate(-27 48 40)"/>',
];
export function seal(n: number) {
  return `<svg aria-hidden="true" viewBox="0 0 96 80" stroke="currentColor" fill="#102332" stroke-width="2.2" stroke-linejoin="bevel">
 <g fill="none" opacity=".36" stroke-width="1">${surrounds[n]}</g>${seals[n]}</svg>`;
}
const sun = `<svg viewBox="0 0 64 64" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="2"><circle cx="32" cy="32" r="25" stroke-dasharray="22 5 2 6"/><circle cx="32" cy="32" r="17"/><path fill="currentColor" d="M32 2L36 26L58 32L36 37L32 62L28 37L6 32L28 26Z"/><circle cx="32" cy="32" r="4" fill="#152333"/></svg>`;

export function relayFace(run: Paused, selected: number) {
  const home = selected < 0;
  const here = run.context === 'city' ? 'Sol Court' : run.vesselName || 'Vessel';
  const cards = panels
    .map(
      (
        title,
        n,
      ) => `<button data-key="${n}"${run.terminal?.reviewShop && n === 1 ? ' data-watch' : ''} aria-keyshortcuts="${n + 1}" type="button">
  <span class="seal">${seal(n)}</span><span class="legend"><b>${title}</b><small>${run.terminal?.reviewShop && n === 1 ? 'Find Shards in satchels on online missions.' : guidance[n]}</small><span class="rlStat" id="${n === 3 ? 'rlCount' : 'rlStock' + n}" aria-live="polite"></span></span>
  <span class="index" aria-hidden="true">0${n + 1}</span>
 </button>`,
    )
    .join('');
  return `<section id="pause" class="relay" data-page="${selected}" role="dialog" aria-modal="true" aria-labelledby="rlHeading">
 <header class="rlTop">${home ? sun : seal(selected)}<div><small>${text(here)} &nbsp; / &nbsp; ${home ? 'Sol Relay' : 'Sol Memorial'}</small>
 <h2 id="rlHeading">${panels[selected] ?? 'Sol Memorial'}</h2></div>
 <span class="rlCommander">${text(run.alias)}</span>
 <button type="button" id="rlBack">${home ? 'Close' : 'Back'}</button></header>
 <div class="rlBody">${home ? `<div class="rlKeys">${cards}</div>` : ''}</div>
 <div class="rlBase" aria-hidden="true"><i></i><i></i><i></i></div></section>`;
}
