// Pause v2 IDs never change. The picker and every banner use the same bare
// 32px glyphs (16 columns, 10 liveries). Scenes are 192x48 in a 4x4 sheet.
import { localMarketGlyphs } from '../../../shared/crew/marketDesk.ts';
import type { Paused } from '../platform/messages.ts';
import { RETURN_LABEL } from '../platform/missionAccess.ts';
import { plainText } from './starfarerService.ts';
import { artAt } from '../platform/art.ts';
import { founderMark } from './founderGlyph.ts';
import { bannerIds, presets, founderGlyph } from '../../../shared/crew/marketBanners.ts';
export { bannerIds, bannerId, presetId } from '../../../shared/crew/marketBanners.ts';

export type BannerBook = { earned?: readonly number[]; selected?: number; equip?: (id: number) => void };
export function bannerChoice(book?: BannerBook) {
  const id = book?.selected ?? 0;
  return bannerIds(book?.earned).has(id) ? id : 0;
}

/** Older profiles shared one preference. Only the selected glyph was stored, never its grants. */
export const oldBannerKey = (owner: string): string => 'stargrim.banner.v2.' + encodeURIComponent(owner);
export const bannerKey = (owner: string, online: boolean): string =>
  'stargrim.banner.v3.' + (online ? 'room.' : 'solo.') + encodeURIComponent(owner);

// Read a preference only. Unlocks must always come from the owning profile.
export function personalBanner(
  owner: string,
  earned?: readonly number[],
  storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage,
  changed?: (glyph: number) => void,
  online = false,
): BannerBook {
  const key = bannerKey(owner, online);
  const book: BannerBook = { earned: earned ?? [], selected: 0 };
  if (!owner || bannerIds(earned).size === 1) return book;
  try {
    const kept = storage();
    const selected = kept.getItem(key) ?? kept.getItem(oldBannerKey(owner));
    book.selected = bannerChoice({ ...book, selected: Number(selected) });
  } catch {
    /* Storage can be disabled. */
  }
  book.equip = (id) => {
    if (!bannerIds(earned).has(id)) return;
    book.selected = id;
    changed?.(id);
    try {
      storage().setItem(key, String(id));
    } catch {
      /* This session can still display the selection. */
    }
  };
  return book;
}

/** The running commander's choice survives a panel redraw even when the browser denies storage. */
export function pausedBanner(
  run: Pick<Paused, 'alias' | 'earnedGlyphs' | 'glyph' | 'online'>,
  crew: unknown,
  storage: () => Pick<Storage, 'getItem' | 'setItem'>,
  changed: (glyph: number) => void,
) {
  const grants = [...(run.earnedGlyphs ?? []), ...localMarketGlyphs(crew, run.alias)];
  const book = personalBanner(run.alias, grants, storage, changed, run.online);
  if (run.glyph !== undefined) book.selected = bannerChoice({ ...book, selected: run.glyph });
  return book;
}

export function design(id: number) {
  const founder = id === founderGlyph;
  const scene = founder ? 2 : id;
  const [name, palette, tint] = founder ? (['Founder', 0, '#392a1f'] as const) : presets[id]!;
  return {
    name,
    css: `--mark-x:${(scene * 100) / 15}%;--mark-y:${(palette * 100) / 9}%;--scene-x:${((scene % 4) * 100) / 3}%;--wing-x:${((scene % 4) * 200) / 7}%;--scene-y:${(Math.floor(scene / 4) * 100) / 3}%;--tint:${tint}`,
  };
}
export function fabric(id: number) {
  const { name, css } = design(id);
  return `<div class="pFabric" style="${css}" role="img" aria-label="${name} banner"${id === founderGlyph ? ' data-founder' : ''}><span></span><i></i><b>${id === founderGlyph ? founderMark : ''}</b></div>`;
}

export const liveLabel = (reading?: string | null) => (reading ? RETURN_LABEL + ' · ' + reading : 'Mission live');

export function liveBadge(reading?: string | null) {
  const status = reading ? ' data-return data-live' : ' data-live';
  return `<strong class="pPaused"${status}>${plainText(liveLabel(reading))}</strong>`;
}

export function pauseHeader(
  location: string,
  time: string,
  key: string,
  book?: BannerBook,
  live = false,
  reading?: string | null,
) {
  const status = live ? liveBadge(reading) : '<strong class="pPaused">Paused</strong>';
  return `<header class="pHerald">${fabric(bannerChoice(book))}
 <img src="${artAt('pause/logo')}" alt="Stargrim">${status}
 <span class="pLocation">${location}</span><time aria-label="Mission time">${time}</time>
 <button id="continue">Resume${key ? '<kbd>' + key + '</kbd>' : ''}</button></header>`;
}

