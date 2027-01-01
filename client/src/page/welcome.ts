import { kit } from '../platform/kitSurface.ts';
import { crest } from './menuText.ts';
import { surfaceInk } from './starfarerSurface.ts';

export const welcomeLetter = `<section class="arrivalLetter" role="dialog" aria-modal="true" aria-labelledby="arrivalTitle" aria-describedby="arrivalThanks arrivalNote arrivalTask arrivalReplay">
  <header>${crest}<span>Stargrim</span><i></i><small>Raum / Andromeda</small></header>
  <div class="arrivalBody">
    <h1 id="arrivalTitle">Welcome to Sol Court, Commander</h1>
    <p id="arrivalThanks">Thank you for playing Stargrim while it’s still in development.</p>
    <p id="arrivalNote">After Sol fell, survivors settled here on Raum. Now the Axis is turning people and wildlife into the Lattice.</p>
    <div id="arrivalTask">
      <div><h2>First Watch</h2><i></i><span>No purchase or flight required.</span></div>
      <ol>
        <li><b>Sol Court</b><span>Find the Cosmetic Shop at Sol Memorial. Visit your faction envoy.</span></li>
        <li><b>Your vessel</b><span>Fit gear and check Alloy costs for ordnance. Try the firing range.</span></li>
        <li><b>Galaxy map</b><span>Find a mission planet and check its landing sites in Intel.</span></li>
      </ol>
    </div>
  </div>
  <footer><span id="arrivalReplay">Replay in Settings under Gameplay.</span><button id="exploreCourt">Skip tutorial</button><button id="beginWatch">Start tutorial</button></footer>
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
.arrivalLetter header i,#arrivalTask i {flex:1;height:2px;background:var(--rail)}
.arrivalLetter header small {font:.78em DM,monospace;letter-spacing:.08em;color:${kit.muted}}
.arrivalBody {padding:1.4em 1.65em;overflow:auto;scrollbar-width:thin;overscroll-behavior:contain}
.arrivalBody h1 {text-transform:none;font:2.65em/.99 Barlow,sans-serif;color:${kit.text};letter-spacing:.005em;margin:0}
.arrivalBody p {font:inherit;color:#e3e9e9;margin:.8em 0}
.arrivalBody #arrivalNote {color:#bbccda}
#arrivalTask {margin-top:1.25em}
#arrivalTask>div {display:flex;align-items:center;gap:.8em}
#arrivalTask h2 {font:1.48em/1 Barlow,sans-serif;color:${kit.gold};margin:0}
#arrivalTask span,#arrivalReplay {font-size:max(12px,.86em);color:${kit.muted}}
#arrivalTask ol {
 display:grid;grid-template-columns:repeat(3,1fr);margin:.72em 0 0;padding:0;list-style:none;
 background:linear-gradient(108deg,${kit.socket.join(',')});box-shadow:var(--socket)
}
#arrivalTask li {padding:.85em 1em;line-height:1.28}
#arrivalTask li+li {border-left:1px solid ${kit.line}}
#arrivalTask b {display:flex;align-items:center;gap:.48em;font:1.26em/1.15 Barlow,sans-serif;margin-bottom:.22em}
#arrivalTask b:before {content:'';width:.14em;height:.68em;background:linear-gradient(${kit.slash.join(',')});transform:skewX(-11deg)}
#arrivalTask li span {display:block;color:#d2dee7;text-wrap:balance}
.arrivalLetter footer {justify-content:flex-end;border-top:1px solid #425568}
#arrivalReplay {margin-right:auto;text-wrap:balance}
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
 #arrivalTask {margin-top:.64em}
 #arrivalTask ol {margin-top:.48em}
 #arrivalTask li {padding:.55em .75em}
}
@container (max-height:350px) {
 .arrivalLetter header,.arrivalLetter footer {padding:.34em 1em}
 .arrivalBody {padding:.5em 1em}
 .arrivalBody h1 {font-size:2em}
 .arrivalBody p {margin:.32em 0}
 #arrivalTask {margin-top:.38em}
 #arrivalTask li {padding:.42em .6em}
}
@container (max-height:300px) {
 .arrivalLetter header {display:none}
 .arrivalBody {padding:.46em .75em;line-height:1.25}
 .arrivalBody h1 {font-size:1.86em}
 .arrivalBody p {margin:.2em 0}
 #arrivalTask ol {margin-top:.32em}
 #arrivalTask li {padding:.28em .5em}
}
@container (max-width:570px) {
 .arrivalLetter footer {gap:.6em;flex-wrap:wrap}
 .arrivalLetter button {padding-inline:.8em}
 #arrivalReplay {flex:1 0 7em}
}
@container (max-width:440px) {
 #arrivalTask ol {grid-template-columns:1fr}
 #arrivalTask li+li {border-left:none;border-top:1px solid ${kit.line}}
}
`;
