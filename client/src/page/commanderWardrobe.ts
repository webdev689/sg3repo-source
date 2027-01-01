// The Commander ID's three choices: the outfits and the headwear, one rack open at a time under the figure and each on
// the commander's own portrait, and the title, whose slot opens the Titles card. What is locked shows a padlock, as the
// banner glyphs do; a locked outfit can be tried on, never worn.
import { titleOf } from '../../../shared/crew/titles.ts';
import { ribbon, type TitleList } from './titleBand.ts';
import { titleCount } from './titlesCard.ts';
import { options, outfitDescription, style } from '../../../shared/crew/look.ts';
import type { Look } from '../platform/messages.ts';
import type { Piece, Wardrobe } from '../platform/wardrobe.ts';

const about: Readonly<Record<string, string>> = {
  'No hat': 'Bare head.',
  'Service cap': 'Dark blue peaked cap with a pale badge and band.',
  'Watch cap': 'Rust-colored knitted cap with a folded brim.',
  Beret: 'Red beret with a pale badge.',
};
/** Every piece of a kind, an older name for one of them left out. */
const pieces = (piece: Piece) =>
  options[piece].map((_name, id) => id).filter((id) => style({ [piece]: id })[piece] === id);

/** What the open rack says of the piece in view. */
export function pieceNote(piece: Piece, id: number, owned: boolean): string {
  const name = options[piece][id]!;
  return `<h3>${name}</h3><span class="ccState"${owned ? '' : ' data-locked'}>${owned ? 'Wearing' : 'Locked'}</span><p>${piece === 'outfit' ? outfitDescription(id) : (about[name] ?? '')}</p>`;
}

function rack(piece: Piece, label: string, look: Look, { owned, editable }: { owned: Wardrobe; editable: boolean }) {
  const worn = style(look)[piece];
  const tiles = pieces(piece).map((id) => {
    const has = owned[piece].includes(id);
    const wearing = id === worn;
    const name = options[piece][id]! + (has ? '' : ' · Locked');
    return `<button type="button" data-wear="${piece}" data-piece="${id}" aria-pressed="${wearing}" aria-label="${name}" title="${name}"${has ? '' : ' data-locked'}${wearing ? ' data-worn' : ''}${editable || wearing ? '' : ' disabled'}><canvas aria-hidden="true"></canvas></button>`;
  });
  return `<div class="ccTiles" role="group" aria-label="${label}">${tiles.join('')}</div>
 <div class="ccNote" data-note="${piece}" aria-live="polite">${pieceNote(piece, worn, true)}</div>`;
}

export function dressingRoom(look: Look, editable: boolean, owned: Wardrobe, list?: TitleList) {
  const worn = style(look);
  const hats = owned.headset.length > 1;
  const count = (have: number, all: number) => `<i>${have}/${all}</i>`;
  const slot = (key: string, label: string, value: string, tally: string) =>
    `<button type="button" data-slot="${key}" aria-pressed="${key === 'outfit'}"${tally ? '' : ' disabled'}><small>${label}${tally}</small><b data-value="${key}">${value}</b></button>`;
  const title = titleOf(list?.current)?.name;
  const panel = (key: string, body: string) =>
    `<div data-rack="${key}"${key === 'outfit' ? '' : ' inert'}>${body}</div>`;
  return `<div class="ccDressing"><div class="pDock"><canvas id="ccFigure" class="pauseActor" aria-label="Commander outfit"></canvas></div>
 <button type="button" data-union-outfit aria-haspopup="dialog" hidden></button>
 <div class="ccSlots" role="group" aria-label="Appearance">
 ${slot('outfit', 'Outfit', options.outfit[worn.outfit]!, count(owned.outfit.length, pieces('outfit').length))}
 ${slot('headset', 'Headwear', hats ? options.headset[worn.headset]! : 'N/A', hats ? count(owned.headset.length - 1, pieces('headset').length - 1) : '')}
 ${list ? `<button type="button" aria-haspopup="dialog" aria-controls="tiCard"><small>Title<i>${titleCount(list)}</i></small><b data-value="title"${ribbon(title)}>${title ?? 'No title'}</b></button>` : ''}</div>
 <div class="ccRacks">${panel('outfit', rack('outfit', 'Outfits', look, { owned, editable }))}
 ${hats ? panel('headset', rack('headset', 'Headwear', look, { owned, editable })) : ''}</div></div>`;
}

