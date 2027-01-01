import { artAt } from '../platform/art.ts';

/** The commander's XP bar, as the pause menu and the vessel's console show it. */
export const commanderXpStyle = `
#pause .ccXP span{font:.92em var(--small);text-transform:uppercase;white-space:nowrap}
#pause .ccXP .sfProgress{gap:.14em;height:.52em}
#pause .ccXP .sfProgress .partial{background:linear-gradient(90deg,var(--xp) var(--partial),var(--unfilled) var(--partial))}
#pause .ccXP>div:first-child{display:flex;flex-wrap:wrap;row-gap:.25em}
#pause .ccXP b{font-size:.82em}
#pause .ccXP[data-state=pending] .sfProgress i:first-child{box-shadow:inset 2px 0 var(--xp)}
`;

// The profile shares the pause hangar, identity badge, segmented meter, buttons and paper credential.
/** How a mission went: won, its primary objective done but nobody out, or failed. */
export const missionResultStyle = `#pause .ccResult{display:inline-flex;align-items:center;gap:.48em;font:.86em var(--small);text-transform:uppercase;letter-spacing:.05em;color:var(--ice)}
#pause .ccResult:before{content:'';width:.54em;height:.54em;background:currentColor;transform:rotate(45deg);box-shadow:0 0 .52em currentColor}
#pause .ccResult.partial{color:var(--gold)}
#pause .ccResult.failed{color:#ff958a}
`;

