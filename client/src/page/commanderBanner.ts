// Pause v2 IDs never change. The picker and every banner use the same bare
// 32px glyphs (16 columns, 10 liveries). Scenes are 192x48 in a 4x4 sheet.
import { artAt } from '../platform/art.ts';

const presets = [
  ['Oathwing', 0, '#263b58'],
  ['Nightwatch', 1, '#572132'],
  ['Eclipse', 4, '#45316a'],
  ['Spire', 6, '#134550'],
  ['Iron Helm', 5, '#64311f'],
  ['Lantern', 0, '#263b58'],
  ['Anchor', 2, '#153a76'],
  ['Wyrm', 5, '#64311f'],
  ['Mars Anvil', 1, '#572132'],
  ['Jovian Exchange', 2, '#153a76'],
  ['Common Harvest', 3, '#174938'],
  ['Twin Vigil', 4, '#45316a'],
  ['White Hart', 7, '#33404e'],
  ['Crossblades', 1, '#572132'],
  ['Night Moth', 8, '#631f46'],
  ['Last Hour', 0, '#263b58'],
] as const;

export type BannerBook = { earned?: readonly number[]; selected?: number; equip?: (id: number) => void };
export function presetId(id = 0) {
  return Number.isInteger(id) && id > 0 && id < presets.length ? id : 0;
}
export function bannerIds(earned?: readonly number[]) {
  const ids = new Set([0]);
  if (Array.isArray(earned)) for (const id of earned) if (typeof id === 'number' && presetId(id)) ids.add(id);
  return ids;
}
export function bannerChoice(book?: BannerBook) {
  const id = book?.selected ?? 0;
  return bannerIds(book?.earned).has(id) ? id : 0;
}

// Read a preference only. Unlocks must always come from the owning profile.
export function personalBanner(
  owner: string,
  earned?: readonly number[],
  storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage,
): BannerBook {
  const key = 'stargrim.banner.v2.' + encodeURIComponent(owner);
  const book: BannerBook = { earned: earned ?? [], selected: 0 };
  if (!owner || bannerIds(earned).size === 1) return book;
  try {
    book.selected = bannerChoice({ ...book, selected: Number(storage().getItem(key)) });
  } catch {
    /* Storage can be disabled. */
  }
  book.equip = (id) => {
    if (!bannerIds(earned).has(id)) return;
    book.selected = id;
    try {
      storage().setItem(key, String(id));
    } catch {
      /* This session can still display the selection. */
    }
  };
  return book;
}

export function design(id: number) {
  const [name, palette, tint] = presets[id]!;
  return {
    name,
    css: `--mark-x:${(id * 100) / 15}%;--mark-y:${(palette * 100) / 9}%;--scene-x:${((id % 4) * 100) / 3}%;--scene-y:${(Math.floor(id / 4) * 100) / 3}%;--tint:${tint}`,
  };
}
export function fabric(id: number) {
  const { name, css } = design(id);
  return `<div class="pFabric" style="${css}" role="img" aria-label="${name} banner"><i></i><b></b></div>`;
}

export function pauseHeader(location: string, time: string, key: string, book?: BannerBook) {
  return `<header class="pHerald">${fabric(bannerChoice(book))}
 <img src="${artAt('pause/logo')}" alt="Stargrim"><strong class="pPaused">Paused</strong>
 <span class="pLocation">Raum <b>/</b> ${location}</span><time aria-label="Mission time">${time}</time>
 <button id="continue">Resume${key ? '<kbd>' + key + '</kbd>' : ''}</button></header>`;
}

export function collection(book?: BannerBook) {
  const owned = bannerIds(book?.earned),
    choice = bannerChoice(book);
  return `<div class="ccCollection"><div class="ccSample">${fabric(choice)}<h3>Banner glyph</h3><span aria-live="polite" id="ccSelected">${design(choice).name}</span>
 <small>${owned.size === presets.length ? 'All unlocked' : 'Unlock through feats'}</small></div>
 <div class="ccGlyphs" role="group" aria-label="Banner glyphs">${presets
   .map((_entry, i) => {
     const { css, name } = design(i),
       available = owned.has(i),
       title = available ? name : name + ' · Locked';
     return `<button type="button" data-glyph="${i}" style="${css}" aria-pressed="${choice === i}" aria-label="${title}" title="${title}"${available ? '' : ' disabled'}><i aria-hidden="true"></i></button>`;
   })
   .join('')}</div></div>`;
}

