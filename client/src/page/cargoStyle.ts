import { kit } from '../platform/kitSurface.ts';
// Both hosts use the Starfarer surface, type, inspection bar, rarity frames and focus ring.
export const cargoStyle = `
/* Storage, field containers, the pause pack and workshop trays all use this viewport scale. */
:is(#cgCard,#pause .cgMini,#pause .pGrid),#envoy #wk .wkGrid{--cell:clamp(24px,min(3.08vw,5.35dvh),65px)}
#cgCard{--u:1px;box-sizing:border-box;position:fixed;inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);margin:auto;padding:0;
 width:min(95vw,86em);height:min(93dvh,52em);max-width:calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 12px);max-height:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 8px);
 font:clamp(12px,min(1.2vw,1.95dvh),26px)/1.3 var(--label);text-align:left;letter-spacing:normal;text-transform:none;color:var(--text);
 background:radial-gradient(ellipse at 24% -20%,#263d4e,transparent 63%),linear-gradient(120deg,#101e2c,#070f19 70%);border:1px solid #688396;
 box-shadow:0 0 0 3px #030911,0 4px #284055,0 1.45em 4.8em #000e;overflow:hidden;overscroll-behavior:contain}
#cgCard{grid-template-rows:auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr)}
#cgCard[open]{display:grid}
#cgCard::backdrop{background:#01050bd9;backdrop-filter:blur(4px)}
#cgCard .sfTop{display:flex;align-items:center;justify-content:space-between;min-width:0;padding:.5em 1em;min-height:3.7em;gap:.9em;
 background:var(--grain),linear-gradient(115deg,${kit.header[0]},${kit.header[1]} 45%,${kit.header[2]});box-shadow:inset 0 1px #c6e6ff33,0 2px 0 #040912;border-bottom:1px solid #476176}
#cgCard .sfTop .sfWing{position:static;transform:none;display:flex;align-items:center;flex:1;gap:.85em;color:#a4baca;min-width:0}
#cgCard .sfWing:before,#cgCard .sfWing:after{content:'';flex:1;height:1px;background:var(--rail);box-shadow:0 1px #020911}
#cgCard .sfWing:after{transform:scaleX(-1)}
#cgCard .sfWing svg{width:2.1em;height:1.65em;filter:drop-shadow(0 2px 0 #0009)}
#cgCard .sfTop h2{margin:0;white-space:nowrap;display:flex;align-items:center;gap:.38em;font:2em var(--title);letter-spacing:.02em;text-transform:uppercase}
#cgCard #cgClose{display:flex;align-items:center;gap:.75em;padding:0 1.1em;min-height:max(2.45em,32px);background:var(--plate);box-shadow:var(--raised);color:var(--text);border:1px solid;border-color:var(--edge);font:1em var(--label)}
#cgCard #cgClose i{width:.77em;height:.77em;position:relative;display:block;background:linear-gradient(45deg,transparent 42%,currentColor 43% 57%,transparent 58%),linear-gradient(-45deg,transparent 42%,currentColor 43% 57%,transparent 58%)}
#cgCard #cgClose:focus-visible{outline:1px solid var(--gold);outline-offset:-2px}
#cgCard p{font:1em/1.36 var(--label);letter-spacing:normal;margin:.5em 0;color:var(--text)}
#cgCard .cgReading summary{font:1em/1.38 var(--label);letter-spacing:normal}
#cgCard .sfIdIcon{height:.7em;width:1.05em;color:var(--gold)}
#cgCard .cgBody{display:grid;grid-template-columns:1fr 1fr .94fr;min-height:0;gap:.9em;padding:.9em}
#cgCard .cgBody[data-wide]{grid-template-columns:10fr 7fr 8fr}
#cgCard .cgBody[data-solo]{grid-template-columns:1fr 1fr;padding-inline:9%}

#cgCard .cgBody>*{min-width:0;min-height:0}
#cgCard .cgPack{display:flex;flex-direction:column;gap:1em;overflow:auto}
#cgCard .cgBay,#cgCard .cgInfo{background:var(--grain),linear-gradient(145deg,#192e40,#0c1926 80%);border:1px solid;border-color:var(--edge);box-shadow:var(--raised);padding:.8em;min-height:0;display:flex;flex-direction:column;gap:.6em}
#cgCard .cgInfo{background:var(--grain),linear-gradient(147deg,#14273a,#0b1521 72%);gap:.7em}
#cgCard .cgBay>.cgRail{flex:none;min-width:0}
#cgCard .cgBay>.cgRail strong{padding:.05em .12em .08em .5em;position:relative}
#cgCard .cgBay>.cgRail strong:before{content:'';position:absolute;left:.08em;top:18%;height:63%;width:.15em;background:#7a99ae;transform:skewX(-12deg)}
#cgCard .cgBay[data-active]>.cgRail strong:before{background:linear-gradient(${kit.slash[0]},${kit.slash[1]})}
#cgCard .cgBay[data-active]>.cgRail strong{color:var(--gold)}
#cgCard .cgBody:not(:has([data-do=confirm],[data-drag])) .cgBay:has([data-receives],.cgArrival)>.cgRail strong:before{background:var(--ice)}
#cgCard .cgBay:has(.cgCapacity[data-full])>.cgRail small{color:var(--gold)}
#cgCard .cgBay:has(.cgCapacity[data-full])>.cgRail small:before{content:'Full  ';font-family:var(--label)}
#cgCard .cgBay[data-active]{border-top-color:#d8a76f}
#cgCard .cgBay .cgRail small{flex:none}
#cgCard .cgBay .cgRail small,#cgCard .cgReading>small span{font-family:var(--reading)}
#cgCard .cgBay>.cgRail small{letter-spacing:0}
#cgCard .cgMoney{flex:none;margin:auto 0 0;border-top:1px solid #4c6577;display:grid;padding:.38em .55em;background:linear-gradient(100deg,#0c1926,#091420);box-shadow:var(--socket)}
#cgCard .cgMoney>div{display:flex;min-width:0;align-items:center;justify-content:space-between;gap:.45em;padding:.36em 0}
#cgCard .cgMoney>div+div{border-top:1px solid #a3cce223}
#cgCard .cgMoney dt{display:flex;align-items:center;gap:.68em;color:#c6d8e5;font:1em/1.1 var(--label)}
#cgCard .cgMoney svg{width:1.85em;height:1.85em;display:block;flex:none;margin:0}
#cgCard .cgMoney dd{color:var(--ink);font:1.18em/1.15 var(--reading);margin:0;letter-spacing:.01em;white-space:nowrap}
#pause .cgMini .cgMoney{display:none}
#cgCard .cgPack .cgBay{flex:1}
#cgCard .cgPack [data-fixed]{flex:0 0 auto}
#cgCard .cgPack:has(.cgKit)>.cgBay:first-child{min-height:9em}
#cgCard .cgMounts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.46em}
#cgCard .cgKit .cgMounts button:is(.cgMount,.cgPocket),#cgCard .cgIssue{display:grid;min-width:0;min-height:0;align-items:center;background:var(--plate);color:var(--text);font:1em var(--label);border:1px solid #536d83;box-shadow:var(--raised);padding:.45em .55em;cursor:pointer;margin:0;text-align:left;text-transform:none;letter-spacing:0}
#cgCard .cgKit .cgMounts .cgMount{overflow:hidden;grid-template-rows:auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr);height:clamp(74px,14dvh,8em);gap:.12em;position:relative;border-color:var(--grade);background:radial-gradient(ellipse,#23394b,#0a1520)}
#cgCard .cgMount:first-child:not(:has(+.cgMount)){grid-column:1/-1}
#cgCard .cgMount .cgProfile,#cgCard .cgMount .mkGun{display:block;height:100%;width:100%;min-height:0}
#cgCard .cgKit .cgMount[data-vacant]{border:1px dashed #6a899d;color:var(--muted);background:#0a1621}
#cgCard .cgMount[data-vacant] .cgProfile{font:1.5em/1 var(--reading);text-align:center}
#cgCard .cgMounts strong,#cgCard .cgIssue strong{font:1.24em/1.1 var(--title);white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
#cgCard .cgMounts small,#cgCard .cgIssue small{color:var(--muted);font:.9em/1.15 var(--label)}
#cgCard .cgKit .cgMounts .cgPocket{grid-template-columns:1.85em minmax(0,1fr) auto;gap:.15em .44em;min-height:max(40px,3.55em)}
#cgCard .cgPocket i:not(.cgLock),#cgCard .cgIssue i{display:block;grid-row:1/3;width:100%;aspect-ratio:1}
#cgCard :is(.cgIssue,.cgPocket) svg{display:block;width:100%;height:100%;margin:0}
#cgCard .cgPocket b{grid-column:3;grid-row:1;color:var(--ice);font:.93em var(--reading)}
#cgCard .cgKit .cgMounts .cgPocket.cgSlot{container-type:normal;position:relative;min-width:0;border-left:3px solid var(--grade);color:var(--grade)}
#cgCard .cgKit .cgMounts .cgPocket[data-vacant]{color:var(--muted);border-style:dashed}
#cgCard .cgPocket strong{grid-column:2/-1}
#cgCard .cgReading .cgArmor>small{display:block;border-top:1px solid #48706e;margin-top:.34em;padding-top:.34em;color:var(--text);overflow-wrap:anywhere}
#cgCard .cgArmor table{width:100%;border-spacing:0;border-collapse:collapse;color:var(--text);text-align:right;font:1em/1.26 var(--label)}
#cgCard .cgArmor thead{border-bottom:1px solid #62898a;color:#a6c6d2;font-size:.9em}
#cgCard .cgArmor th{padding:.09em 0;font:inherit;text-align:inherit}
#cgCard .cgArmor th:first-child{text-align:left}
#cgCard .cgArmor tr:nth-child(3){border-top:1px solid #48706e}
#cgCard .cgArmor td{padding:0;color:var(--muted);font:1em/1.26 var(--reading)}
#cgCard .cgReading .cgArmor [data-trend="1"]{color:var(--ice)}
#cgCard .cgReading .cgArmor [data-trend="-1"]{color:#ffb09c}
#cgCard .cgReading .cgNext{display:grid;gap:.2em;margin-top:.75em;line-height:1.3}
#cgCard .cgReading .cgNext strong{font:1.05em var(--reading);color:var(--ice)}
#cgCard .cgReading .cgNext small{font:1em var(--label)}
#cgCard .cgIssue{width:100%;margin:.65em 0;grid-template-columns:3em minmax(0,1fr);gap:.25em .8em;padding:.65em}
#cgCard .cgKit .cgTrade[data-paired]{color:var(--gold)}
#cgCard :is(.cgMounts button,.cgIssue):is(:hover,:focus-visible,[aria-pressed=true]){outline:2px solid var(--gold);outline-offset:-2px}
#cgCard .cgKit .cgMounts button:is(.cgPocket,.cgMount)[data-accept]{outline:2px dashed var(--ice);outline-offset:-2px;background:#123b3c}
#cgCard .cgActions [data-fit]:only-of-type,#cgCard .cgActions [data-fit]:not(:has(+[data-fit])):first-child{grid-column:1/-1}
@media (max-width:1150px),(max-height:550px){
 #cgCard .cgKit .cgMounts .cgPocket{grid-template-columns:minmax(0,1fr) auto;gap:.1em .22em;min-height:34px;padding:.29em .4em}
 #cgCard .cgPocket i:not(.cgLock){display:none}
 #cgCard .cgPocket b{grid-column:2}
 #cgCard .cgPocket strong{grid-column:1/-1}
 #cgCard .cgMounts strong{font-size:1.1em}
 #cgCard .cgKit .cgMounts .cgMount{height:5.65em;padding:.3em .47em}
 #cgCard .cgKit .cgRail small{padding:0}
 #cgCard .cgKit{gap:.35em}
}
@media (max-height:450px) and (orientation:landscape){
 #cgCard .cgPack:has(.cgKit)>.cgBay:first-child{min-height:8em}
 #cgCard .cgBody[data-wide] .cgBay.cgKit>.cgRail{display:none}
 #cgCard .cgKit .cgTrade{font-size:.9em}
 #cgCard .cgKit .cgMounts .cgMount{height:5em}
}
#cgCard .cgRail,#cgCard .cgBar{display:flex;align-items:center;justify-content:space-between;gap:.5em}
#cgCard .cgRail strong,#cgCard h3{font:1.65em/1.05 var(--title);color:var(--text);overflow-wrap:anywhere}
#cgCard .cgRail strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cgCard .cgBar{min-width:0;background:var(--grain),#111f2d;border-top:1px solid #395167;padding:.7em 1em;color:#bbcfdd}
#cgCard .cgBar span{min-width:0;overflow-wrap:anywhere}
#cgCard .cgBar b{flex:none}
#cgCard .cgBar span:before{content:'';display:inline-block;vertical-align:.04em;width:.65em;height:.7em;clip-path:polygon(0 0,42% 0,100% 50%,42% 100%,0 100%,51% 50%);margin-right:.64em;background:var(--gold)}
#cgCard .cgCapacity{flex:none;position:relative;height:max(.31em,4px);background:#040b11;box-shadow:0 1px #a5c3d32a}
#cgCard .cgCapacity:after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),#07172499 calc(10% - 1px) 10%)}
#cgCard .cgCapacity i{display:block;height:100%;background:linear-gradient(90deg,#428980,#97ede1)}
#cgCard .cgCapacity[data-full] i{background:var(--gold)}
#cgCard .cgGrid[data-empty]:not(:has(.cgArrival)):after{content:'Empty';pointer-events:none;position:absolute;inset:0;display:grid;place-items:center;font:1em var(--label);letter-spacing:.09em;text-transform:uppercase;color:#91aabe}
#cgCard .cgBar b,#cgCard .cgInfo b{color:var(--ice);font:1em var(--reading);white-space:nowrap}
#cgCard .cgScroll{overflow:auto;scrollbar-color:#638799 #08111c;overscroll-behavior:contain;min-height:0;scrollbar-width:thin}
#cgCard small{font:.94em/1.35 var(--label);color:var(--muted);letter-spacing:.02em}
#cgCard .cgRail small{white-space:nowrap}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgGrid{position:relative;display:grid;grid-template-columns:repeat(var(--cols),var(--cell));grid-template-rows:repeat(var(--rows),var(--cell));width:calc(var(--cols)*var(--cell));height:calc(var(--rows)*var(--cell));margin-inline:auto;
 background:linear-gradient(to right,#324658 1px,transparent 1px) 0 0/calc(100% / var(--cols)) 100%,linear-gradient(#324658 1px,transparent 1px) 0 0/100% calc(100% / var(--rows)),#060e17;box-shadow:inset -1px -1px #344858}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) :where(.cgGrid)>button.cgSlot{position:relative;min-width:0;min-height:0;height:auto;width:auto;margin:2px;border:1px solid color-mix(in srgb,var(--grade) 56%,#102233);
 background:radial-gradient(ellipse at 46% 37%,color-mix(in srgb,var(--grade) 15%,#17293c),#101c2b 88%);padding:0;user-select:none;overflow:hidden;cursor:grab;display:block;box-shadow:var(--raised);border-radius:0;clip-path:none}
#cgCard .cgBody .cgSlot[aria-pressed=true]{background:var(--grain),linear-gradient(120deg,${kit.slot[0]},${kit.slot[1]});border-color:var(--gold);outline:2px solid var(--gold);outline-offset:-2px;box-shadow:inset 0 0 1.5em #ffb33e33}
#cgCard .cgBody:not(:has([data-do=confirm],[data-drag])) .cgSlot[data-receives]{outline:2px dashed var(--ice);outline-offset:-2px;background:radial-gradient(ellipse,#204d50,#112e35)}
#cgCard .cgBody:not(:has([data-do=confirm],[data-drag])) .cgSlot[data-receives]:not([data-ready]):before{content:attr(data-receives);position:absolute;left:1px;top:1px;font:min(.95em,30cqw)/1.12 var(--reading);background:#0c2928;color:var(--ice);z-index:3;padding:0 .1em}
#cgCard .cgBody button.cgSlot:focus-visible{outline:2px solid #fff;outline-offset:-3px;box-shadow:inset 0 0 0 3px #050a10}
#cgCard .cgBody button.cgSlot[aria-pressed=true]:focus-visible{outline-color:var(--gold)}
#cgCard .cgSlot[data-ready]:before{content:'▲';font:.8em var(--reading);position:absolute;top:.28em;left:.44em;background:#0a141b;color:var(--gold);z-index:3}
#cgCard .cgSlot{touch-action:pan-x pan-y}
#cgCard button.cgSlot[data-drag]{opacity:.5;cursor:grabbing}
#cgCard [data-fixed] button.cgSlot{cursor:pointer}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgSlot:is(:focus-visible,[aria-pressed=true]){outline:2px solid var(--gold);outline-offset:-2px;box-shadow:inset 0 0 .9em #ffcc6640,var(--raised)}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgSlot :is(span,b){position:absolute;z-index:3;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--grade);bottom:0;left:0;line-height:1.1;font:.83em var(--reading);background:#050a10da;padding:0 .3em;letter-spacing:.02em}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgSlot b{right:0;left:auto;padding:0 1px;letter-spacing:0}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgArt{position:absolute;inset:2%;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;pointer-events:none}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) :is(.cgSlot,.cgDrop){container-type:size}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgArt>svg,#cgCard .cgPhoto>svg{display:block;filter:drop-shadow(0 2px 1px #01081299)}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgSlot[data-kind=weapon] .cgArt{inset:4%}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgSlot:has(span) .cgArt{bottom:max(6%,calc(.3 * var(--cell)))}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgSlot:not([data-kind=weapon]) .cgArt:not([data-turn]){bottom:10%}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgSlot[data-kind=alloy] .cgArt:not([data-turn]){inset:-16% 8% -11% 0}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgSlot[data-kind=alloy] .cgArt[data-turn]{height:127cqw;width:90cqh;top:45%}
#cgCard .cgSlot:has(b) b{font-size:clamp(10px,.93em,21px);padding:.03em .16em;line-height:1.15;background:#050b13ed;color:var(--text);box-shadow:-1px -1px #99b6ce33}
#cgCard .cgSlot[data-kind=weapon]{background:radial-gradient(ellipse,color-mix(in srgb,var(--grade) 22%,#273647),#162332 88%)}
#cgCard .cgArt:has(.mkGun),#cgCard .cgPhoto:has(.mkGun){isolation:isolate}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgArt:has(.mkGun):before,#cgCard .cgPhoto:has(.mkGun):before{content:'';position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse,#94adbc33,transparent 76%)}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) :is(.cgSlot,.cgDrop) .cgArt[data-turn]{inset:50% auto auto 50%;width:94cqh;height:94cqw;transform:translate(-50%,-50%) rotate(90deg)}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .mkGun{display:block;image-rendering:pixelated;width:100%;height:100%;background-size:contain;background-position:center;background-repeat:no-repeat}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgArt svg,#cgCard .cgPhoto svg{width:100%;height:100%;max-height:100%;max-width:100%;margin:0}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgLock{position:absolute;z-index:3;right:3px;top:6px;width:.75em;height:.6em;background:#ffce79;box-shadow:0 0 0 1px #101923}
:is(#cgCard,#pause .cgMini,#envoy .fxHold) .cgLock:after{position:absolute;content:'';bottom:100%;left:12%;width:76%;height:80%;border:2px solid #ffce79;border-bottom:none;border-radius:1em 1em 0 0;box-sizing:border-box}
#cgCard .cgGrid .cgArrival{display:none;pointer-events:none;margin:2px;min-width:0;min-height:0;font:clamp(10px,min(1.8dvh,1.24vw),1.1em)/1 var(--reading);color:var(--ice);overflow:hidden}
#cgCard .cgBody:not(:has([data-do=confirm],[data-drag])) .cgArrival{display:grid;place-items:center;outline:2px dashed #8bdbd4;outline-offset:-2px;background:repeating-linear-gradient(135deg,#2b625d55 0 3px,#183f4255 3px 7px)}

#cgCard .cgDrop{position:absolute;pointer-events:none;overflow:hidden;background:#d9685855;box-shadow:inset 0 0 0 2px #f99480;z-index:5}
#cgCard .cgDrop[data-valid]{background:#74dfd961;box-shadow:inset 0 0 0 2px var(--ice)}
#cgCard .cgReading{flex:1;min-height:0;overflow:auto;padding-right:.35em;scrollbar-width:thin}
#cgCard .cgPhoto{position:relative;grid-template:minmax(0,1fr)/minmax(0,1fr);margin:0 0 .7em;height:clamp(4em,16dvh,10em);padding:.6em;display:grid;place-items:center;background:var(--rings),repeating-linear-gradient(90deg,${kit.grid} 0 1px,transparent 1px 1.45em),repeating-linear-gradient(0deg,${kit.grid} 0 1px,transparent 1px 1.45em),radial-gradient(ellipse at 50% 53%,#345267,#111f30 68%,#081421);box-shadow:var(--socket);border-bottom:2px solid var(--grade)}
#cgCard .cgReading .cgPhoto>span{position:absolute;left:.7em;bottom:.55em;color:var(--grade);font:.78em var(--label);letter-spacing:.065em;text-transform:uppercase;background:#08121ce8;padding:.18em .36em}
#cgCard .cgPhoto:after{content:'';position:absolute;inset:23% .52em;opacity:.66;pointer-events:none;
 background:repeating-linear-gradient(0deg,#abcadb 0 1px,transparent 1px .57em) 0 center/.28em 100%,
 repeating-linear-gradient(0deg,#abcadb 0 1px,transparent 1px .57em) right center/.28em 100%,
 linear-gradient(#dcecfb,#dcecfb) left center/.65em 2px,linear-gradient(#dcecfb,#dcecfb) right center/.65em 2px;background-repeat:no-repeat}
#cgCard .cgPhoto:has(svg){overflow:hidden}
#cgCard .cgPhoto[data-kind=alloy] svg,#cgCard .cgPhoto[data-kind=ammo] svg{max-height:130%;height:130%}
#cgCard .cgReading h3{font-size:2.14em;margin:.13em 0 .2em;text-transform:none}
#cgCard .cgReading p,#cgCard .cgVacant p{color:#b4c6d3;line-height:1.38;margin:.45em 0}
#cgCard .cgReading .cgRail{margin:.62em 0 .38em}
#cgCard .cgLocation{font:.92em var(--label);color:var(--ice);letter-spacing:.035em;margin-bottom:.55em}
#cgCard .cgReading :is(.cgUnlock,.cgLockNote){color:var(--gold)}
#cgCard .cgReading .cgLockNote{border-left:2px solid var(--gold);padding-left:.6em}
#cgCard .cgReading .cgStats .sfMeters{padding:0;gap:.66em 1.1em}
#cgCard .cgReading .cgStats .sfReading{grid-template-columns:1fr;row-gap:.22em}
#cgCard .cgReading .cgStats .sfReading i{height:3px}
#cgCard .cgReading .cgStats .cgAmmo{display:flex;justify-content:space-between;gap:.7em;flex-wrap:wrap;margin:.72em 0 0}
#cgCard .cgReading .cgStats .cgAmmo small{color:var(--muted)}
#cgCard .cgReading .sfAdvance{height:.5em}
#cgCard .cgStats{clear:both;border-block:1px solid #3c5262;padding:.72em 0;margin:.72em 0}
#cgCard details{border-top:1px solid #334755;padding:.38em 0}
#cgCard summary{cursor:pointer;color:var(--gold)}
#cgCard details[open] summary{color:var(--ice)}
#cgCard .cgReading .cgPlan{clear:both;background:linear-gradient(95deg,#143537,#10252e);border-left:2px solid var(--ice);padding:.45em .52em;margin:.67em 0}
#cgCard .cgReading .cgPlan .cgRail{margin:0;flex-wrap:wrap}
#cgCard .cgReading .cgPlan small{color:#daebe8;font-size:.96em}
#cgCard .cgReading .cgPlan .cgRail b{white-space:nowrap;margin-left:auto}
#cgCard .cgReading .cgPlan #cgSplit~.cgRail{margin-top:.16em}
#cgCard .cgReading .cgPlan #cgSplit~#cgAfter{border-top:1px solid #8abfb744;padding-top:.23em}
#cgCard .cgReading #cgSplit b,#cgCard .cgReading .cgNoSpace{color:var(--gold)}
#cgCard .cgActions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5em;border-top:1px solid #405468;padding-top:.65em}
#cgCard .cgActions:not(:has(p)) button[data-do=lock]:nth-child(3):last-child,#cgCard .cgActions button:only-child{grid-column:1/-1}
#cgCard .cgActions button{display:flex;align-items:center;justify-content:center;min-height:max(2.65em,34px);padding:.42em .55em;box-shadow:var(--raised);font:1em var(--label);border:1px solid #577081;background:var(--plate);color:var(--text)}
#cgCard .cgActions button:disabled{opacity:.72;cursor:not-allowed;box-shadow:none}
#cgCard .cgActions :is([data-do=transfer],[data-fit],[data-issue]:enabled){border-color:${kit.actionEdge.join(' ')};background:linear-gradient(116deg,#32827833,transparent 80%),linear-gradient(${kit.action[0]},${kit.action[1]});color:${kit.actionText};text-shadow:0 1px 1px #021016}
#cgCard .cgActions :is([data-do=dismantle],[data-do=confirm]){color:#ffc2a0;border-color:#805951}
#cgCard .cgActions :is(p,:nth-child(odd):has(+p)){grid-column:1/-1}
#cgCard .cgActions [data-do=transfer]:enabled:after{content:'';width:.9em;height:.72em;background:currentColor;margin-left:.55em;clip-path:polygon(0 40%,58% 40%,58% 0,100% 50%,58% 100%,58% 60%,0 60%)}
#cgCard .cgBody:has(.cgPack [aria-pressed=true]) [data-do=transfer]:enabled:after{transform:rotate(180deg);order:-1;margin:0 .55em 0 0}
#cgCard .cgActions :is([data-do=transfer],[data-fit]):disabled{background:#242e38;border-color:#637484;color:#d0dbe2}
#cgCard .cgActions p{margin:0;font-size:.96em;color:#b7cad9}
#cgCard .cgActions[data-confirm] p{background:#38251f;border-left:2px solid #fdad7a;color:#ffdec5;line-height:1.43;padding:.6em}
#cgCard .cgActions[data-confirm=upgrade] p{color:var(--text);background:#153538;border-color:var(--ice)}
#cgCard .cgActions [data-do=spend]{background:#184542;color:var(--ice);border-color:var(--ice)}
#cgCard .cgActions button:enabled:active,#cgCard #cgClose:active{box-shadow:var(--socket);transform:translateY(1px)}
@media (hover:hover){
 #cgCard .cgSlot:enabled:hover{border-color:#c3dcee;filter:brightness(1.15)}
 #cgCard .cgActions button:enabled:hover,#cgCard #cgClose:hover{filter:brightness(1.12)}
}
#cgCard .cgActions button:enabled:is(:hover,:focus-visible){outline:2px solid var(--gold);outline-offset:-2px}
#pause .pPack:has(.cgMini) .pGear{flex:1.1}
#pause .cgMini{container-type:size;flex:1;min-height:5.7em;overflow:auto;scrollbar-width:thin;overscroll-behavior:contain}
#pause .cgMini .cgCapacity,#pause .cgMini .cgRail,#pause .cgMini .cgSlot span{display:none}
#pause .cgMini button.cgSlot{cursor:pointer}
@media (max-height:550px),(max-width:900px){
 #cgCard{width:98vw;height:96dvh}
 #cgCard .cgBody{gap:.55em;padding:.55em;grid-template-columns:1fr 1fr 1.1fr}
 #cgCard .cgBody[data-wide]{grid-template-columns:9fr 7fr 8fr}
 #cgCard .cgBay,#cgCard .cgInfo{padding:.55em;gap:.42em}
 #cgCard .cgReading .cgPhoto>span{display:none}
 #cgCard .cgReading .cgPlan{padding:.34em .45em;margin:.47em 0}
 #cgCard .cgActions{padding-top:.37em}
 #cgCard .cgBay:has(.cgCapacity[data-full])>.cgRail small:before{content:none}
 #cgCard .sfTop{padding:.2em .8em;min-height:2.8em}
 #cgCard .cgReading .cgPhoto{height:4em;margin-bottom:.4em}
 #cgCard .cgReading .cgRail{flex-wrap:wrap;gap:.22em}
 #cgCard .cgActions button{padding:.32em .27em}
 #cgCard .cgBar{padding:.33em .75em}
 #cgCard .cgRail strong{font-size:1.32em}
 #cgCard .cgActions{gap:.35em}
 #cgCard .cgPack{gap:.5em}
 #cgCard .cgBody .cgSlot b{font-size:.92em}
}
@media (orientation:portrait) and (max-width:900px) {
 #cgCard{height:97dvh;font-size:clamp(11px,3.05vw,17px)}
 #cgCard .cgBody,#cgCard .cgBody[data-wide]{grid-template-columns:1fr 1fr;grid-template-rows:minmax(0,1.15fr) minmax(0,1fr)}
 #cgCard .cgBody:not([data-wide]){grid-template-rows:minmax(0,.75fr) minmax(0,1fr)}
 #cgCard .cgBody[data-wide]{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,.94fr) minmax(0,.91fr) minmax(0,1.25fr)}
 #cgCard .cgBody[data-wide] .cgPack{flex-direction:row;min-height:0;overflow:hidden}
 #cgCard .cgBody[data-wide] .cgPack .cgBay{min-width:0;flex:1}
 #cgCard .cgBody[data-wide] .cgPack .cgKit{overflow:auto;scrollbar-width:thin}
 #cgCard .cgBody[data-wide] .cgPack .cgKit .cgMounts{flex-shrink:0}
 #cgCard .cgBody[data-wide] .cgBay>.cgRail{flex-direction:row;align-items:center}
 #cgCard .cgBody[data-wide] .cgBay>.cgRail strong{white-space:nowrap}
 #cgCard .cgBody[data-solo]{grid-template-columns:1fr;padding-inline:5%}
 #cgCard .cgMoney{padding:.16em .38em}
 #cgCard .cgMoney>div{padding:.28em 0}
 #cgCard .cgMoney dt span{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 #cgCard .cgMoney dd{font-size:min(1em,3.05vw)}
 #cgCard .cgMoney svg{height:1.46em;width:1.46em}
 #cgCard .cgInfo{grid-column:1/-1}
 #cgCard .sfTop .sfWing{display:none}
 #cgCard .cgBay>.cgRail{align-items:start;flex-direction:column;gap:.15em}
 #cgCard .cgBay>.cgRail strong{white-space:normal}
 #cgCard .cgReading .cgPhoto{float:right;width:40%;height:5em;margin:0 .1em .4em .4em}
 #cgCard .cgSlot span{display:none}
 #cgCard .cgReading .cgStats .sfReading{grid-template-columns:minmax(0,1fr) auto;gap:.3em}
 #cgCard .cgReading .cgStats .sfReading small{font-size:.82em}
 #cgCard .cgReading .cgStats .sfReading b{font-size:.95em}
 #cgCard .cgActions button,#cgCard #cgClose{min-height:40px}
 #cgCard .cgActions{grid-template-columns:1fr 1fr}
}
@media(max-height:430px) and (orientation:landscape){
 #cgCard .cgActions button,#cgCard #cgClose{min-height:34px}
 #cgCard .cgReading .cgPhoto{float:right;width:39%;height:3.7em;margin:0 .13em .5em .4em}
 #cgCard .cgReading .cgRail{clear:both}
 #cgCard .cgReading .cgStats .sfReading{grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.3em}
 #cgCard .cgReading .cgStats .sfReading small{font-size:.82em}
 #cgCard .cgReading .cgStats .sfReading b{font-size:.92em}
 #cgCard .cgLocation{font-size:.84em;margin-bottom:.32em}
 #cgCard .cgBar{font-size:.96em}
}
#cgCard .cgInfo h3 b{display:inline-block;padding-left:.32em;font:.66em/1.25 var(--reading);vertical-align:middle;letter-spacing:0}
#cgCard .cgSlot span{font-family:var(--label)}
#cgCard .cgSlot b[data-compact]{font-size:min(1em,29cqw);padding-inline:.1em;letter-spacing:0}
#cgCard .cgReading .cgRail b{white-space:normal;text-align:right;overflow-wrap:anywhere}
#cgCard .cgActions{min-height:0;max-height:67%;overflow-y:auto;scrollbar-width:thin}
#cgCard .cgActions button{font-family:var(--label)}
#cgCard .cgActions [data-do=confirm]{background:#553227}
#cgCard .cgActions [data-do=cancel]{border-color:var(--ice)}
#pause .cgMini .cgSlot b{font:min(.9em,44cqw)/1.05 var(--reading);color:var(--text)}
#pause .cgMini .cgSlot b[data-compact]{font-size:0}
#pause .cgMini .cgSlot b[data-compact]::after{content:attr(data-compact);font:min(10px,36cqw)/1.05 var(--reading)}
@container(max-width:16px){#pause .cgMini .cgSlot b{display:none}}
@container (max-width:32px){
 #cgCard .cgBody .cgSlot:has(b) b{font-size:min(10px,42cqw);padding-inline:.1em;letter-spacing:0;line-height:1.05}
 #cgCard .cgBody .cgSlot:has(b) b[data-compact]{font-size:0}
 #cgCard .cgSlot b[data-compact]::after{content:attr(data-compact);font:min(10px,36cqw)/1.05 var(--reading)}
 #cgCard .cgSlot .cgLock{right:1px;top:4px;width:7px;height:5px}
 #cgCard .cgSlot .cgLock:after{border-width:1px}
}
@media(min-height:551px) and (max-height:700px) and (orientation:landscape){
 #cgCard .cgMoney{padding-block:.18em}
 #cgCard .cgMoney>div{padding:.15em 0}
 #cgCard .cgMoney svg{width:1.5em;height:1.5em}
}
@media (max-height:550px) and (orientation:landscape){
 #cgCard .cgReading p{font-size:.97em;line-height:1.28;margin:.36em 0}
 #cgCard .cgReading h3{line-height:1.05}
 #cgCard .cgReading .cgPlan{margin:.33em 0}
 #cgCard .cgReading .cgPlan .cgRail{line-height:1.15;gap:.18em}
 #cgCard .cgReading .cgPlan .cgRail small{font-size:.9em}
 #cgCard .cgReading .cgPlan .cgRail b{font-size:.98em}
 #cgCard .cgMoney[data-funds=source],#cgCard:has(.cgMoney) .sfWing{display:none}
 #cgCard .cgMoney[data-funds=pack]{position:absolute;left:18em;right:8.5em;top:.36em;display:flex;align-items:center;justify-content:space-evenly;padding:0;gap:0;border:none;height:2.55em;box-shadow:none;background:none}
 #cgCard .cgMoney>div{padding:.06em .48em;gap:.33em}
 #cgCard .cgMoney>div+div{border:0;border-left:1px solid #455d70}
 #cgCard .cgMoney dt span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 #cgCard .cgMoney svg{width:1.68em;height:1.68em}
 #cgCard .cgMoney dd{font-size:min(1.5vw,1.08em);letter-spacing:0}
 #cgCard .sfTop{min-height:3.25em}
 #cgCard .cgReading .cgPhoto{float:right;width:37%;height:4em;margin:0 .13em .4em .42em}
 #cgCard .cgReading h3{font-size:1.74em}
 #cgCard .cgActions p{font-size:.92em}
}
@media (max-height:550px) and (max-width:740px) and (orientation:landscape){
 #cgCard .sfTop h2{font-size:1.55em}
 #cgCard .cgReading .cgPhoto{width:31%;height:3.6em;padding:.36em}
 #cgCard .cgReading .cgPlan .cgRail b{font-size:.91em}
 #cgCard .cgReading .cgPlan .cgRail small{font-size:.87em;letter-spacing:0}
 #cgCard .cgReading .cgPlan{padding:.25em .33em}
 #cgCard .cgInfo h3 b{font-size:.59em}
 #cgCard .cgReading p{line-height:1.23}
 #cgCard .cgReading .cgLocation{margin-bottom:.18em}
 #cgCard .cgBody:not([data-wide],[data-solo]){grid-template-columns:1fr 1fr 1.26fr}
 #cgCard .cgBay>.cgRail{display:grid;gap:.08em}
 #cgCard .cgBay>.cgRail small{padding-left:.76em}
 #cgCard .cgBay>.cgRail strong{max-width:100%}
 #cgCard .cgBody[data-wide] .cgBay>.cgRail{display:flex}
 #cgCard .cgBody[data-wide] .cgBay>.cgRail small{padding:0}
 #cgCard .cgReading .cgPlan .cgRail small{line-height:1.12}
 #cgCard .cgReading .cgPlan #cgSplit~#cgAfter{padding-top:.14em}
 #cgCard .cgMoney[data-funds=pack]{left:13.3em;right:6.2em}
 #cgCard .cgMoney>div{padding-inline:.22em;gap:.18em}
 #cgCard .cgMoney svg{width:1.48em;height:1.48em}
 #cgCard #cgClose{padding-inline:.68em}
 #cgCard .cgBay>.cgRail strong{font-size:1.2em}
 #cgCard .cgBay>.cgRail small{font-size:.85em}
 #cgCard .cgActions button{font-size:.96em}
 #cgCard .cgReading .cgUses{padding:.24em 0}
 #cgCard .cgReading summary{font-size:.94em}
}
@media(max-height:344px) and (orientation:landscape){
 #cgCard .cgReading .cgPhoto{height:3.2em;margin-bottom:0}
 #cgCard .cgReading .cgLocation{margin-bottom:0}
 #cgCard .cgReading h3{margin-block:.08em}
 #cgCard .cgInfo{gap:.24em}
 #cgCard .cgActions{padding-top:.24em;gap:.26em}
 #cgCard .cgReading .cgPlan{margin:.15em 0}
 #cgCard .cgMoney dd{font-size:1.6vw}
 #cgCard .cgMoney svg{width:1.25em;height:1.25em}
}
@media (max-width:565px) and (orientation:landscape),(max-height:660px) and (orientation:portrait){
 #cgCard .cgMoney[data-funds]{display:none}
}
@media (orientation:portrait) and (max-height:660px){
 #cgCard .cgBody:not([data-wide]){grid-template-rows:minmax(0,.68fr) minmax(0,1fr)}
 #cgCard .cgReading .cgPhoto{height:4.1em;margin-bottom:.18em}
 #cgCard .cgReading .cgPlan{margin-block:.28em}
 #cgCard .cgReading .cgLocation{margin-bottom:.25em}
}
@media (orientation:portrait) and (max-height:735px),(orientation:landscape) and (max-height:360px){
 #cgCard .cgKit .cgTrade span{display:none}
 #cgCard .cgKit .cgTrade{font-size:.9em;line-height:1.1}
 #cgCard .cgKit .cgMounts .cgMount{height:4.85em}
 #cgCard .cgKit .cgMounts{gap:.3em}
 #cgCard .cgKit .cgMounts .cgPocket{padding:.2em .3em}
 #cgCard .cgBody[data-wide] .cgPack:has(.cgKit)>.cgBay:first-child{min-height:6.9em}
}
@media (min-width:901px) and (min-height:551px){
 #cgCard .cgReading:has(.cgArmor) .cgPhoto{height:clamp(4em,12.6dvh,7.5em);margin-bottom:.42em}
 #cgCard .cgReading .cgArmor{margin:.46em 0}
 #cgCard .cgReading .cgArmor~p{margin:.33em 0 0}
 #cgCard .cgReading .cgNext{margin-top:.56em}
}
@media (max-width:660px){
 #cgCard .cgArmor table{font-size:.92em}
 #cgCard .cgBar b{white-space:normal;text-wrap:balance;text-align:right;max-width:38%}
 #cgCard .cgActions [data-do=transfer]:enabled:after{content:none}
}
@media (orientation:portrait) and (max-width:900px){
 #cgCard .cgBody[data-wide] .cgPack .cgKit{padding-block:.34em}
 #cgCard .cgKit .cgMounts .cgMount{height:clamp(40px,8dvh,5em)}
}
@media (orientation:portrait) and (max-height:735px),(orientation:portrait) and (min-width:450px) and (max-width:900px){
 #cgCard .cgBody[data-wide] .cgBay.cgKit>.cgRail{display:none}
}
@media (orientation:portrait) and (max-height:660px){
 #cgCard .cgBody[data-wide]{grid-template-rows:minmax(0,.81fr) minmax(0,1fr) minmax(0,1.29fr)}
 #cgCard .cgKit .cgMounts .cgMount{height:4em}
 #cgCard .cgReading .cgPhoto{height:3.3em;margin-bottom:.06em}
 #cgCard .cgReading h3{font-size:1.8em}
}
@media (orientation:landscape) and (max-height:344px){
 #cgCard .cgBody[data-wide] .cgPack:has(.cgKit)>.cgBay:first-child{min-height:6.1em}
 #cgCard .cgKit .cgMounts .cgMount{height:4.4em}
 #cgCard .cgKit{padding-block:.24em}
}
@media(max-width:355px){#cgCard .sfTop h2{font-size:1.64em}#cgCard .cgActions button{font-size:.95em}}
#cgCard .cgMount[data-mount=melee] strong{color:var(--grade)}
#cgCard .cgMount[data-mount=melee] svg{display:block;width:100%;height:100%;filter:drop-shadow(0 2px 1px #050c13)}
#cgCard .cgMount.cgSlot .cgProfile{position:static;background:none;padding:0}
#cgCard .cgKit .cgMounts .cgMount:nth-child(3)[data-mount=melee]{grid-column:1/-1;grid-template:1fr 1fr / minmax(0,1fr) 57%;height:max(3.65em,36px)}
#cgCard .cgMount:nth-child(3)[data-mount=melee] .cgProfile{grid-area:1/2/3/3}
#cgCard .mlRack{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.42em;margin-bottom:.55em}
#cgCard .mlRack button.cgIssue{border-bottom:2px solid var(--grade);margin:0;position:relative;grid-template:minmax(0,1fr) auto/minmax(0,1fr);font:1em var(--label);height:4.6em;padding:.24em .65em;gap:.08em}
#cgCard .mlRack button.cgIssue[aria-pressed=true]{background:var(--grain),linear-gradient(109deg,${kit.slot[0]},${kit.slot[1]});color:var(--gold)}
#cgCard .mlRack button.cgIssue:focus-visible{outline:2px solid var(--ice);outline-offset:-3px}
#cgCard .mlRack button span{position:absolute;bottom:.35em;right:.5em;color:var(--ice);font:1.15em/1 var(--label)}
#cgCard .mlRack button strong{padding-right:1em}
#cgCard .mlRack button[data-missing]{border-bottom-color:#526270}
#cgCard .mlRack button[data-missing] svg{opacity:.55}
#cgCard .mlRack button[data-missing]:not([aria-pressed=true]) strong{color:var(--muted)}
#cgCard .mlCopies{display:flex;gap:.37em;overflow-x:auto;scrollbar-width:thin;margin-bottom:.35em}
#cgCard .mlCopies:empty{display:none}
#cgCard .mlCopies button{font:1em var(--label);flex:1 0 auto;white-space:nowrap;padding:.36em .6em;min-height:30px;color:var(--grade);background:var(--plate);border:1px solid #536879;box-shadow:var(--raised)}
#cgCard .mlCopies button[aria-pressed=true]{background:color-mix(in srgb,var(--grade) 12%,#091622);border-color:var(--grade)}
#cgCard .mlCopies button .cgLock{position:relative;display:inline-block;top:auto;right:auto;margin-left:.6em}
#cgCard .mlCopies button:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
#cgCard .mlMissing{color:var(--gold);margin-bottom:.45em}
#cgCard .mlVs{margin-top:.6em;font:.95em/1.35 var(--label);color:var(--muted);overflow-wrap:anywhere}
#cgCard .mlVs b{display:block}
#cgCard .cgMelee .cgPhoto{height:4em;margin-bottom:.2em;padding:.14em 1.5em}
#cgCard .cgMelee h3{font-size:1.8em}
:is(#cgCard,#pause,#envoy) .mlStats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1em}
#cgCard .mlStats{margin-top:.48em;border-top:1px solid #3c5262;padding-top:.5em}
:is(#cgCard,#pause,#envoy) .mlStats h4{color:var(--gold);font:1.35em/1 var(--title);margin:0}
:is(#cgCard,#pause,#envoy) .mlStats section{display:grid;gap:.46em}
#cgCard .mlStats .sfReading{grid-template-columns:minmax(0,1fr) auto;gap:.29em}
#envoy .mkProduct .mlStats,#envoy .mkInspect .mlStats{margin-top:.6em;gap:1em}
#envoy .fxFocus .mkProduct .mlStats{padding:0 .68em .68em}
#envoy :is(.mkProduct,.mkInspect) .mlStats section{min-width:0;padding:0}
#envoy .mkSplit .mlStats h4{font:1.35em/1 var(--title);margin:0;color:var(--gold)}
#envoy .fxFocus .mlStats .sfReading{row-gap:.1em;grid-template-columns:1fr}
#envoy .fxFocus .mlStats .sfReading b{font-size:.96em}
#envoy .fxFocus .mlStats .sfReading small{font-size:.92em}
#envoy .fxFocus .mlStats .sfReading i{height:.25em}
@container (min-width:800px){
 #envoy .fxFocus .mlStats .sfReading{grid-template-columns:minmax(0,1fr) auto;gap:.2em}
 #envoy .fxFocus .mlStats .sfReading small{letter-spacing:normal}
}
#cgCard .mlStats .sfReading small{font-size:.9em;letter-spacing:normal}
#cgCard .mlStats .sfReading b{font-size:.95em}
#cgCard .mlStats .sfReading i{height:.26em}
@media(max-width:820px){
 #cgCard .mlStats{gap:.6em}
 #cgCard .mlRack button.cgIssue{padding-inline:.42em}
 #cgCard .mlRack button strong{font-size:1.1em;padding-right:.65em}
 #cgCard .mlRack button span{right:.23em}
}
@media(max-height:550px),(orientation:portrait) and (max-width:900px){
 #cgCard .cgMelee .cgPhoto,#cgCard .cgMelee h3,#cgCard .cgMelee p{display:none}
 #cgCard .mlCopies button{padding:.17em .45em;min-height:28px}
 #cgCard .mlCopies{margin-bottom:.1em}
 #cgCard .mlVs{margin-top:.3em}
 #cgCard .mlRack{gap:.3em;margin-bottom:.4em}
 #cgCard .mlRack button.cgIssue{height:3.7em;padding-block:.23em}
 #cgCard .mlStats section{gap:.25em}
 #cgCard .mlStats{margin-top:.1em;padding-top:.33em}
 #cgCard .mlStats .sfReading{gap:.15em}
}
@media(max-height:430px) and (orientation:landscape),(orientation:portrait) and (max-height:740px){
 #cgCard .cgMelee .cgLocation{display:none}
}
@media(orientation:portrait) and (max-width:900px){
 #cgCard .mlRack{grid-template-columns:repeat(4,minmax(0,1fr))}
}
@media(max-width:670px) and (orientation:landscape),(orientation:portrait) and (max-width:900px){
 #cgCard .mlRack button span{top:.18em;bottom:auto}
 #cgCard .mlRack button strong{padding-right:0}
 #cgCard .mlRack button:has(span) svg{width:86%}
}
@media(max-height:405px),(orientation:portrait) and (max-width:900px){
 #cgCard .mlRack{gap:.22em;margin-bottom:.28em}
 #cgCard .mlRack button.cgIssue{height:3.3em;padding-block:.15em}
 #cgCard .mlStats section{gap:.17em}
 #cgCard .mlStats .sfReading{gap:.07em}
}
@media(max-height:340px),(orientation:portrait) and (max-height:690px){
 #cgCard .mlVs{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:.6em}
 #cgCard .mlStats section{gap:0}
 #cgCard .mlStats h4{font-size:1.2em}
 #cgCard .mlCopies button{min-height:26px}
 #cgCard .mlStats .sfReading i{display:none}
}
@media(max-width:670px) and (orientation:landscape){
 #cgCard .mlStats{grid-template-columns:minmax(0,1fr) 4.5em;gap:.75em}
 #cgCard .mlStats>section+section small{position:absolute;clip-path:inset(50%)}
 #cgCard .mlStats>section+section b{grid-column:2}
 #cgCard .mlStats h4{text-align:right}
 #cgCard .mlStats .sfReading i{display:none}
 #cgCard .mlRack button.cgIssue{height:2.75em;padding-block:.14em;gap:0}
}
`;
