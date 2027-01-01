import { kit } from '../platform/kitSurface.ts';
import { surfaceInk } from './starfarerSurface.ts';

// Only the roster and the open section scroll. Storage and Leave stay in reach, even on a short screen.
export const stationStyle = `
#envoy[data-console]{
 ${surfaceInk}
 --inset:clamp(10px,2.1vw,3em);--gutter:clamp(8px,1.4vw,1.5em);
 display:grid;grid-template: auto minmax(0,1fr)/minmax(0,1fr);
 font-size:clamp(12px,min(1.25vw,1.9dvh),26px);
 padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
 background:var(--grain),radial-gradient(ellipse at 10% -10%,#233747,transparent 54%),linear-gradient(135deg,#0c1825f9,#07101bfa 74%,#122335f8)}
#envoy[data-console]>.evBanner{margin:0;padding:.82em var(--inset);gap:1em;background:var(--grain),linear-gradient(115deg,${kit.header[0]},${kit.header[1]} 45%,${kit.header[2]});border-top:0}
#envoy[data-console] .evFlag{width:4.25em}
#envoy[data-console] .evOffice{max-width:29%}
#envoy[data-console] .evOffice h2{font-size:2.6em;margin:0}
#envoy[data-console] .evOffice .evLabel{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#envoy[data-console] #evExit{position:static;margin-left:auto;min-height:max(36px,2.65em);font:1em var(--label)}
#envoy[data-console] #evBoard{display:grid;grid-template:minmax(0,1fr)/minmax(0,26%) minmax(0,1fr);min-height:0;
 gap:var(--gutter);padding:var(--gutter) var(--inset);width:min(100%,112em);margin-inline:auto}
#envoy .cnWallet{position:absolute;top:env(safe-area-inset-top);height:5.9em;right:calc(var(--inset) + 9em + env(safe-area-inset-right));width:57%;display:flex;align-items:center;justify-content:flex-end;gap:1.65em}
#envoy .cnWallet .evManifest{gap:.92em;padding:0;flex-wrap:nowrap;font-size:1em}
#envoy .cnWallet .evFunds{gap:.35em}
#envoy .cnWallet .ccXP{width:21em;min-width:0;padding:0}
#envoy #cnRecords>.ccXP{display:none}
#envoy #cgOpen kbd{font:.85em var(--reading);border:1px solid #76afa9;padding:.13em .42em;border-radius:.2em}
@media(max-width:940px),(pointer:coarse){#envoy #cgOpen kbd{display:none}}
#envoy .cnRoster,#envoy .cnStation{display:flex;min-height:0;flex-direction:column;background:linear-gradient(145deg,#182e40a8,#0b1521b8);box-shadow:var(--raised);border:1px solid;border-color:var(--edge)}
#envoy .cnRoster{padding:0 .95em .95em}
#envoy[data-console] .cnRoster .evRail{gap:.6em;padding:.95em 0}
#envoy .cnRoster .evRail div{font-size:.9em;letter-spacing:0}
#envoy[data-console] .cnRoster .evStrip{display:flex;flex-direction:column;gap:.55em;min-height:0;overflow:auto;padding:4px;margin:-4px;overscroll-behavior:contain}
#envoy .cnRoster button.evTile{flex-direction:row;flex:none;justify-content:start;gap:.9em;text-align:left;height:5.18em;padding:.24em .6em .24em .25em}
#envoy .cnRoster .evTile canvas{height:100%;width:auto;flex:none;background:#091521;object-fit:contain}
#envoy .cnRoster .evTile span{display:block}
#envoy .cnRoster .evTile .cnHurt{right:.5em;top:.5em}
#envoy .cnRoster .evTile b{font:1.54em/1.1 var(--title);padding:0 0 .15em}
#envoy .cnRoster .evTile small{display:block;font:1em var(--label);color:var(--muted)}
#envoy .cnRoster .evTile[aria-pressed=true]{background:linear-gradient(115deg,${kit.slot[0]},${kit.slot[1]});color:var(--gold);border-left:4px solid var(--gold);box-shadow:var(--raised)}
#envoy .cnRoster button:focus-visible,#envoy .cnStation button:focus-visible{outline:2px solid #fff;outline-offset:-3px}
#envoy .cnTools{flex:none;display:grid;gap:.55em;padding-top:1em;margin-top:auto}
#envoy .cnTools button{min-height:max(36px,3.3em);font:1.14em var(--label);background:var(--plate);box-shadow:var(--raised)}
#envoy #cnWorkshop{margin-bottom:0;padding:.48em .32em}
#envoy #cgOpen{background:linear-gradient(115deg,${kit.action[0]},${kit.action[1]});border-color:${kit.actionEdge.join(' ')};color:${kit.actionText}}
#envoy[data-console] .cnStation .evName{flex:none;gap:1em;padding:1em 1.35em;min-height:5em}
#envoy[data-console] .cnStation .evName h3{font-size:2.45em}
#envoy .cnStation nav{display:grid;grid-auto-columns:1fr;grid-auto-flow:column;padding:0;background:linear-gradient(${kit.nav.join(',')});border-block:1px solid #030811;box-shadow:0 1px #415466;flex:none}
#envoy .cnStation nav button{background:transparent;border:none;border-right:1px solid #3a5165;font:1.13em var(--label);min-height:max(36px,2.8em);color:#c7d9e5}
#envoy .cnStation nav button[aria-pressed=true]{background:linear-gradient(${kit.tab.join(',')});color:${kit.tabText};box-shadow:inset 0 -3px ${kit.underline}}
#envoy .cnSection{padding:.6em 1.35em 1.25em;overflow:auto;overscroll-behavior:contain;min-height:0}
#envoy .cnSection>.evRail:first-child>h3{font-size:1.45em}
#envoy #cnPack{min-height:max(34px,2.7em);padding:0 .94em;gap:.8em;color:var(--ice);background:#0b1c29;border-color:#517c86;font:1em var(--label)}
#envoy #cnPack b{font:1em var(--reading)}
#envoy .cnStation .cnWorn{grid-template-columns:repeat(2,minmax(0,1fr))}
#envoy .cnStation .cnGear{min-height:6.65em;gap:1.15em;padding:.7em .95em}
#envoy .cnStation .cnGear>i{width:31%;height:4.4em}
#envoy .cnStation .cnGear>i svg{width:100%;height:100%}
#envoy .cnStation .cnGear b{font-size:1.56em}
#envoy .cnStation .cnGear small:first-child{text-transform:uppercase;letter-spacing:.045em}
#envoy .cnStation .cnGear[data-vacant]{background:#0b1723;box-shadow:var(--socket)}
#envoy .cnStation .cnGear[data-vacant] i{font:1.75em/1 var(--reading);height:2.45em}
#envoy .cnStation .cnStore[aria-pressed=true] b:before{content:'✓ ';color:var(--gold)}
#envoy .cnStation .cnIssue{margin-top:1.2em}
#envoy .cnSupplies .cnStore small{display:block;color:var(--muted);font-size:.83em}
#envoy .cnSupplies .cnStores{grid-template-columns:repeat(auto-fit,minmax(min(13em,100%),1fr))}
@media(min-width:861px){
 #envoy .cnSupplies[data-single]{display:grid;grid-template-columns:2fr 1fr;gap:1em}
 #envoy .cnSupplies[data-single] .cnStores{grid-template-columns:repeat(2,minmax(0,1fr))}
 #envoy .cnSupplies[data-single] .cnStore:only-child{grid-column:1/-1}
}
#envoy .cnStation .cnStore:not(.cnGear){min-height:4.6em}
#envoy[data-console]>.evBanner~#evNotice:not(:empty){z-index:5;left:50%;top:1em;right:auto;transform:translateX(-50%);max-width:58%;font:1em var(--label)}
#envoy .cnStation .mkStrip{max-height:22em;overflow:auto;padding:4px;overscroll-behavior:contain}
@media(min-width:901px) and (min-height:591px) and (max-height:800px){
 #envoy .cnStation .cnGear{min-height:6.1em;padding-block:.48em}
 #envoy .cnStation .cnIssue{margin-top:.9em}
 #envoy .cnRoster button.evTile{height:4.55em}
 #envoy[data-console] .cnRoster .evRail{padding-block:.74em}
}
@media (max-width:1150px),(max-height:590px){
 #envoy .cnWallet{width:auto}
 #envoy .cnWallet .ccXP{display:none}
 #envoy #cnRecords>.ccXP{display:block;margin:.6em 0 1.4em}
 #envoy .cnRoster .evRail div{font-size:.86em}
 #envoy .cnStation .cnGear{gap:.65em;min-height:5.6em;padding:.55em}
 #envoy .cnStation .cnGear>i{height:3.8em}
 #envoy .cnStation .cnGear b{font-size:1.37em}
 #envoy .cnStation .cnStore:not(.cnGear){min-height:3.8em}
}
@media(max-height:520px),(max-width:900px){
 #envoy[data-console]{--inset:1em;--gutter:.65em}
 #envoy[data-console]>.evBanner{padding:.35em var(--inset);gap:.65em}
 #envoy[data-console] .evFlag{width:3em}
 #envoy[data-console] .evOffice h2{font-size:1.94em}
 #envoy .cnWallet{height:3.8em}
 #envoy .cnWallet .evManifest{gap:.7em}
 #envoy .cnRoster{padding:0 .52em .6em}
 #envoy .cnRoster .evRail h3{font-size:1.42em}
 #envoy[data-console] .cnRoster .evRail{padding:.58em 0}
 #envoy .cnRoster button.evTile{height:4.05em;gap:.5em}
 #envoy .cnRoster .evTile b{font-size:1.25em}
 #envoy .cnRoster .evTile small{font-size:.94em}
 #envoy .cnTools{padding-top:.65em;gap:.4em}
 #envoy .cnTools button{font-size:1em;gap:.55em;min-height:36px}
 #envoy[data-console] .cnStation .evName{padding:.49em .72em;min-height:0;gap:.62em;margin:0}
 #envoy[data-console] .cnStation .evName h3{font-size:1.8em}
 #envoy .cnStation .evName strong{font-size:1.08em}
 #envoy .cnSection{padding:.35em .7em 1em}
 #envoy .cnStation nav button{font-size:1em}
 #envoy .cnStation .cnGear{gap:.6em}
 #envoy .cnStation .cnGear>i{width:26%}
 #envoy .cnStation .cnGear small{letter-spacing:0;font-size:.93em}
 #envoy .cnStation .cnGear b{font-size:1.28em}
 #envoy .cnStation .cnDrills{grid-template-columns:repeat(2,minmax(0,1fr))}
 #envoy[data-console] .mkStrip{grid-template-columns:repeat(3,minmax(0,1fr))}
 #envoy[data-console] .mkTile small{font-size:.95em}
}
@media(max-width:770px){
 #envoy .cnRoster .evRail div{font-size:0;gap:0}
 #envoy .cnRoster .evRail div b{font-size:11px}
 #envoy .cnTools svg{display:none}
 #envoy .cnWallet .evFunds{font-size:0;gap:0}
 #envoy .cnWallet .evFunds :is(svg,b){font-size:12px;margin-left:4px}
 #envoy .cnStation .cnSupplies .cnStores{grid-template-columns:repeat(auto-fit,minmax(min(14em,100%),1fr))}
 #envoy[data-console] .cnStation .evName{flex-wrap:wrap}
 #envoy .cnStation .evName small{display:none}
 #envoy .cnRoster .evTile small{font-size:.92em}
 #envoy .cnStation .cnStore{gap:.5em;padding-inline:.5em}
}
@media(orientation:portrait){
 #stage:has(#envoy[data-console]){width:100vw;height:100vh;height:100dvh}
 #stage:has(#envoy[data-console])>canvas{height:56.25vw}
}
@media(max-width:610px){
 #envoy .cnStation .cnWorn,#envoy .cnStation .cnSupplies .cnStores{grid-template-columns:1fr}
 #envoy[data-console] #evExit{min-height:34px;padding:0 .55em}
 #envoy .cnStation .evName strong{display:none}
 #envoy .cnStation nav button{font-size:.95em}
 #envoy .cnStation .cnGear>i{width:32%}
 #envoy[data-console] .mkStrip{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:610px) and (orientation:landscape){
 #envoy .cnWallet{right:7em;width:auto}
 #envoy[data-console] .evOffice .evLabel,#envoy[data-console] .evFlag{display:none}
 #envoy .cnRoster .evRail div,#envoy .cnRoster .evTile canvas{display:none}
}
@media(max-width:610px) and (orientation:portrait){
 #envoy[data-console]{--inset:.65em}
 #envoy[data-console] .evOffice{max-width:55%}
 #envoy[data-console]>.evBanner{padding-bottom:2.85em}
 #envoy .cnWallet{top:calc(env(safe-area-inset-top) + 3.65em);left:var(--inset);right:var(--inset);height:2.5em;width:auto}
 #envoy .cnWallet .evManifest{width:100%;flex-wrap:nowrap;gap:.35em}
 #envoy .cnWallet .evFunds{font-size:.91em;gap:.24em}
 #envoy .cnWallet .evFunds :is(svg,b){margin:0}
 #envoy[data-console] #evBoard{grid-template:auto minmax(0,1fr)/minmax(0,1fr)}
 #envoy[data-console] .cnRoster .evRail{padding:.4em 0}
 #envoy .cnRoster .evRail div{display:flex;font-size:.87em;gap:.45em}
 #envoy[data-console] .cnRoster .evStrip{flex-direction:row}
 #envoy .cnRoster button.evTile{width:max(9em,31%)}
 #envoy .cnRoster .evTile canvas{display:block}
 #envoy .cnTools{grid-template-columns:1fr 1fr}
 #envoy .cnTools button{min-height:42px}
 #envoy .cnTools svg{display:block}
 #envoy .cnStation .evName strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 #envoy .cnStation .cnGear{min-height:5.15em}
 #envoy .cnStation .cnWorn{gap:.48em}
 #envoy .cnStation .cnDrills{grid-template-columns:1fr}
}
@media(max-width:365px){
 #envoy .cnTools svg{display:none}
 #envoy .cnWallet .evFunds{font-size:0}
 #envoy #cnPack{padding-inline:.38em;gap:.48em}
}
`;