export const commanderLook = `${commanderXpStyle}
/* The color stays with the title. Keep the affiliation and level legible in their own colors. */
#pause .ccRibbon,#pause .ccSlots b.ccRibbon,#pause .soBanner .soIdentity small.ccRibbon{
 display:inline-block;vertical-align:middle;width:fit-content;max-width:100%;padding:.13em .97em .13em .6em;
 background:linear-gradient(96deg,var(--cloth),color-mix(in srgb,var(--cloth) 57%,transparent) 78%,transparent);
 font:1.32em/1.1 var(--title);text-transform:none;letter-spacing:.014em;
 color:var(--ribbon);border-inline-start:.14em solid currentColor;
 clip-path:polygon(0 0,100% 0,calc(100% - .39em) 50%,100% 100%,0 100%);text-shadow:0 1px 2px #080c12
}
#pause .ccSlots b.ccRibbon,#pause .soBanner .soIdentity small.ccRibbon{font-size:1.1em}
#pause .ccProfile .ccXP{padding:.08em 1em .87em}
#pause .ccProfile .ccXP span{color:var(--gold)}
#pause #ccCard .sfPaper .ccXP{margin-bottom:.36em}
#pause .ccProfile .pHead:has(canvas){cursor:pointer}
#pause .ccProfile .pHead>.pSymbol{color:#829caf;height:2.1em}
#pause .ccProfile .pHead h2{font-size:2.25em;overflow-wrap:anywhere;white-space:normal}
#pause .ccProfile .sfOrigin{padding:1em 1.1em}
#pause .ccMini,#pause .ccPhoto{display:grid;place-items:center;width:4.16em;aspect-ratio:61/60;flex:none;filter:drop-shadow(0 .14em .12em #0006)}
#pause [data-command-face]{width:100%;height:100%}
#pause .ccProfile .pDock{height:auto;flex:1 1 auto;min-height:0}
#pause .ccProfile .pauseActor{height:82%;filter:drop-shadow(.12em .25em .12em #040b14bf)}
#pause .ccProfile .pDock button{box-shadow:var(--raised);border-color:var(--edge);background:linear-gradient(#244057f0,#0b1525ed);z-index:1}
#pause .ccProfile .pDock button:after{color:var(--ice)}
#pause .ccProfile .pDock button:active{box-shadow:var(--socket);transform:translateY(1px)}
#pause .ccSummary{display:flex;flex-direction:column;gap:.66em;background:none;padding:0;border:none}
#pause :is(.ccSummary,#ccCard,#ccLogCard) small{display:block;font:.86em/1.3 var(--small);letter-spacing:.075em;text-transform:uppercase;color:var(--muted)}
#pause .ccPlate{display:flex;flex-direction:column;min-height:0;flex:1}
#pause .ccSummary .pLine:has(.ccFunds){flex-wrap:wrap;row-gap:.32em}
#pause .ccSummary .pLine:has(#fundOpen){flex-wrap:wrap;row-gap:.35em}
#pause #fundOpen{min-height:34px;background:var(--plate);border-color:var(--edge);color:var(--ice);box-shadow:var(--raised);padding:.48em .8em;font:1em var(--label)}
#pause #fundOpen:active{box-shadow:var(--socket)}
@media(max-width:960px),(max-height:520px){
 #pause .ccSummary .pLine:has(#fundOpen)>h3{display:none}
 #pause #fundOpen{order:-1}
}
#pause #fundCard{width:min(95vw,56em)}
#pause .fundBody{display:grid;gap:.65em;padding:1em;background:var(--grain),#0b1726}
#pause .fundBody section{display:grid;grid-template-columns:10em 1fr;align-items:center;border-left:.2em solid var(--coin);background:var(--plate);box-shadow:var(--raised);padding:1em;gap:1em}
#pause .fundKind{display:flex;align-items:center;gap:.7em;color:var(--coin)}
#pause .fundKind svg{width:2.5em;flex:none}
#pause .fundKind h3{font:1.6em/1.1 var(--title);text-transform:uppercase}
#pause .fundKind b{font:1.08em/1.45 var(--reading);overflow-wrap:anywhere}
#pause .fundBody h4{font:1.45em/1.05 var(--title);letter-spacing:.025em;color:var(--text);text-transform:uppercase}
#pause .fundBody p{font:1em/1.43 var(--label);color:#cfdee8;letter-spacing:0;text-transform:none;margin:.38em 0 0}
#pause .fundBody p b{color:var(--gold)}
#pause .fundBody .fundRoute{margin:0;padding:.68em 1em;background:#091421;box-shadow:var(--socket)}
@media(max-height:460px),(max-width:680px){
 #pause #fundCard{font-size:12px}
 #pause .fundBody{padding:.6em;gap:.48em}
 #pause .fundBody section{padding:.7em;grid-template-columns:8em 1fr;gap:.55em}
 #pause .fundKind{gap:.35em}
 #pause .fundKind svg{width:1.65em}
 #pause .fundKind h3{font-size:1.4em}
}
#pause .ccFunds{display:flex;align-items:center;flex-wrap:wrap;gap:.26em 1em}
#pause .ccFunds>span{display:inline-flex;align-items:center;gap:.35em;white-space:nowrap;font-family:var(--label);text-transform:none}
#pause .fundRoute [data-writs] svg{width:1.18em;vertical-align:middle}
#pause .ccFunds svg{width:1.38em;flex:none}
#pause .fundRoute [data-writs] b,#pause .ccFunds b{color:var(--text);font:1.13em var(--reading);letter-spacing:0}
#pause .ccBanner{position:relative;container-type:size;isolation:isolate;display:flex;align-items:center;gap:1.3em;flex:1;padding:1em 1.6em;min-height:5.2em;overflow:hidden;background:#0b1421;border-bottom:1px solid #4e6274}
#pause .ccBanner:before,#pause .ccBanner:after{content:'';position:absolute;inset:0;z-index:-1}
#pause .ccBanner:before{inset:50% 0 auto auto;width:max(100%,400cqh);aspect-ratio:4;transform:translateY(-50%);background:url(${artAt('pause/backdrops')}) 14.28571% var(--sky) / 800% 1000%;image-rendering:pixelated}
#pause .ccBanner:after{background:linear-gradient(86deg,#071223ed,#091427af 50%,transparent 82%),var(--grain);box-shadow:var(--socket),inset 0 -1em 3em #060f1e75}
#pause .ccBanner .ccMark{display:grid;place-items:center;width:6.6em;aspect-ratio:1;flex:none;filter:drop-shadow(.12em .31em .16em #060911)}
#pause .ccMark svg{width:100%}
#pause .ccMark .pSymbol{height:70%;color:var(--gold)}
#pause .ccBanner h2{font-size:2.75em;line-height:1.07;margin-top:.11em;color:#fff6e4;white-space:normal;text-shadow:0 .07em .06em #020813}
#pause .ccBanner small{font-size:.96em;letter-spacing:.11em;color:var(--gold)}
#pause .ccMetrics{display:grid;grid-template-columns:repeat(4,1fr);padding:1em .2em;background:var(--grain),var(--plate);border-bottom:1px solid #060f18}
#pause .ccMetrics>div{text-align:center;box-shadow:1px 0 0 #8eb6d52e;border-right:1px solid #040d18}
#pause .ccMetrics>div:last-child{border:0;box-shadow:none}
#pause .ccMetrics b{display:block;font:1.72em/1.1 var(--small);margin-top:.25em}
#pause .ccBerths{padding:.91em 1.18em 1.18em}
#pause .ccBerths>div:first-child{display:flex;justify-content:space-between;align-items:center}
#pause .ccBerths b{font:1em/1.18 var(--small);color:var(--gold)}
#pause .ccBerths .sfProgress{height:.65em;display:flex;gap:.26em;margin-top:.5em;transform:skewX(-12deg)}
#pause .ccLatest{padding:.92em 1.18em;display:flex;align-items:center;justify-content:space-between;gap:.68em}
#pause .ccLatest:has(button){cursor:pointer}
#pause .ccLatest>div>div,#pause .ccEvent{display:flex;align-items:center;flex-wrap:wrap;gap:.4em 1.05em}
#pause .ccLatest h3,#pause .ccEvent h3{font-size:1.72em;color:var(--text);text-shadow:0 .08em .08em #0009;overflow-wrap:anywhere}
#pause .ccLatest p,#pause .ccReport p{font-size:1em;color:#c6d6de;margin-top:.28em;overflow-wrap:anywhere}
${missionResultStyle}#pause #ccLogOpen{flex:none}
#pause #ccLogOpen svg{width:1.23em;flex:none}
#pause .ccMission{padding:1.2em;display:flex;gap:1em;align-items:center;justify-content:space-between}
#pause .ccMission h3{margin-top:.24em}
#pause #ccCard{width:min(95vw,32em)}
#pause .ccCredential{padding:.69em;background:linear-gradient(120deg,#293c4f,#141e2e)}
#pause #ccCard .sfPaper small{color:#425360}
#pause #ccCard .ccPhoto{width:7.48em}
#pause #ccCard .sfIdentity{padding:.78em 0}
#pause #ccCard .sfName h2{font-size:2.44em}
#pause #ccCard .sfName .ccRibbon{background:linear-gradient(98deg,var(--cloth),#162435)}
#pause #ccCard blockquote{color:#243848;font:1em/1.45 Space,sans-serif;margin:0;border-top:1px solid #58637680;padding:.92em 0 .14em;line-height:1.45}
#pause #ccLogCard{width:min(95vw,45em);max-height:84dvh}
#pause :is(#ccLogTitle,#fundTitle) svg{color:var(--gold);width:.98em}
#pause .ccArchive{display:grid;gap:.72em;padding:.75em}
#pause .ccReport{padding:.95em 1.24em}
#pause .ccEvent .ccResult{margin-left:auto}
#pause .ccEvent small{color:var(--gold);font-size:1em}
#pause .ccUnit{display:grid;grid-template-columns:1.35fr 1fr .6fr .72fr;gap:.36em;text-align:right;font:1em var(--small);padding:.48em .68em;overflow-wrap:anywhere;align-items:center}
#pause .ccUnit b{font:1em Space;text-align:left}
#pause .ccUnit+.ccUnit span:nth-child(2){text-transform:capitalize}
#pause .ccReport p+.ccUnit{font:.81em var(--small);text-transform:uppercase;color:var(--muted);margin-top:.86em;background:#071421;box-shadow:var(--socket)}
#pause .ccReport p+.ccUnit b{font:inherit}
#pause .ccUnit+.ccUnit{border-bottom:1px solid var(--line)}
#pause .ccPay{font:.9em var(--small);color:var(--gold);text-align:right;margin-top:.75em}
@media(hover:hover){
 #pause :is(.ccProfile,.ccLatest) button:hover,#pause .ccLatest:hover #ccLogOpen{border-color:#84e2d2;color:#defff9}
}
@media(max-height:540px) and (min-width:561px){
 #pause .ccSummary{gap:.45em}
 #pause .ccProfile .ccXP{padding:.0em .9em .55em;gap:.32em}
 #pause .ccProfile .sfOrigin,#pause .ccLatest{padding:.62em .87em}
 #pause .ccBanner{gap:.94em;padding:.45em .96em;min-height:5em}
 #pause .ccBanner h2{font-size:2.34em}
 #pause .ccBanner .ccMark{width:5.42em}
 #pause .ccMetrics{padding:.6em 0}
 #pause .ccMetrics b{font-size:1.45em;margin-top:.17em}
 #pause .ccBerths{padding:.64em .96em .75em}
 #pause .ccLatest h3{font-size:1.5em}
 #pause #ccLogCard{max-height:94dvh}
}
@media(max-width:780px){
 #pause nav:has(#pauseTab0):has(#pauseTab2) .pTab .pSymbol{display:none}
 #pause .ccSummary .ccFunds{font-size:.87em}
}
@media(max-width:560px),(max-aspect-ratio:1/1){
 #pause #pauseView1{display:flex;flex-direction:column}
 #pause .ccProfile{min-height:22.5em;flex:1 0 22.5em}
 #pause .ccProfile .ccXP{padding:0 .94em .73em}
 #pause .ccSummary{flex:0 0 27em;gap:.58em}
 #pause .ccBanner{padding:.65em 1em;gap:.82em}
 #pause .ccBanner:after{background:linear-gradient(85deg,#071223ed,#091427a8 55%,transparent 93%),var(--grain);box-shadow:var(--socket)}
 #pause .ccBanner .ccMark{width:5.46em}
 #pause .ccBanner h2{font-size:2.13em}
 #pause .ccMetrics{padding:.75em 0}
 #pause .ccMetrics small{font-size:.77em;letter-spacing:.02em}
 #pause .ccMetrics b{font-size:1.45em}
 #pause .ccProfile .sfOrigin,#pause .ccLatest{padding:.8em}
 #pause .ccBerths{padding:.76em .92em .88em}
 #pause .ccLatest h3{font-size:1.52em}
 #pause #ccLogOpen{padding-inline:.65em}
}
@media(min-width:561px) and (max-aspect-ratio:1/1){
 #pause .ccProfile{min-height:20em;flex-basis:20em}
 #pause .ccSummary{flex-basis:25em}
 #pause .ccProfile .pHead{padding-block:.48em}
 #pause .ccProfile .sfOrigin{padding-block:.65em}
}
@media(max-width:560px){
 #pause nav:has(#pauseTab0):has(#pauseTab2) .pTab{font-size:clamp(11px,3.4vw,15px);height:3em}
 #pause nav:has(#pauseTab0):has(#pauseTab2) #pauseTab1,#pause nav:has(#pauseTab0):has(#pauseTab2) #pauseTab0{flex:1.32}
 #pause .ccSummary .pLine h3{font-size:1.38em}
 #pause .ccFunds svg{display:none}
 #pause .ccSummary .ccFunds{gap:.32em .8em;font-size:.83em}
 #pause .ccUnit{font-size:.92em;padding:.5em .1em}
 #pause .ccReport{padding:.88em}
 #pause .ccProfile .pHead{padding:.64em .84em}
 #pause .ccLatest .ccResult{font-size:.75em}
}
@media(max-height:350px) and (min-width:561px){
 #pause .ccMetrics{padding:.36em 0}
 #pause .ccBerths{padding:.4em .84em .56em}
 #pause .ccBanner .ccMark{width:4.5em}
 #pause .ccLatest{padding:.46em .72em}
}
`;

