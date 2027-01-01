import { artAt } from '../platform/art.ts';
import { panelInk } from './panelInk.ts';
import { focusInk, tabInk } from './pauseStyle.ts';
import { inspectionCloseInk, inspectionCrossInk } from './starfarerStyle.ts';
import { inspectionActionInk, selectedTabInk, surfaceInk } from './starfarerSurface.ts';
import { kit } from '../platform/kitSurface.ts';
import { marketStyle } from './marketStyle.ts';
import { counterActions, counterButton } from './envoyStyle.ts';
import { exchangeStyle } from './exchangeStyle.ts';

const here = (style: string) => style.replaceAll('#envoy[data-market]', '#envoy').replaceAll('#envoy', '#unionHall');

// Pause / Starfarer finish, the faction exchange's counter and the same bar and tab inks as Conquest.
export const unionStyle = `
#unionHall{
 ${panelInk}${surfaceInk}
 color:var(--text);background:transparent;position:fixed;overflow:hidden;
 inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
 margin:auto;padding:0;width:min(96vw,93em);height:min(94dvh,57em);border:0;
 max-height:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));
 max-width:calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right));
 font:clamp(12px,min(1.2vw,2.04dvh),26px)/1.2 var(--label);text-align:left;
 touch-action:manipulation;letter-spacing:0;pointer-events:auto;user-select:none;-webkit-user-select:none;cursor:default;
}
#unionHall::backdrop{background:#020611c7}
#unionHall,#unionHall *{box-sizing:border-box}
#unionHall *{min-width:0;scrollbar-width:thin;scrollbar-color:#526c84 var(--hard)}
#unionHall .uhContent{height:100%;padding:.17em;background:var(--rail);clip-path:var(--cut)}
#unionHall .uhFrame{container-type:size}
#unionHall .uhFrame,#unionHall .uhLoading{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;height:100%;
 clip-path:var(--cut);background:var(--grain),radial-gradient(ellipse at 14% -8%,#243c54,transparent 65%),linear-gradient(126deg,#0d1827,#060f1a 75%,#182838)}
#unionHall :is(h1,h2,h3,small,b,em,p,strong,fieldset,legend){margin:0;font-style:normal;font-weight:400}
#unionHall :is(h1,h2,h3){font:2em/1.05 var(--title);letter-spacing:${kit.headingTrack}em;text-transform:uppercase;overflow-wrap:anywhere}
#unionHall h3{font-size:1.62em}
#unionHall p{font:1.04em/1.42 var(--label);color:var(--muted);margin:.75em 0}
#unionHall small{display:block;color:var(--muted);font:.9em/1.3 var(--label);text-transform:uppercase;letter-spacing:.055em}
#unionHall :is(.uhNumber,[data-model=pledge],[data-model=code]){font-family:var(--reading);letter-spacing:0}
#unionHall .uhItem{font:1.36em/1.05 var(--title);text-transform:uppercase;letter-spacing:${kit.headingTrack}em}
#unionHall .uhBalance{flex:none}
#unionHall button.uhQuit{${inspectionCloseInk};flex:none;min-height:max(36px,2.45em)}
#unionHall .uhQuit i{${inspectionCrossInk}}
#unionHall b{font-size:1.08em;overflow-wrap:anywhere}
#unionHall em{color:var(--ice)}
#unionHall :is(button,input){
 background:var(--plate);border:1px solid;border-color:var(--edge);color:var(--text);border-radius:0;box-shadow:var(--raised);
 display:inline-flex;align-items:center;justify-content:center;gap:.44em;min-height:max(36px,2.68em);padding:.45em 1em;position:relative;
 font:1em/1.15 var(--label);letter-spacing:.012em;text-transform:none;appearance:none;text-shadow:none;touch-action:manipulation;cursor:pointer}
#unionHall input{display:block;background:var(--hard);box-shadow:var(--socket);font-size:max(16px,1em);flex:1;cursor:text;user-select:text;-webkit-user-select:text}
#unionHall input::placeholder{color:var(--muted);font:1em/1.2 var(--label);letter-spacing:0}
#unionHall button:disabled{opacity:.45;cursor:default}
#unionHall button.uhPrimary{${inspectionActionInk};font:1.06em/1.12 var(--label);gap:.56em;text-transform:uppercase}
#unionHall button.danger{background:linear-gradient(#492b2d,#251c23);color:#ffc4ae}
#unionHall .uhAlert{color:#ffc4ae}
@media(hover:hover){#unionHall button:enabled:hover{border-color:var(--gold);filter:brightness(1.17)}}
#unionHall button:enabled:active{filter:brightness(1.35);box-shadow:var(--socket);transform:translateY(1px)}
#unionHall :is(header,nav,footer,.uhActions,.uhHeading,.uhStats,.uhRow,.uhRecord,.uhSwatches){display:flex;align-items:center;gap:.65em}
#unionHall .uhFrame>header{padding:1em 1.75em;background:var(--grain),linear-gradient(115deg,${kit.header.join(',')});gap:1.6em;box-shadow:inset 0 1px #c6e6ff44}
#unionHall header svg{width:3.6em;flex:none;filter:drop-shadow(0 .18em .16em #020710)}
#unionHall header .uhTitle{flex:1}
#unionHall header :is(h1,b){display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#unionHall header h1{font-size:2.32em}
#unionHall header .uhAccount{max-width:28%}
#unionHall header small{margin-bottom:.16em}
#unionHall header .uhBalance :is(b,em){font:1.22em var(--reading)}
#unionHall header .uhBalance b{color:var(--gold)}
#unionHall nav{gap:0;overflow:auto;background:linear-gradient(${kit.nav.join(',')});border-block:1px solid #030811;box-shadow:0 1px #415466,0 .25em .6em #0106118c}
#unionHall nav button{${tabInk};flex:1 0 auto;min-height:39px;padding:0 .56em}
#unionHall nav button+button:before{content:'';position:absolute;left:0;height:44%;width:1px;background:var(--line)}
#unionHall button[aria-pressed=true]{${selectedTabInk}}
#unionHall footer{padding:.35em 1.6em;background:#04101cc2;border-top:1px solid var(--line);min-height:3.05em;justify-content:space-between}
#unionHall footer span:not(.uhAlert){color:var(--ice)}
#unionHall footer span{overflow-wrap:anywhere;max-height:3.6em;overflow:auto}
#unionHall footer button{min-height:max(34px,2.3em)}
#unionHall .uhPage{padding:1.3em 1.65em 1.7em;overflow:auto;overscroll-behavior:contain}
#unionHall .uhPair{display:grid;grid-template-columns:1fr 1.22fr;gap:2em;min-height:100%}
#unionHall .uhHeading{margin:.55em 0 .8em}
#unionHall .uhHeading:not(:first-child){margin-top:1.3em}
#unionHall .uhHeading:before{content:'';height:1.3em;width:.26em;background:linear-gradient(${kit.slash.join(',')});transform:skewX(-11deg)}
#unionHall .uhHeading h2{font-size:1.62em}
#unionHall .uhHeading i{height:2px;flex:1;background:var(--rail)}
#unionHall .uhActions{margin:.75em 0;flex-wrap:wrap}
#unionHall .uhActions input{min-width:6em}
#unionHall .uhActions [data-model=query]{flex-basis:auto}
#unionHall .uhStats{align-items:stretch;flex-wrap:wrap;margin:.75em 0}
#unionHall .uhInfo{flex:1 1 auto;padding:.62em .83em;border-left:2px solid #607b94;background:#07111cba;box-shadow:var(--socket)}
#unionHall .uhInfo strong{font-size:1.13em;display:block;margin-top:.25em;overflow-wrap:anywhere}
#unionHall :is(article,.uhRow,.uhRecord,.uhTask){background:var(--plate);border:1px solid;border-color:var(--edge);box-shadow:var(--raised);margin:.5em 0;padding:.85em 1.1em}
#unionHall .uhRow{gap:1em;padding:.65em .95em}
#unionHall .uhRow>div:first-of-type{flex:1}
#unionHall .uhRow svg{width:3em;flex:none}
#unionHall .uhRow .uhActions{margin:0;justify-content:end;max-width:65%}
#unionHall .uhRow small{margin-top:.26em}
#unionHall :is(.uhRow,.uhActions) p{margin:.26em 0 0}
#unionHall .uhRecord{justify-content:space-between}
#unionHall .uhRecord small{flex:none}
#unionHall .uhRecord span{overflow-wrap:anywhere}
#unionHall .uhTask{display:grid;grid-template-columns:1fr auto;align-items:center;gap:.38em 1em}
#unionHall .uhTask em{text-align:right}
#unionHall .uhTask small{text-align:right}
#unionHall .uhRow small,#unionHall .uhRecord small{overflow-wrap:anywhere}
#unionHall .uhRow>button{flex:none}
#unionHall .uhRow .uhActions:empty{display:none}
#unionHall progress{display:block;border:0;width:100%;height:.5em;appearance:none;background:var(--hard)}
#unionHall progress::-webkit-progress-bar{background:var(--hard)}
#unionHall progress::-webkit-progress-value{background:var(--ice)}
#unionHall progress::-moz-progress-bar{background:var(--ice)}
#unionHall :is(.uhField,.uhDeck){
 display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;padding:1.2em;overflow:hidden;
 border:1px solid #425973;box-shadow:var(--socket);background:
 linear-gradient(#aac2e00b 1px,transparent 1px) center/2.4em 2.4em,
 linear-gradient(90deg,#aac2e00b 1px,transparent 1px) center/2.4em 2.4em,
 var(--grain),var(--rings),radial-gradient(ellipse at 50% 43%,#214354,#102439 53%,#07121f)}
#unionHall .uhFlag{position:relative;display:grid;place-items:center;width:min(58%,22dvh);margin:.85em auto 1.55em;filter:drop-shadow(0 .7em .4em #02081299)}
#unionHall .uhFlag svg{width:100%;height:auto}
#unionHall .uhField h2{font-size:2.65em;margin:0 0 .24em}
#unionHall .uhField .uhStats{width:100%;margin-top:1.45em}
#unionHall .uhField .uhActions{justify-content:center;margin-top:1.4em}
#unionHall .uhField canvas{display:block;position:static;width:100%;height:auto;filter:drop-shadow(0 1em 1em #0009)}
#unionHall .uhNames{display:grid;grid-template-columns:1fr 26%;gap:.8em}
#unionHall .uhNames input{margin-top:.42em;width:100%}
#unionHall [data-model=tag]{text-transform:uppercase}
#unionHall fieldset{border:none;padding:0;margin:1em 0}
#unionHall legend{color:var(--muted);padding:.34em 0}
#unionHall .uhSwatches{gap:.38em}
#unionHall .uhSwatches button{padding:.34em;flex:1;max-width:4.5em}
#unionHall .uhSwatches svg{width:100%;max-width:3.6em}
#unionHall .uhSwatches i{width:100%;height:1.85em}
#unionHall .uhLight{height:.5em;margin-bottom:1.3em;background:var(--light);box-shadow:0 0 .8em var(--light)}
#unionHall .uhBuilder{grid-template-columns:1.5fr 1fr;gap:1.6em}
#unionHall .uhInventory{--stock:6.1em;display:grid;grid-template-columns:repeat(5,1fr);gap:.6em}
#unionHall .uhInventory button svg{height:87%;width:98%;padding:.6em 0 .1em}
#unionHall .uhInventory button b{overflow-wrap:normal;font-size:.86em}
#unionHall :is([data-recruit],[data-coat]){position:static;object-fit:contain;image-rendering:pixelated;max-width:100%;height:100%}
#unionHall .uhDeck{display:grid;grid-template-columns:repeat(13,1fr);gap:2px;padding:1em .45em;border-top:4px solid var(--light)}
#unionHall .uhDeck button{aspect-ratio:1;min-height:0;padding:.08em;width:100%;background:#354b5a70;border-color:#5366787a;box-shadow:none}
#unionHall .uhPlanned{display:block;aspect-ratio:1;background:#354b5a70;border:1px solid #5366787a}
#unionHall .uhDeck .uhPreview{background:#30736b;border-color:var(--ice)}
#unionHall .uhDeck .uhOrigin{opacity:.44}
#unionHall .uhDeck span,#unionHall .uhDeck svg{width:100%;display:block}
#unionHall .uhAisle{height:100%;background:repeating-linear-gradient(-45deg,#667f851f 0 2px,transparent 2px 6px)}
#unionHall .uhGalaxy{position:relative;width:min(100%,53dvh);aspect-ratio:1;background:radial-gradient(circle closest-side,#ffefba 0 4%,#ffc55a6e 6%,transparent 21%)}
#unionHall .uhGalaxy>svg{width:100%}
#unionHall .uhGalaxy div{position:absolute;transform:translate(-50%,-50%)}
#unionHall .uhGalaxy button{background:transparent;box-shadow:none;border:0;padding:.42em;flex-direction:column}
#unionHall .uhGalaxy button small{font-size:.8em;text-shadow:1px 1px 2px #03070e;background:#081324d9;padding:.16em .43em}
#unionHall :is(.uhSystems,.uhGalaxy) button i{width:2em;height:2em;display:block;flex:none;background:radial-gradient(circle at 32% 26%,#fff4,transparent 30%,#030e22bb 75%),url("${artAt('mission/keel/worlds')}") var(--tile)/1200% 850% no-repeat,var(--sky);border-radius:100%;box-shadow:0 0 .7em var(--sky)}
#unionHall .uhGalaxy button[aria-pressed=true] i{outline:1px solid var(--gold);outline-offset:.28em}
#unionHall .uhGalaxy button[aria-pressed=true] small{color:var(--gold)}
#unionHall .uhSystems{display:grid;grid-template-columns:repeat(4,1fr);gap:.35em;max-height:max(11em,24dvh);overflow:auto;padding-right:.35em}
#unionHall .uhSystems button{padding:.5em;justify-content:start}
#unionHall .uhSystems button i{height:1em;width:1em}
#unionHall .uhCurtain{position:absolute;inset:0;background:#030a16cd;display:grid;place-items:center;padding:.6em;overflow:auto;overscroll-behavior:contain;z-index:4}
#unionHall .uhCurtain section,#unionHall .uhLoading{padding:2em;background:var(--plate);border:1px solid var(--line);max-width:34em;clip-path:var(--cut)}
#unionHall .uhCurtain section{padding:1.5em 2em;max-width:min(100%,39em);background:var(--grain),linear-gradient(126deg,#1b3043,#0a1420);box-shadow:var(--raised);border-color:var(--edge)}
#unionHall .uhCurtain h2{color:var(--gold)}
#unionHall .uhCurtain p{font:1.06em/1.46 var(--label);color:#c5d8e4;overflow-wrap:anywhere}
#unionHall .uhCurtain .uhActions{gap:.8em;margin:1.2em 0 0;padding-top:1em;border-top:1px solid var(--line)}
#unionHall .uhCurtain button{flex:1;min-height:max(42px,2.86em)}
#unionHall .uhLoading{display:block;margin:auto;text-align:center;max-width:none;padding-top:20dvh}
#unionHall .uhLoading button{margin:.5em}
#unionHall .fxDesk button{${counterButton}}
#unionHall .fxDesk small{text-transform:none;letter-spacing:0}
${here(counterActions + marketStyle + exchangeStyle)}
#unionHall .uhPage:has(>.fxDesk){overflow:hidden;padding:.9em 1.1em}
#unionHall .fxDesk{display:block;height:100%;padding:0;background:none;--light:var(--gold);font-size:clamp(11.5px,min(1.13cqw,1.89cqh),28px)}
#unionHall .fxTrade{height:100%}
#unionHall .fxDesk .mkBay{cursor:default}
#unionHall .fxTile i>*{max-width:100%;height:100%;min-height:0}
#unionHall .fxTile strong{white-space:normal;line-height:1.02;text-wrap:balance}
#unionHall .fxFocus .sfNumbers{grid-template-columns:1fr}
#unionHall .fxHold .cgBay{grid-template-rows:auto minmax(0,1fr)}
#unionHall .fxHold{--cols:10;--rows:10}
#unionHall .fxOwn .fxHold{--rows:8}
#unionHall .fxHold .cgGrid{--cell:calc(100cqw / var(--cols))}
#unionHall .fxHold .cgSlot{grid-column:span 2;grid-row:span 2}
#unionHall .fxHold .cgSlot[data-kind=weapon]{grid-column:span 4}
#unionHall .fxHold .cgSlot b{font-size:max(10px,.83em)}
#unionHall .uhWorn{position:absolute;z-index:3;left:0;top:0;display:grid;padding:.12em .2em;color:var(--gold);background:#0d1520}
#unionHall .uhWorn svg{width:1.15em;height:1.15em}
#unionHall .fxHold .mkFacts{margin-top:.8em;padding:0;grid-template-columns:repeat(auto-fit,minmax(5.4em,1fr))}
#unionHall .fxOwn{grid-template-columns:1fr .92fr 1.18fr}
#unionHall .fxWardrobe{overflow:auto;overscroll-behavior:contain}
#unionHall .uhWardrobe{display:grid;grid-template-columns:4.6em 1fr;align-items:center;gap:.9em;margin:0;padding:.7em;background:#0a1421;border-color:var(--line);box-shadow:none}
#unionHall .uhWardrobe canvas{width:100%;height:auto}
#unionHall .uhWardrobe h3{font-size:1.65em}
#unionHall .uhWardrobe small{margin:.5em 0 .3em}
#unionHall .uhWardrobe h3{margin-bottom:.28em}
#unionHall .fxWardrobe .fxRail{flex-wrap:wrap;gap:.16em .5em}
#unionHall .fxFocus .sfNumbers small{font-size:max(10px,.77em)}
#unionHall .fxTypes button{min-height:max(30px,2.45em)}
#unionHall .cgScroll p{display:block}
@container (max-height:540px) or (max-width:900px){
 #unionHall .uhPage:has(>.fxDesk){padding:.55em .7em}
 #unionHall .fxTrade .fxHold{--cols:8;--rows:10}
 #unionHall .fxGrid{grid-auto-rows:7.8em}
}
@container (max-width:680px){
 #unionHall .fxTrade .fxHold{--cols:6;--rows:14}
 #unionHall .fxTile>b{display:none}
}
@container (max-height:400px){
 #unionHall .fxHold>p{display:none}
 #unionHall .fxDesk{--hero:3.2em}
}
/* Upright, the crew's clothes take the width under the hold and its card. */
@container (max-width:560px) or (aspect-ratio < 4/5){
 #unionHall .fxTrade.fxOwn{grid-template:minmax(0,1.1fr) minmax(0,1fr)/1fr 1fr}
 #unionHall .fxOwn .fxHold{grid-column:1}
 #unionHall .fxOwn .fxFocus{grid-column:2;display:flex}
 #unionHall .fxOwn .evActions{align-self:stretch}
 #unionHall .fxOwn .fxWardrobe{grid-column:1/-1}
}
#unionHall .mkTile[data-stock]:not([data-stock="Owned"]):after{font-family:var(--reading)}
#unionHall .mkTile[aria-pressed=true]{text-shadow:none}
#unionHall :is(button,input):focus-visible,#unionHall[data-pad] :is(button,input):focus{${focusInk}}
#unionHall .uhChoices button[aria-pressed=true]:after,#unionHall .uhSwatches button[aria-pressed=true]:after{
 content:'';position:absolute;right:.17em;top:.17em;width:.58em;height:.58em;background:var(--gold);clip-path:polygon(0 0,100% 0,100% 100%)}
#unionHall .uhPage :is(.uhLayers,.uhSystems,.uhInventory,.uhDeck) button{scroll-margin:.34em}
@media(max-width:1000px),(max-height:560px){
 #unionHall{width:100vw;height:100dvh}
 #unionHall .uhFrame>header{gap:.88em;padding:.6em 1.4em}
 #unionHall header h1{font-size:1.8em}
 #unionHall header svg{width:2.9em}
 #unionHall .uhPage{padding:.72em 1.3em .95em}
 #unionHall .uhPair{gap:1.1em}
 #unionHall .uhSystems{grid-template-columns:repeat(3,1fr)}
 #unionHall .uhInventory{grid-template-columns:repeat(3,1fr)}
 #unionHall nav button{font-size:1.36em;letter-spacing:.01em;min-height:39px;padding-inline:.62em}
 #unionHall .uhField h2{font-size:2em}
 #unionHall .uhDeck button{min-height:24px}
 #unionHall .uhField{align-self:start;padding:.85em}
 #unionHall .uhField .uhStats{margin-top:.55em}
 #unionHall .uhField .uhActions{margin:.6em 0}
 #unionHall .uhFlag{width:min(42%,20dvh);margin:0 0 .6em}
 #unionHall .uhGalaxy{width:min(100%,max(214px,50dvh))}
 #unionHall .uhGalaxy button small{font-size:max(10px,.72em)}
 #unionHall .uhGalaxy button{gap:.25em}
 #unionHall .uhGalaxy button i{width:1.62em;height:1.62em}
 #unionHall .uhBuilder>section{align-self:start}
 #unionHall .uhBuilder>section:first-child{align-self:start}
}
@media(min-width:691px){
 #unionHall .uhField:has([data-preview]){position:sticky;top:0;align-self:start;min-height:min(48dvh,30em)}
}
/* Beside a long list the portrait stays in view, as tall as the page between the tabs and the footer. */
@media(min-width:1001px) and (min-height:561px){
 #unionHall .uhPair>.uhField{position:sticky;top:0;align-self:start;min-height:calc(min(94dvh,57em) - 16.6em)}
}
@media(max-width:690px){
 #unionHall header .uhAccount{display:none}
 #unionHall .uhPair{grid-template-columns:1fr;align-content:start}
 #unionHall .uhField,#unionHall .uhBuilder>section:first-child{position:static}
 #unionHall .uhInventory{grid-template-columns:repeat(4,1fr)}
 #unionHall .uhRow{flex-wrap:wrap}
 #unionHall .uhRow>div:first-of-type{flex-basis:14em}
 #unionHall .uhRow .uhActions{max-width:100%;justify-content:start}
}

/* Keep the live proof and commit controls visible as the stencils scroll on short screens. */
#unionHall .uhEditor{display:grid;height:100%;grid-template-columns:1fr 1.4fr;gap:1.65em}
#unionHall .uhEditor .uhField{position:static;align-self:stretch;min-height:0;padding:.9em;gap:.55em}
#unionHall .uhEditor .uhFlag{width:min(68%,27dvh);min-height:0;margin:0 0 .6em}
#unionHall .uhEditor .uhFlag svg{height:100%;min-height:0}
#unionHall .uhEditor h2{font-size:2.3em;margin:0;max-width:100%;line-height:1.02}
#unionHall .uhEditor small em{font:1.2em var(--reading);letter-spacing:.1em;user-select:text;-webkit-user-select:text}
#unionHall .uhSamples{display:flex;width:100%;justify-content:center;gap:.65em;margin:.65em 0}
#unionHall .uhSamples>div{display:grid;grid-template-rows:3.8em auto;justify-items:center;align-items:center;flex-basis:7em;padding:.35em .1em .55em;background:#030d196b;border:1px solid #8eabbd45}
#unionHall .uhSamples>div>svg{height:2.5em}
#unionHall .uhSamples>div>.uhArt{height:4em}
#unionHall .uhSamples>div:nth-last-child(2)>svg{height:19px}
#unionHall .uhSamples>div:last-child>svg{height:11px}
#unionHall .uhAssembly{display:grid;min-height:0;grid-template-rows:auto minmax(0,1fr) auto;gap:.76em}
#unionHall :is(.uhModes,.uhEdits){display:flex;gap:.5em}
#unionHall :is(.uhModes,.uhEdits) button{flex:1;padding:.25em}
#unionHall .uhEdits button.uhPrimary{flex:2.4}
#unionHall .uhLayers{overflow-y:auto;overscroll-behavior:contain;padding-right:.45em}
#unionHall .uhLayers fieldset{margin:0 0 .55em}
#unionHall .uhLayers legend{line-height:1.4}
#unionHall .uhLayers legend em{font:1em var(--label);margin-left:.3em}
#unionHall .uhLayers :is(.uhNames,.uhActions) input{padding:.34em .65em;min-height:max(36px,2.35em)}
#unionHall .uhLayers .uhNames{margin:0 0 .62em}
#unionHall .uhChoices{display:grid;grid-template-columns:repeat(var(--across),1fr);gap:.4em}
#unionHall .uhChoices button{height:max(40px,4.25em);padding:.52em .15em;background:#0a1726;border:1px solid #394f69;box-shadow:var(--socket)}
#unionHall .uhChoices button[aria-pressed=true]{border-color:var(--gold);${selectedTabInk}}
#unionHall .uhChoices button svg{height:100%;width:100%;filter:drop-shadow(0 .14em .08em #02081599)}
#unionHall .uhDyes .uhChoices button{height:max(36px,3.45em)}
#unionHall .uhChoices button i{width:77%;height:86%;box-shadow:inset 0 .1em .1em #fffa,inset 0 -.16em .18em #0006}
#unionHall .uhDesigns{--across:4}
#unionHall .uhDesigns button{flex-direction:column;height:7em}
#unionHall .uhDesigns button svg{height:4em}
@media(max-width:1000px),(max-height:560px){
 #unionHall .uhEditor{gap:1em;grid-template-columns:1fr 1.7fr}
 #unionHall .uhEditor .uhField{padding:.48em;gap:.26em}
 #unionHall .uhEditor h2{font-size:1.55em}
 #unionHall .uhEditor .uhFlag{width:min(50%,22dvh);margin:0}
 #unionHall .uhSamples{gap:.25em;margin:.16em 0}
 #unionHall .uhSamples>div{grid-template-rows:2.8em auto;padding:0 .08em .2em}
 #unionHall .uhSamples>div>svg{height:2em}
 #unionHall .uhSamples>div>.uhArt{height:2.8em}
 #unionHall .uhSamples small{font-size:max(10px,.8em);letter-spacing:.01em}
 #unionHall .uhAssembly{gap:.45em}
 #unionHall .uhChoices{gap:.28em}
 #unionHall .uhChoices button{padding:.33em .2em;height:max(36px,3.5em)}
 #unionHall .uhDesigns button{height:5.5em}
 #unionHall .uhDesigns button svg{height:3em}
}
@media(max-width:720px),(max-height:350px){
 #unionHall .uhSamples{display:none}
 #unionHall .uhEditor{grid-template-columns:1fr 2fr;gap:.6em}
 #unionHall .uhEditor .uhFlag{width:min(60%,24dvh)}
 #unionHall .uhEditor h2{font-size:1.4em}
 #unionHall .uhAssembly{gap:.26em}
 #unionHall .uhChoices button{height:36px}
 #unionHall .uhDesigns button{height:5em}
 #unionHall .uhDesigns button svg{height:2.6em}
}
@media(max-height:350px){
 #unionHall .uhNames label{display:flex;align-items:center;gap:.5em;white-space:nowrap}
 #unionHall .uhNames input{margin:0}
}
/* An upright phone has the height to stack the balances below the name and the proof above its stencils. */
@media(max-width:720px) and (orientation:portrait){
 #unionHall .uhFrame>header{flex-wrap:wrap;row-gap:.3em}
 #unionHall header .uhTitle{flex-basis:15em}
 #unionHall header .uhBalance{order:1;display:flex;align-items:baseline;gap:.5em}
 #unionHall .uhEditor{grid-template:auto minmax(0,1fr)/1fr}
 #unionHall .uhEditor .uhFlag{width:24%}
 #unionHall .uhSamples{display:flex}
 #unionHall .uhChoices button{height:44px}
 #unionHall .uhDesigns button{height:6em}
 #unionHall .uhDesigns button svg{height:3.3em}
}
`;