export function collection(book?: BannerBook) {
  const owned = bannerIds(book?.earned),
    choice = bannerChoice(book);
  const show = [...presets.keys()];
  if (owned.has(founderGlyph)) show.unshift(founderGlyph);
  return `<div class="ccCollection"><div class="ccSample">${fabric(choice)}<h3>Banner glyph</h3><span aria-live="polite" id="ccSelected">${design(choice).name}</span>
 <small>${owned.size} / ${show.length} unlocked</small></div>
 <div class="ccGlyphs" role="group" aria-label="Banner glyphs" style="--marks:${show.length}">${show
   .map((i) => {
     const { css, name } = design(i),
       available = owned.has(i),
       title = available ? name : name + ' · Locked';
     return `<button type="button" data-glyph="${i}" style="${css}" aria-pressed="${choice === i}" aria-label="${title}" title="${title}"${available ? '' : ' disabled'}><i aria-hidden="true">${i === founderGlyph ? founderMark : ''}</i></button>`;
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
/* A 192×48 scene has a sky on the left and its subject in the right half. Extend only
   the sky to the edges and keep the subject in proportion at the center of the whole header. */
#pause .pHerald .pFabric{--span:max(0px,calc(50% - 72cqh))}
#pause .pHerald .pFabric>span{display:block;position:absolute;inset:0;pointer-events:none}
#pause .pHerald .pFabric>span:before,#pause .pHerald .pFabric>span:after{
 content:'';position:absolute;top:0;bottom:0;width:var(--span);
 background:url(${artAt('pause/panoramas')}) var(--wing-x) var(--scene-y)/800% 400% no-repeat;
 image-rendering:pixelated;opacity:.78;mask-image:linear-gradient(90deg,#000 calc(100% - 44cqh),transparent)
}
#pause .pHerald .pFabric>span:before{left:0}
#pause .pHerald .pFabric>span:after{right:0;transform:scaleX(-1)}
#pause .pHerald .pFabric i{right:50%;transform:translateX(25%);mask-image:linear-gradient(90deg,transparent 44%,#000 54% 94%,transparent)}
#pause .pHerald .pFabric:after{
 --thread:color-mix(in srgb,var(--tint) 50%,#edf5ff);
 --hem:linear-gradient(90deg,var(--thread),transparent 45% 55%,var(--thread));
 background:var(--hem) 0 95%/100% max(1px,2cqh) no-repeat,var(--hem) 0 5%/100% 1px no-repeat,
 linear-gradient(90deg,#07112029,#06101d69 20%,transparent 43% 57%,#050b197a 82%,#050c154d),var(--grain);
 box-shadow:inset 0 1px #fffcde2e,inset 0 -2px #070e19aa
}
#pause .pHerald .pFabric[data-founder]:after{--thread:#fcc16e}
#pause .pHerald .pFabric:before{
 inset:0;z-index:1;background:linear-gradient(90deg,var(--tint),transparent 43% 57%,var(--tint));
 mix-blend-mode:screen;opacity:.5;mask-image:linear-gradient(0deg,#000,transparent 40% 63%,#000)
}
#pause .pFabric[data-founder] i,#pause .pFabric[data-founder]>span{filter:sepia(1) saturate(1.85) brightness(1.16)}
#pause .pFabric[data-founder] b,#pause .ccGlyphs button i:has(svg){background:none}
#pause .pFabric b svg,#pause .ccGlyphs button i svg{display:block;width:100%;height:100%}
#pause .ccGlyphs button:has(svg){border-color:#b69456;background:linear-gradient(135deg,#61421b,#101a26 73%)}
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
#pause .ccGlyphs{display:grid;grid-template-columns:repeat(var(--marks),1fr);gap:.33em}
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
 #pause .ccGlyphs{grid-template-columns:repeat(round(up,calc(var(--marks) / 2),1),1fr)}
 #pause .ccCollection .ccSample{flex-wrap:wrap;gap:.3em .75em;padding-left:4.5em}
 #pause .ccSample .pFabric i{right:0;top:50%;transform:translateY(-50%);height:clamp(9.5cqw,calc(52cqw - 11.8em),100%);mask-image:linear-gradient(90deg,transparent 33%,#000 56%),linear-gradient(0deg,transparent,#000 10% 90%,transparent);mask-composite:intersect}
 #pause .ccSample #ccSelected{font-size:.9em}
 #pause .ccSample .pFabric b{height:min(76%,3.35em);top:50%;transform:translateY(-50%)}
 #pause .ccCollection .ccSample small{width:100%;margin:0}
 #pause .ccCollection small{font-size:.72em}
}
@media(max-width:360px){
 #pause .pHerald img{width:6.1em}
 #pause .pHerald .pFabric i{right:48%}
}
@media(max-width:460px){
 #pause .pHerald time{display:none}
}
`;

/** The mark on a commander's row and card that says whether they are here. */
export const presence = (online: boolean) =>
  `<i class="soPresence" role="img" aria-label="${online ? 'Online' : 'Offline'}"></i>`;