export const bannerStyle = `
#pause header.pHerald{height:5.65em;container-type:size;isolation:isolate;position:relative;background:#081323;padding-left:6.95em;box-shadow:inset 0 -1px #4f5c69}
#pause .pFabric{position:absolute;inset:0;z-index:-1;container-type:size;overflow:hidden;pointer-events:none;background:linear-gradient(105deg,#06101e,var(--tint) 62%,#081321)}
#pause .pFabric i,#pause .pFabric b,#pause .ccGlyphs button i{display:block;image-rendering:pixelated;background-repeat:no-repeat}
#pause .pFabric i,#pause .pFabric b{position:absolute}
#pause .pFabric i{top:0;height:100%;right:0;background:url(${artAt('pause/panoramas')}) var(--scene-x) var(--scene-y)/400% 400% no-repeat;mask-image:linear-gradient(90deg,transparent,#000 35% 97%,transparent);aspect-ratio:4}
#pause .pFabric:before{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#060e1d40,transparent 42%,#07152855),var(--grain);opacity:.65}
#pause .pFabric:after{content:'';position:absolute;inset:0;box-shadow:inset 0 -2px #06091466,inset 0 -.4em .9em #030a1633;background:linear-gradient(90deg,#03091833,#09122370 22%,transparent 45%)}
#pause .pFabric b,#pause .ccGlyphs button i{aspect-ratio:1;background:url(${artAt('pause/glyphs')}) var(--mark-x) var(--mark-y)/1600% 1000% no-repeat}
#pause .pFabric b{left:.94em;top:9%;height:82%;z-index:1;filter:drop-shadow(.09em .14em 0 #0007)}
#pause .pHerald .pLocation,#pause .pHerald .pPaused,#pause .pHerald time{text-shadow:0 1px 3px #010512,0 0 .5em #030715}
/* The landscape occupies the actual gap between header controls. Its subject
   spans pixels 108–185 of 192. Keep that part centered within the gap. */
#pause .pHerald .pFabric{order:1;position:static;container-type:normal;flex:1 1 0;min-width:0;height:100%;display:flex;align-items:center;justify-content:center;overflow:visible;background:none}
#pause .pHerald .pFabric:before{background:var(--grain),linear-gradient(105deg,#06101e,var(--tint) 54%,#081321 84%);opacity:1}
#pause .pHerald .pFabric i{position:relative;flex:none;width:min(218%,400cqh);height:auto;transform:translateX(-26%);mask-image:linear-gradient(90deg,transparent 36%,#000 56% 97%,transparent),linear-gradient(0deg,transparent,#000 6% 94%,transparent);mask-composite:intersect}
#pause .pHerald .pLocation,#pause .pHerald time,#pause .pHerald #continue{order:2}
#pause .pHerald .pLocation{color:#deebf4}
#pause .pHerald .pLocation b{color:#93abba}
#pause .ccCollection{padding:.75em 1em 1em;background:var(--plate);border-top:1px solid #55687d}
#pause .ccCollection .ccSample{position:relative;isolation:isolate;display:flex;align-items:center;gap:1em;margin:-.75em -1em .68em;padding:.67em 1em .67em 4.15em;min-height:3.8em;border-bottom:1px solid var(--edge)}
#pause .ccSample .pFabric i{right:26%;height:100%}
#pause .ccSample .pFabric b{left:.54em;top:14%;height:72%}
#pause .ccSample h3,#pause .ccSample span,#pause .ccSample small{text-shadow:0 .08em .22em #000,0 0 .42em #000}

#pause .ccCollection h3{font-size:1.37em}
#pause #ccSelected{color:var(--gold);font:1em var(--small);text-transform:uppercase}
#pause .ccCollection small{margin-left:auto}
#pause .ccGlyphs{display:grid;grid-template-columns:repeat(16,1fr);gap:.33em}
#pause .ccGlyphs button{aspect-ratio:1;box-shadow:var(--socket);background:#0a1523;border-color:#354759}
#pause .ccGlyphs button i{height:88%;max-width:88%}
#pause .ccGlyphs button[aria-pressed=true]{background:linear-gradient(#64482e,#272223);border-color:var(--gold);box-shadow:inset 0 -2px var(--gold),0 0 .65em #e9b57029}
#pause .ccGlyphs button:disabled{opacity:1}
#pause .ccGlyphs button:disabled i{opacity:.55}
#pause .ccGlyphs button:disabled:after,#pause .ccGlyphs button:disabled:before{content:'';position:absolute;bottom:9%;right:8%;width:25%;height:21%;background:#b3c5d4;border-radius:1px;box-shadow:0 0 0 1px #071422}
#pause .ccGlyphs button:disabled:before{bottom:25%;right:11.5%;width:18%;height:22%;box-sizing:border-box;border-radius:50% 50% 0 0;border:2px solid #b3c5d4;background:#0e1825}
@media(max-width:930px),(max-height:580px){
 #pause header.pHerald{height:4.15em;padding-left:4.95em}
 #pause .pFabric b{left:.63em}
}
@media(max-height:410px){
 #pause header.pHerald{height:3.44em;padding-left:4.2em}
}
@media(max-width:590px),(max-aspect-ratio:4/5){
 #pause header.pHerald{height:4.65em;padding-left:4.85em}
 #pause .pFabric b{left:.4em}
 #pause .pHerald .pPaused{display:none}
 #pause .pHerald img{margin-right:auto;width:8em}
 #pause .ccGlyphs{grid-template-columns:repeat(8,1fr)}
 #pause .ccCollection .ccSample{flex-wrap:wrap;gap:.3em .75em;padding-left:4.5em}
 #pause .ccSample .pFabric i{right:0;top:50%;transform:translateY(-50%);height:clamp(9.5cqw,calc(52cqw - 11.8em),100%);mask-image:linear-gradient(90deg,transparent 33%,#000 56%),linear-gradient(0deg,transparent,#000 10% 90%,transparent);mask-composite:intersect}
 #pause .ccSample #ccSelected{font-size:.9em}
 #pause .ccSample .pFabric b{height:min(76%,3.35em);top:50%;transform:translateY(-50%)}
 #pause .ccCollection .ccSample small{width:100%;margin:0}
 #pause .ccCollection small{font-size:.72em}
}
@media(max-width:460px){
 #pause .pHerald time{display:none}
}
`;
