// The deployment screens' own layout. The plates, tabs, cards, docks and buttons are the pause menu's and the commander
// screen's (`client/src/page`), and the colors are the kit's.
import { pauseStyle } from '../../client/src/page/pauseStyle.ts';
import { commanderScreenStyle } from '../../client/src/page/commanderScreenStyle.ts';
import { kit } from '../../client/src/platform/kitSurface.ts';

const chosen = `border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold);color:var(--gold);background:linear-gradient(112deg,${kit.slot[0]},${kit.slot[1]})`;

export const deployStyle = `${pauseStyle}${commanderScreenStyle}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
button{cursor:pointer}
.dpLoud{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#pause.dpScreen{width:100%;height:100%;max-height:none;margin:0;padding:0;clip-path:none;background:#04101a}
#pause.dpScreen:before{display:none}
#pause .dpChart{position:absolute;inset:0;width:100%;height:100%;z-index:-2;image-rendering:auto}
#pause.dpScreen:not([data-screen=planet]):after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(#040a15c4,#040a158f)}
#pause.dpScreen header{clip-path:none;border-bottom:1px solid #4a6176}
#pause .dpWhere{margin-right:auto;font:1em var(--small);color:var(--ice);text-transform:uppercase;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pause.cmScreen.dpScreen h1{margin-right:0}
#pause.dpScreen nav{background:#0a1522e8;overflow-x:auto;scrollbar-width:none}
#pause.dpScreen .pTab{flex:1 0 auto;padding-inline:.55em}
#pause .pTab b{font:.6em var(--small);color:inherit;opacity:.75}
#pause .dpBody{display:grid;gap:var(--g);padding:var(--g);flex:1;min-height:0}
#pause .dpFresh{animation:dpRise .3s ease-out}
@keyframes dpRise{from{opacity:0;transform:translateY(.6em)}}
#pause[data-reduced-motion] :is(.dpFresh,.dpBeam){animation:none;transition:none}
#pause .dpBody h4{color:var(--gold)}
#pause .dpBody .pLine{margin:.2em 0 .6em}

#pause .dpPlanet{grid-template-columns:minmax(0,21em) minmax(0,1fr) minmax(0,23em)}
#pause .dpPlanet>article{background:linear-gradient(106deg,#18293bed,#101b2aed);align-self:start;max-height:100%;overflow:auto}
#pause .dpWorld p{padding:.9em var(--p)}
#pause .dpPlanets{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.42em;padding:.7em 2.6em;position:relative}
#pause .dpPlanets kbd{position:absolute;top:50%;left:.5em;transform:translateY(-50%)}
#pause .dpPlanets kbd:last-child{left:auto;right:.5em}
#pause .dpPlanets [aria-pressed=true]{${chosen}}
#pause .dpLand{position:relative;aspect-ratio:16/9;background:#0b1828;overflow:hidden;border-block:1px solid var(--line);flex:none}
#pause .dpLand>small{position:absolute;left:0;bottom:0;padding:.4em .8em;background:#071320e0;font:.9em var(--small)}
::slotted(canvas){position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#pause .dpWait{position:absolute;inset:0;display:grid;place-items:center;background:#0b1828;font:1em var(--small);color:var(--muted)}
#pause .dpSky{position:relative;touch-action:none;cursor:grab;min-height:0}
#pause .dpSky:active{cursor:grabbing}
#pause .dpHard{position:absolute;bottom:0;left:50%;transform:translateX(-50%);width:min(100%,27em);display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:.3em .7em;text-align:center;cursor:default}
#pause .dpHard h3{font-size:2.1em;margin-top:.1em}
#pause .dpHard>div{padding:.5em;background:linear-gradient(90deg,transparent,#071320e8 18% 82%,transparent)}
#pause .dpHard p{grid-column:1/-1;font:.95em/1.3 var(--small);text-shadow:0 1px 4px #000}
#pause .dpPips{display:flex;justify-content:center;gap:.3em;margin-top:.45em}
#pause .dpPips i{width:1.5em;height:.42em;transform:skewX(-14deg);background:#344456}
#pause .dpPips i.on{background:var(--gold)}
#pause .dpArrow{width:max(2.6em,40px);height:max(3em,44px)}
#pause .dpArrow:after{content:'';width:.7em;height:.7em;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:.25em}
#pause .dpArrow[data-do='hard:-1']:after{transform:rotate(-135deg);margin:0 0 0 .25em}
#pause .dpArea{padding:var(--p)}
#pause .dpRows{display:grid;gap:.42em;margin-bottom:1em}
#pause .dpRow{justify-content:flex-start;gap:.8em;min-height:max(2.5em,34px);padding:.35em .85em;text-align:left;border-color:#445a6e;background:linear-gradient(120deg,#1b2d41,#142334)}
#pause .dpRow i{font:normal .95em var(--small);color:var(--muted)}
#pause .dpRow strong{font:1.35em/1.05 var(--title);text-transform:uppercase;letter-spacing:.02em}
#pause .dpRow small{display:block;font:.88em/1.25 var(--small);color:var(--muted)}
#pause .dpRow>i:last-child{margin-left:auto}
#pause .dpRow[aria-pressed=true]{${chosen}}
#pause .dpRow[aria-pressed=true] :is(i,small){color:inherit}
#pause div.dpRow{display:flex;align-items:center;border:1px dashed #405466;opacity:.62}

#pause .dpBrief{grid-template-columns:minmax(0,1fr) minmax(0,30em)}
#pause .dpHolo{position:relative;display:grid;place-items:center;min-height:0;container-type:size}
#pause .dpHolo canvas{width:min(100cqw,100cqh);height:min(100cqw,100cqh);image-rendering:auto;pointer-events:auto;cursor:crosshair;touch-action:manipulation;filter:drop-shadow(0 0 1.4em #3fd6bc38)}
#pause .dpHolo canvas[data-fixed]{cursor:default}
#pause .dpHolo>p{position:absolute}
#pause .dpOrders{background:linear-gradient(106deg,#18293bed,#101b2aed);overflow:auto;padding:var(--p)}
#pause .dpOrders h2{font-size:2.7em;margin:.1em 0 .2em}
#pause .dpOrders .pLine{margin:1.1em 0 .6em}
#pause .dpOrders ol{display:grid;gap:.45em;margin:0 0 1em;padding:0;list-style:none}
#pause .dpOrders li{display:flex;gap:.8em;padding:.55em .8em;border-left:3px solid var(--gold);background:#0d1927;font:1.02em/1.35 Space}
#pause .dpOrders li.done{border-color:var(--ice);color:var(--ice)}
#pause .dpOrders li i{font:normal 1em/1.4 var(--small);color:var(--gold)}
#pause .dpFacts{display:grid;grid-template-columns:auto 1fr;gap:.4em 1.2em;margin:0 0 1em;font:1.02em Space}
#pause .dpFacts dt{color:var(--muted);font:.95em var(--small);text-transform:uppercase}
#pause .dpFacts dd{margin:0;text-align:right}
#pause .dpKey{display:flex;flex-wrap:wrap;gap:.35em 1.1em;font:.92em var(--small);color:var(--muted);margin-bottom:1em}
#pause .dpKey b{color:var(--text)}

#pause .dpSquad{grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:minmax(min-content,1fr) auto;overflow:auto}
#pause .dpCalls{grid-column:1/-1;min-height:min-content;display:grid;grid-template-columns:auto repeat(4,minmax(0,1fr));align-items:center;gap:.6em;padding:.6em var(--p)}
#pause .dpCalls h4{margin-right:1em}
#pause .dpPad{position:relative;overflow:hidden}
#pause .dpPad .pHead{min-height:4.1em}
#pause .dpPad .pHead,#pause .dpPad .pDock{cursor:default}
#pause .dpPad .pSmall{flex:none}
#pause .dpPad .pDock{min-height:max(9em,120px)}
#pause .dpPad .pDock button{z-index:3}
#pause .dpBeam{position:absolute;z-index:0;left:50%;bottom:7%;width:62%;height:100%;transform:translateX(-50%);opacity:0;transition:opacity .35s;pointer-events:none;background:radial-gradient(ellipse 50% 9% at 50% 95%,#9affed 0 30%,#4fe3c899 62%,transparent),linear-gradient(0deg,#5ff0d45c,#5ff0d424 46%,transparent 82%);mask:linear-gradient(90deg,transparent,#000 30% 70%,transparent)}
#pause .dpPad[data-ready] .dpBeam{opacity:1}
#pause .dpPad .sfBody{z-index:1}
#pause .dpPad[data-you]{border-color:var(--gold)}
#pause .dpKit{flex:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.4em;padding:.6em}
#pause :is(.dpKit,.dpCalls)>span{display:flex;align-items:center;gap:.5em;min-height:2.3em;padding:.2em .55em;border:1px solid #394f63;background:linear-gradient(#172c3f,#122032);font:.95em/1.1 Space}
#pause .dpKit>span.wide{grid-column:1/-1;justify-content:space-between}
#pause .dpKit .wide .pGun{width:7em}
#pause .dpCalls .pGun{width:2.7em;flex:none}
#pause .dpKit .wide strong{font:1.4em/1 var(--title);text-transform:uppercase}
#pause .dpKit .pFrag{width:1.6em;flex:none}
#pause .dpKit .pLoot{width:1.6em;height:1.6em}
#pause .dpCalls canvas{width:1.6em;height:1.6em;flex:none}
#pause .dpReady{flex:none;display:flex;align-items:center;justify-content:center;gap:.6em;min-height:max(2.7em,40px);border:0;border-top:1px solid var(--line);background:#0a1522;font:1.25em/1 var(--title);text-transform:uppercase;letter-spacing:.03em;color:var(--muted)}
#pause .dpReady:before{content:'';width:.62em;height:.62em;border:2px solid currentColor;transform:rotate(45deg)}
#pause button.dpReady{color:var(--gold);background:linear-gradient(0deg,#463628,#222328 90%)}
#pause .dpPad[data-ready] .dpReady{color:${kit.resumeText};background:${kit.resume}}
#pause .dpPad[data-ready] .dpReady:before{background:currentColor}
#pause button.dpEmpty{flex-direction:column;gap:.9em;border-radius:0;font:1.5em var(--title);text-transform:uppercase}
#pause button.dpEmpty .pSymbol{height:2.6em}
#pause button.dpEmpty small{font:.62em var(--small)}
#pause.dpScreen footer #cmSaid.dpCount{color:var(--gold);font:1.9em/1 var(--title);text-transform:uppercase}
#pause.dpScreen footer #cmBack{min-width:6em}

@media(max-height:560px) and (min-aspect-ratio:1/1){
 #pause .dpPlanet{grid-template-columns:minmax(0,19em) minmax(0,1fr) minmax(0,21em)}
 #pause .dpWorld p,#pause .dpHard p{display:none}
}
@media(max-aspect-ratio:1/1){
 #pause .dpPlanet{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(20em,50vh) auto;overflow:auto}
 #pause .dpPlanet>article{max-height:none;overflow:visible}
 #pause .dpWorld{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
 #pause .dpWorld .dpLand{grid-row:span 2}
 #pause .dpWorld p{padding-top:0}
 #pause .dpBrief{grid-template-columns:minmax(0,1fr);grid-template-rows:min(94vw,56vh) auto;overflow:auto}
 #pause .dpOrders{overflow:visible}
 #pause .dpSquad{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(min-content,1fr)) auto}
 #pause .dpKit{grid-template-columns:minmax(0,1fr)}
 #pause .dpCalls{grid-template-columns:repeat(2,minmax(0,1fr))}
 #pause .dpCalls h4{grid-column:1/-1}
 #pause.dpScreen header img{display:none}
}
@media(max-width:720px){#pause .dpTools span{display:none}}
@media(pointer:coarse){#pause.dpScreen kbd{display:none}#pause .dpPlanets{padding-inline:var(--p)}#pause .dpRow{min-height:44px}#pause :is(.dpPad,.dpPlanets) .pSmall{min-height:40px}}
`;