export const wardrobeStyle = `
#pause #ccCard.ccPersonal{width:min(94vw,56em)}
#pause .ccPersonal .ccCredential{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:.69em}
#pause .ccDressing{display:flex;flex-direction:column;background:var(--plate);border:1px solid var(--line);box-shadow:var(--raised)}
#pause .ccDressing .pDock{min-height:14.5em;flex:1}
#pause .ccDressing [data-union-outfit]{width:100%;white-space:nowrap;font-size:.96em;display:flex;justify-content:center;align-items:center;gap:.5em;color:var(--ice)}
#pause .ccDressing [data-union-outfit] svg{width:1.1em;height:1.1em}
#pause .ccDressing .pauseActor{height:86%;bottom:12%}
#pause .ccSlots{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1.02fr) minmax(0,1.16fr);border-top:1px solid #475c6e;background:#0a1523}
#pause .ccSlots button{display:block;padding:.5em .56em .55em;text-align:left;text-transform:none;letter-spacing:0;border:0;border-right:1px solid #22364a;border-radius:0;background:none;box-shadow:none;color:#c2d3df}
#pause .ccSlots button:last-child{border-right:0}
#pause .ccSlots button[aria-pressed=true]{background:linear-gradient(#64482e8c,#27222373);box-shadow:inset 0 2px var(--gold)}
#pause #ccCard .ccSlots small{display:flex;text-transform:uppercase;justify-content:space-between;gap:.3em;font-size:.74em;color:#afc4d4}
#pause .ccSlots i{font-style:normal;color:var(--gold)}
#pause .ccSlots b{display:block;margin-top:.18em;font:.93em/1.25 Space;color:#f5f2df;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pause .ccSlots button:disabled{opacity:1}
#pause .ccSlots button:disabled b{color:#8197a8}
#pause .ccRacks{display:grid;border-top:1px solid #475c6e;box-shadow:0 -1px #060d17}
#pause .ccRacks>div{grid-area:1/1;display:flex;flex-direction:column;gap:.55em;padding:.62em}
#pause .ccRacks>[inert]{visibility:hidden}
#pause .ccTiles{display:grid;grid-template-columns:repeat(4,1fr);gap:.42em;flex:1}
#pause .ccTiles button{position:relative;height:auto;min-height:3.6em;padding:0;overflow:hidden;box-shadow:var(--socket);background:#0a1523;border-color:#354759}
#pause .ccTiles canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;image-rendering:pixelated}
#pause .ccTiles [data-locked] canvas{opacity:.5}
#pause .ccTiles button[aria-pressed=true]{background:linear-gradient(#64482e,#272223);border-color:var(--gold);box-shadow:inset 0 -2px var(--gold),0 0 .65em #e9b57029}
#pause .ccTiles [data-worn]:after{content:'';position:absolute;right:.42em;top:.3em;width:.3em;height:.62em;border:solid #84e2d2;border-width:0 .16em .16em 0;transform:rotate(45deg);filter:drop-shadow(0 0 .1em #041019)}
#pause .ccNote{display:grid;grid-template-columns:1fr auto;gap:.16em .6em;align-items:baseline;min-height:4.1em;align-content:start}
#pause .ccNote h3{font-size:1.3em}
#pause .ccNote p{grid-column:1/-1;margin:0;font-size:.94em;line-height:1.35;color:#c6d6de}
#pause .ccState{font:.8em var(--small);letter-spacing:.05em;text-transform:uppercase;color:#84e2d2}
#pause .ccState[data-locked]{color:#b3c5d4}
#pause .ccSlots [data-value=title].ccRibbon{white-space:normal;padding-inline:.38em .64em}
#pause .ccTiles [data-locked]:after,#pause .ccTiles [data-locked]:before{content:'';position:absolute;right:.5em;bottom:.4em;width:.86em;height:.66em;background:#b3c5d4;border-radius:1px;box-shadow:0 0 0 1px #071422}
#pause .ccTiles [data-locked]:before{right:.62em;bottom:.95em;width:.62em;height:.62em;box-sizing:border-box;border:.13em solid #b3c5d4;border-radius:50% 50% 0 0;background:none;box-shadow:none}
@media(max-height:540px) and (min-width:591px) and (min-aspect-ratio:5/4){
 #pause #ccCard.ccPersonal{font-size:clamp(10px,min(1.64vw,2.64dvh),14px);width:min(95vw,61em);max-height:96dvh}
 #pause #ccCard .ccDressing .pDock{min-height:7.25em}
 #pause #ccCard .ccCredential{padding:.48em}
 #pause #ccCard .ccSample{min-height:3.45em}
 #pause #ccCard .ccPhoto{width:5em}
 #pause #ccCard .sfIdentity{padding:.25em 0}
 #pause #ccCard .sfPaper{gap:.48em;padding:.62em 1.12em}
 #pause #ccCard .sfTop{min-height:3.1em}
 #pause #ccCard blockquote{padding-top:.4em}
 #pause .ccCollection{padding:.4em .8em .6em}
 #pause .ccCollection>div:first-child{margin-bottom:.34em}
 #pause .ccSlots button{padding:.28em .6em .32em}
 #pause .ccRacks>div{padding:.4em;gap:.34em}
 #pause .ccTiles button{min-height:3.6em}
}
@media(max-width:590px),(max-aspect-ratio:4/5){
 #pause #ccCard.ccPersonal{width:min(95vw,35em);font-size:clamp(11.5px,3.05vw,16px);max-height:95dvh}
 #pause .ccPersonal .ccCredential{grid-template-columns:1fr}
 #pause .ccDressing .pDock{min-height:11em}
 #pause .ccDressing .pauseActor{max-width:100%;bottom:10%}
 #pause .ccSlots button{min-height:3.6em;padding:.45em .55em}
 #pause .ccTiles button{min-height:4.4em}
 #pause #ccCard .ccPhoto{width:5.8em}
 #pause #ccCard .sfIdentity{padding:.38em 0}
 #pause #ccCard .sfName h2{font-size:2.15em}
 #pause #ccCard .sfPaper{gap:.62em}
 #pause #ccCard blockquote{padding-top:.67em}
}
@media(max-width:365px) and (max-height:700px){
 #pause #ccCard .sfTop{min-height:3.1em}
 #pause #ccCard .sfPaper{padding:.68em 1em .7em 1.32em;gap:.42em}
 #pause #ccCard .sfIdentity{padding-block:.18em}
 #pause #ccCard .ccPhoto{width:4.8em}
 #pause #ccCard blockquote{padding-top:.5em;line-height:1.34}
 #pause #ccCard .ccCollection{padding:.58em .8em .72em}
 #pause #ccCard .ccCollection>div:first-child{margin-bottom:.45em}
}
`;
