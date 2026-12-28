import { kit } from '../platform/kitSurface.ts';
import { crest } from './menuText.ts';
import { surfaceInk } from './starfarerSurface.ts';

export const welcomeLetter = `<section class="arrivalLetter" role="dialog" aria-modal="true" aria-labelledby="arrivalTitle" aria-describedby="arrivalThanks arrivalNote arrivalTask">
  <header>${crest}<span>Stargrim</span><i></i><small>Raum / Andromeda</small></header>
  <div class="arrivalBody">
    <h1 id="arrivalTitle">Welcome to Sol Court</h1>
    <p id="arrivalThanks">Thank you for playing Stargrim while it’s still in development.</p>
    <p id="arrivalNote">After Sol fell, survivors settled here on Raum. Now the Axis is turning people and wildlife into the Lattice.</p>
    <div id="arrivalTask"><b>First Watch</b><span>Visit the Market and meet your faction’s envoy before you board.</span></div>
  </div>
  <footer><button id="exploreCourt">Skip tutorial</button><button id="beginWatch">Start tutorial</button></footer>
</section>`;

export const welcomeStyle = `
#panel.view-welcome {
  ${surfaceInk}
  padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));
  background:radial-gradient(ellipse at 50% 44%,#08121b26 15%,#040b15b8);
}
.arrivalLetter {
  width:min(100%,44em);max-height:100%;display:flex;flex-direction:column;
  font:clamp(13px,min(1.6cqw,2.78cqh),26px)/1.4 Space,sans-serif;
  color:${kit.text};background:var(--grain),linear-gradient(117deg,#142638fa,#0b1726fb 68%);
  border:1px solid;border-color:var(--edge);box-shadow:var(--raised),0 1.2em 4em #01050db0;
}
.arrivalLetter header,.arrivalLetter footer {display:flex;align-items:center;gap:1em;padding:.8em 1.65em;flex:none;background:var(--plate)}
.arrivalLetter header {border-bottom:1px solid #060e1c;color:${kit.gold};text-transform:uppercase;letter-spacing:.14em}
.arrivalLetter .crest {width:2em;height:1.55em}
.arrivalLetter header i {flex:1;height:2px;background:var(--rail)}
.arrivalLetter header small {font:.78em DM,monospace;letter-spacing:.08em;color:${kit.muted}}
.arrivalBody {padding:1.4em 1.65em;overflow:auto;scrollbar-width:thin}
.arrivalBody h1 {text-transform:none;font:2.95em/.99 Barlow,sans-serif;color:${kit.text};letter-spacing:.005em}
.arrivalBody p {font:inherit;color:#e3e9e9;margin:.8em 0}
.arrivalBody #arrivalNote {color:#bbccda}
#arrivalTask {border-left:.2em solid ${kit.gold};background:#0a1522;box-shadow:var(--socket);padding:.72em 1em;margin-top:1.12em}
#arrivalTask b {display:block;text-transform:uppercase;letter-spacing:.08em;color:${kit.gold};font:.84em DM,monospace;margin-bottom:.22em}
#arrivalTask span {font-size:.94em}
.arrivalLetter footer {flex-wrap:wrap;justify-content:flex-end;border-top:1px solid #425568}
.arrivalLetter button {min-height:max(44px,2.95em);font:.91em Space,sans-serif;letter-spacing:.03em;padding:.5em 1.3em;white-space:nowrap;
 background:var(--plate);box-shadow:var(--raised);border:1px solid;border-color:var(--edge)}
.arrivalLetter #beginWatch {background:linear-gradient(${kit.action.join(',')});color:${kit.actionText};border-color:${kit.actionEdge.join(' ')}}
.arrivalLetter button:is(:hover,:focus-visible),[data-pad] .arrivalLetter button:focus {outline:2px solid ${kit.ice};outline-offset:2px;filter:brightness(1.15)}
.arrivalLetter button:active {box-shadow:var(--socket)}
@container (max-height:460px) {
 .arrivalLetter header,.arrivalLetter footer {padding:.48em 1.25em}
 .arrivalBody {padding:.85em 1.25em}
 .arrivalBody h1 {font-size:2.42em}
 .arrivalBody p {margin:.5em 0}
 #arrivalTask {padding:.52em .8em;margin-top:.64em}
}
@container (max-height:300px) {
 .arrivalLetter header,.arrivalLetter footer {padding:.28em 1em}
 .arrivalBody {padding:.42em 1em}
 .arrivalBody h1 {font-size:2em;margin-bottom:.22em}
 .arrivalBody p {margin:.32em 0}
 #arrivalTask {padding:.28em .65em;margin-top:.38em}
}
`;
