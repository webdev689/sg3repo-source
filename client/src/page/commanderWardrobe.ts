// The two clothing selectors from Pause v2 Appearance. Body, portrait and saved
// clothing indices all belong to the same Commander. No identity edits here.
import type { TitleList } from '../platform/commanderCareer.ts';
import { titlePicker } from './commanderProgress.ts';
import { options, style } from '../platform/portrait/look.ts';
import type { Look } from '../platform/messages.ts';

type Clothing = 'outfit' | 'headset';
const pieces = ['outfit', 'headset'] as const;
function choices(field: Clothing) {
  const values = options[field];
  return values.map((_entry, i) => i).filter((i) => values.indexOf(values[i]!) === i);
}
export function nextPiece(field: Clothing, selected: number, step: -1 | 1) {
  const ids = choices(field);
  return ids[(ids.indexOf(style({ [field]: selected })[field]) + ids.length + step) % ids.length]!;
}
export function dressingRoom(look: Look, editable: boolean, titles?: TitleList) {
  const current = style(look);
  return `<div class="ccDressing"><div class="pDock"><canvas id="ccFigure" class="pauseActor" aria-label="Commander outfit"></canvas></div>
 ${pieces
   .map((field) => {
     const title = field === 'outfit' ? 'Outfit' : 'Headwear';
     const arrow = (step: number) =>
       editable
         ? `<button aria-label="${step === -1 ? 'Previous' : 'Next'} ${title.toLowerCase()}" type="button" data-dress="${field}" data-step="${step}"></button>`
         : '';
     return `<div class="ccChoice"><small>${title}</small>${arrow(-1)}<output data-piece="${field}">${options[field][current[field]]}</output>${arrow(1)}</div>`;
   })
   .join('')}${titlePicker(titles)}</div>`;
}
export const wardrobeStyle = `
#pause #ccCard.ccPersonal{width:min(94vw,56em)}
#pause .ccPersonal .ccCredential{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:.69em}
#pause .ccDressing{display:flex;flex-direction:column;background:var(--plate);border:1px solid var(--line);box-shadow:var(--raised)}
#pause .ccDressing .pDock{min-height:14.5em}
#pause .ccDressing .pauseActor{height:86%;bottom:12%}
#pause .ccChoice{display:flex;align-items:center;gap:.42em;padding:.42em .62em;border-top:1px solid #475c6e;box-shadow:0 -1px #060d17}
#pause .ccChoice small{min-width:6.4em;color:#afc4d4}
#pause .ccChoice output{flex:1;text-align:center;line-height:1.1;font:1.04em Space;color:#f5f2df}
#pause .ccChoice button{background:var(--plate);border-color:#4d687c;box-shadow:var(--raised);width:2.5em;height:2.4em;color:var(--ice)}
#pause .ccChoice button:after{content:'';width:.55em;height:.55em;transform:rotate(45deg);border-top:2px solid;border-right:2px solid;margin-right:.25em}
#pause .ccChoice [data-step="-1"]:after{transform:rotate(225deg);margin:0 0 0 .25em}
@media(max-height:540px) and (min-width:591px) and (min-aspect-ratio:5/4){
 #pause #ccCard.ccPersonal{font-size:clamp(10px,min(1.64vw,2.64dvh),14px);width:min(95vw,61em);max-height:96dvh}
 #pause #ccCard .ccDressing .pDock{min-height:10em}
 #pause #ccCard .ccPhoto{width:5em}
 #pause #ccCard .sfIdentity{padding:.25em 0}
 #pause #ccCard .sfPaper{gap:.48em;padding:.62em 1.12em}
 #pause #ccCard .sfTop{min-height:3.1em}
 #pause #ccCard blockquote{padding-top:.4em}
 #pause .ccCollection{padding:.4em .8em .6em}
 #pause .ccCollection>div:first-child{margin-bottom:.34em}
 #pause .ccChoice{padding:.21em .45em}
}
@media(max-width:590px),(max-aspect-ratio:4/5){
 #pause #ccCard.ccPersonal{width:min(95vw,35em);font-size:clamp(11.5px,3.05vw,16px);max-height:95dvh}
 #pause .ccPersonal .ccCredential{grid-template-columns:1fr}
 #pause .ccDressing{display:grid;grid-template-columns:32% 1fr;grid-template-rows:repeat(3,1fr)}
 #pause .ccDressing .pDock{grid-row:span 3;min-height:12.3em}
 #pause .ccDressing .pauseActor{max-width:100%;bottom:10%}
 #pause .ccChoice{display:grid;gap:.1em .3em;grid-template-columns:2.65em 1fr 2.65em;justify-items:center;padding:.25em .38em}
 #pause #ccCard .ccChoice small{grid-column:1/-1;text-align:center;font-size:.79em}
 #pause .ccChoice button{width:2.68em;height:2.68em}
 #pause .ccChoice output{font-size:1em}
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
 #pause #ccCard .ccChoice{padding:.15em .34em}
 #pause #ccCard .ccCollection{padding:.58em .8em .72em}
 #pause #ccCard .ccCollection>div:first-child{margin-bottom:.45em}
}
`;