export const evidenceLook = `
#pause #evOpen{min-height:2.19em;font-size:1em}
#pause #evOpen svg,#pause #evTitle svg{width:1.12em;flex:none}
#pause :is(#evOpen,#tiOpen) b{font:1em var(--small);color:var(--text)}
#pause #evTitle svg{color:var(--gold)}
#pause #evCard .sfWing{position:static;transform:none;flex:1;max-width:25%;margin-inline:1em}
#pause #evCard{width:min(94vw,57em)}
#pause .evBody{background:var(--grain),#08111c;padding:1em}
#pause .evBlank{font:1.1em/1.5 Space;padding:1em;text-align:center;color:var(--text)}
#pause .evTools{display:flex;flex-wrap:wrap;gap:.51em;align-items:center}
#pause .evTools button{font:1em Space;min-height:2.64em;padding:.44em 1em}
#pause .evTools button[aria-pressed=true]{color:var(--gold);border-color:var(--gold);box-shadow:inset 0 -.19em var(--gold),var(--socket)}
#pause .evTools button:disabled{opacity:.52}
#pause .evTools [data-ev=browse]{border-color:#568888;color:var(--ice)}
#pause .evIndex{position:relative;display:grid;list-style:none;padding:0 .2em 0 0;gap:.45em;margin:.85em 0 0;max-height:54dvh;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
#pause .evIndex li{min-width:0}
#pause .evIndex button{display:grid;grid-template-columns:1fr auto;width:100%;text-align:left;align-items:baseline;justify-items:start;gap:.4em 1em;padding:.78em .92em;background:var(--grain),#142334;overflow-wrap:anywhere;white-space:normal;text-transform:none}
#pause .evIndex button[aria-current=true]{background:var(--grain),#233543;box-shadow:inset .26em 0 var(--ice)}
#pause .evIndex strong{font:600 1.08em/1.23 Space;color:var(--ice)}
#pause .evIndex small{color:var(--gold)}
#pause .evIndex span{grid-column:1/-1;font:1.07em/1.35 Space;color:var(--text)}
#pause .evFoot{justify-content:flex-end}
#pause .evFoot small{margin-right:auto}
#pause .evFoot span{font:1em var(--small);padding:0 .32em}
#pause .evPage{display:flex;flex-direction:column;gap:.48em;margin:.9em 0;overflow-wrap:anywhere}
#pause .evPage .ccEvent small{color:var(--gold);font:1em var(--small)}
#pause .evPage h3{color:var(--text);font-size:1.93em;line-height:1.1}
#pause .evPage p{font:1.21em/1.48 Space;color:var(--text);padding:.24em 0 .96em;max-width:54ch;white-space:pre-line}
#pause .evPlace{margin-top:auto;border-top:1px solid var(--line);padding-top:.75em;display:grid;gap:.28em}
#pause .evPlace strong{font:1.05em/1.24 Space;color:var(--ice)}
@media(pointer:coarse){#pause :is(#evOpen,#evClose,.evTools button,.evFoot button){min-height:44px}}
@media(max-height:530px){
 #pause .evBody{padding:.65em}
 #pause .evPage{padding:.72em .98em;gap:.25em;margin:.65em 0}
 #pause .evPage h3{font-size:1.56em}
 #pause .evPage p{font-size:1.14em;padding:0 0 .35em}
 #pause .evPlace{padding-top:.37em}
 #pause .evTools button{padding:.3em .71em;min-height:2.85em}
}
@media(max-width:590px){
 #pause #evCard .sfTop{gap:.6em;padding-inline:1em}
 #pause #evCard #evTitle{font-size:min(2em,4.3vw);min-width:0;white-space:normal;line-height:1.08}
 #pause #evCard .sfWing{display:none}
 #pause #evCard #evClose{flex:none;min-height:3.25em}
 #pause .evIndex button{grid-template-columns:1fr}
 #pause .evIndex{max-height:50dvh}
 #pause .evTools button{padding:.4em .63em}
 #pause .evFoot small{flex-basis:100%}
 #pause .evTools{gap:.46em}
 #pause .evFoot{justify-content:space-between}
}
`;
