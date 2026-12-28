// Both hosts use the Starfarer surface, type, inspection bar, rarity frames and focus ring.
export const cargoStyle = `
#cgCard{--cell:clamp(27px,min(4.5vw,6.1dvh),84px);--u:1px;box-sizing:border-box;position:fixed;inset:0;margin:auto;padding:0;
 width:min(95vw,86em);height:min(93dvh,55em);max-width:calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 12px);max-height:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 8px);
 font:clamp(11px,min(1.18vw,1.85dvh),26px)/1.3 Space,sans-serif;text-align:left;letter-spacing:normal;text-transform:none;color:var(--text);
 background:radial-gradient(circle at 35% -20%,#213645,transparent 65%),#09141f;border:1px solid #8095a4;
 box-shadow:0 0 0 3px #030911,0 4px #284055,0 1.45em 4.8em #000e;overflow:hidden;overscroll-behavior:contain}
#cgCard{grid-template-rows:auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr)}
#cgCard[open]{display:grid}
#cgCard::backdrop{background:#01050bd9;backdrop-filter:blur(4px)}
#cgCard .sfTop{display:flex;align-items:center;justify-content:space-between;min-width:0;padding:.45em 1em;min-height:3.5em}
#cgCard .sfTop h2{margin:0;white-space:nowrap;display:flex;align-items:center;gap:.38em;font:2em var(--title);letter-spacing:.02em;text-transform:uppercase}
#cgCard #cgClose{padding:0 .85em;min-height:max(2.3em,32px);background:var(--plate);color:var(--text);border:1px solid #576e83;font:1em Space,sans-serif}
#cgCard p{font:1em/1.36 Space,sans-serif;letter-spacing:normal;margin:.5em 0;color:var(--text)}
#cgCard .cgReading summary{font:1em/1.38 Space,sans-serif;letter-spacing:normal}
#cgCard .cgPack .cgGrid{width:100%}
#cgCard .sfIdIcon{height:.7em;width:1.05em;color:var(--gold)}
#cgCard .cgBody{display:grid;grid-template-columns:1fr 1fr .9fr;min-height:0;gap:1em;padding:1em}
#cgCard .cgBody[data-wide]{grid-template-columns:10fr 7fr 8fr}
#cgCard .cgBody[data-solo]{grid-template-columns:1fr 1fr;padding-inline:9%}
#cgCard .cgBody:not([data-wide]) .cgGrid{--cell:min(7.8vw,10.2dvh);margin-inline:auto}
#cgCard .cgBody:not([data-wide]) .cgBay{background:var(--grain),linear-gradient(160deg,#172b3c,#0a1520)}
#cgCard .cgBody>*{min-width:0;min-height:0}
#cgCard .cgPack{display:flex;flex-direction:column;gap:1em;overflow:auto}
#cgCard .cgBay,#cgCard .cgInfo{background:var(--grain),linear-gradient(120deg,#122131,#0c1926);border:1px solid #344d62;box-shadow:var(--raised);padding:.8em;min-height:0;display:flex;flex-direction:column;gap:.6em}
#cgCard .cgPack .cgBay{flex:1}
#cgCard .cgPack [data-fixed]{flex:0 0 auto}
#cgCard .cgPack [data-fixed] .cgGrid{width:min(100%,calc(5*var(--cell)))}
#cgCard .cgRail,#cgCard .cgBar{display:flex;align-items:center;justify-content:space-between;gap:.5em}
#cgCard .cgRail strong,#cgCard h3{font:1.65em/1.05 var(--title);color:var(--text);text-transform:uppercase;overflow-wrap:anywhere}
#cgCard .cgRail strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#cgCard .cgBar{min-width:0;background:#101f2e;border-top:1px solid #395167;padding:.7em 1.25em;color:var(--muted)}
#cgCard .cgBar span{min-width:0;overflow-wrap:anywhere}
#cgCard .cgBar b{flex:none}
#cgCard .cgCapacity{flex:none;height:4px;background:#040b11;box-shadow:0 1px #a5c3d32a}
#cgCard .cgCapacity i{display:block;height:100%;background:linear-gradient(90deg,#428980,#97ede1)}
#cgCard .cgCapacity[data-full] i{background:var(--gold)}
#cgCard .cgGrid[data-empty]:after{content:'Empty';pointer-events:none;position:absolute;inset:0;display:grid;place-items:center;font:1em var(--small);letter-spacing:.09em;text-transform:uppercase;color:#91aabe}
#cgCard .cgBar b,#cgCard .cgInfo b{color:var(--ice);font:1em var(--small);white-space:nowrap}
#cgCard .cgPaper{margin:0 0 .72em;padding:.38em .6em .45em;border-left:.2em solid var(--gold);color:var(--text);font:1.02em/1.32 Space;background:var(--grain),#142334;overflow-wrap:anywhere}
#cgCard .cgPaper strong{display:block;font:600 1em Space;color:var(--gold);margin-bottom:.18em}
#cgCard .cgScroll{overflow:auto;overscroll-behavior:contain;min-height:0;scrollbar-width:thin}
#cgCard small{font:.92em/1.35 var(--small);color:var(--muted);letter-spacing:.02em}
#cgCard .cgRail small{white-space:nowrap}
:is(#cgCard,#pause .cgMini) .cgGrid{position:relative;display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));grid-template-rows:repeat(var(--rows),minmax(0,1fr));width:min(100%,calc(var(--cols)*var(--cell)));aspect-ratio:var(--cols)/var(--rows);
 background:linear-gradient(to right,#324658 1px,transparent 1px) 0 0/calc(100% / var(--cols)) 100%,linear-gradient(#324658 1px,transparent 1px) 0 0/100% calc(100% / var(--rows)),#060e17;box-shadow:inset -1px -1px #344858}
:is(#cgCard,#pause .cgMini) button.cgSlot{position:relative;min-width:0;min-height:0;height:auto;width:auto;margin:2px;border:1px solid color-mix(in srgb,var(--grade) 56%,#102233);
 background:radial-gradient(ellipse at 46% 37%,color-mix(in srgb,var(--grade) 15%,#17293c),#101c2b 88%);padding:0;user-select:none;overflow:hidden;cursor:grab;display:block;box-shadow:var(--raised);border-radius:0;clip-path:none}
#cgCard .cgSlot[data-ready]:before{content:'▲';font:.8em var(--small);position:absolute;top:.28em;left:.44em;background:#0a141b;color:var(--gold);z-index:3}
#cgCard .cgSlot{touch-action:pan-y}
#cgCard button.cgSlot[data-drag]{opacity:.5;cursor:grabbing}
#cgCard [data-fixed] button.cgSlot{cursor:pointer}
:is(#cgCard,#pause .cgMini) .cgSlot:is(:focus-visible,[aria-pressed=true]){outline:2px solid var(--gold);outline-offset:-2px;box-shadow:inset 0 0 .9em #ffcc6640,var(--raised)}
:is(#cgCard,#pause .cgMini) .cgSlot :is(span,b){position:absolute;z-index:3;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--grade);bottom:0;left:0;line-height:1.1;font:.83em var(--small);background:#050a10da;padding:0 .3em;letter-spacing:.02em}
:is(#cgCard,#pause .cgMini) .cgSlot b{right:0;left:auto;padding:0 1px;letter-spacing:0}
#cgCard .cgSlot b::before{content:'×'}
:is(#cgCard,#pause .cgMini) .cgArt{position:absolute;inset:2%;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;pointer-events:none}
:is(#cgCard,#pause .cgMini) :is(.cgSlot,.cgDrop){container-type:size}
:is(#cgCard,#pause .cgMini) .cgArt>svg,#cgCard .cgPhoto>svg{display:block;filter:drop-shadow(0 2px 1px #01081299)}
:is(#cgCard,#pause .cgMini) .cgSlot[data-kind=weapon] .cgArt,#cgCard .cgPhoto:has(.mkGun){filter:brightness(1.13)}
:is(#cgCard,#pause .cgMini) .cgSlot[data-kind=weapon] .cgArt{inset:4%}
#cgCard .cgSlot:has(span) .cgArt{bottom:max(6%,.83em)}
#cgCard .cgSlot:has(b) .cgArt:not([data-turn]){bottom:10%}
#cgCard .cgSlot[data-kind=alloy] .cgArt:not([data-turn]){inset:-16% 8% -11% 0}
#cgCard .cgSlot[data-kind=alloy] .cgArt[data-turn]{height:127cqw;width:90cqh;top:45%}
#cgCard .cgSlot:has(b) b{font-size:clamp(9px,.86em,20px);line-height:1.15;background:#050b13ed;color:var(--text);box-shadow:-1px -1px #99b6ce33}
#cgCard .cgSlot[data-kind=weapon]{background:radial-gradient(ellipse,color-mix(in srgb,var(--grade) 22%,#273647),#162332 88%)}
#cgCard .cgArt:has(.mkGun),#cgCard .cgPhoto:has(.mkGun){isolation:isolate}
:is(#cgCard,#pause .cgMini) .cgArt:has(.mkGun):before,#cgCard .cgPhoto:has(.mkGun):before{content:'';position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse,#94adbc33,transparent 76%)}
:is(#cgCard,#pause .cgMini) :is(.cgSlot,.cgDrop) .cgArt[data-turn]{inset:50% auto auto 50%;width:94cqh;height:94cqw;transform:translate(-50%,-50%) rotate(90deg)}
:is(#cgCard,#pause .cgMini) .mkGun{display:block;image-rendering:pixelated;width:100%;height:100%;background-size:contain;background-position:center;background-repeat:no-repeat}
:is(#cgCard,#pause .cgMini) .cgArt svg,#cgCard .cgPhoto svg{width:100%;height:100%;max-height:100%;max-width:100%;margin:0}
:is(#cgCard,#pause .cgMini) .cgLock{position:absolute;z-index:3;right:3px;top:6px;width:.75em;height:.6em;background:#ffce79;box-shadow:0 0 0 1px #101923}
:is(#cgCard,#pause .cgMini) .cgLock:after{position:absolute;content:'';bottom:100%;left:12%;width:76%;height:80%;border:2px solid #ffce79;border-bottom:none;border-radius:1em 1em 0 0;box-sizing:border-box}
#cgCard .cgDrop{position:absolute;pointer-events:none;overflow:hidden;background:#d9685855;box-shadow:inset 0 0 0 2px #f99480;z-index:5}
#cgCard .cgDrop[data-valid]{background:#74dfd961;box-shadow:inset 0 0 0 2px var(--ice)}
#cgCard .cgReading{flex:1;min-height:0;overflow:auto;padding-right:.35em;scrollbar-width:thin}
#cgCard .cgPhoto{position:relative;grid-template:minmax(0,1fr)/minmax(0,1fr);margin:0 0 .7em;height:clamp(4em,16dvh,10em);padding:.6em;display:grid;place-items:center;background:var(--rings),radial-gradient(ellipse,#203544,#091320);box-shadow:var(--socket);border-bottom:2px solid var(--grade)}
#cgCard .cgPhoto:has(svg){overflow:hidden}
#cgCard .cgPhoto[data-kind=alloy] svg,#cgCard .cgPhoto[data-kind=ammo] svg{max-height:130%;height:130%}
#cgCard .cgReading h3{font-size:2em;margin:.13em 0}
#cgCard .cgReading p,#cgCard .cgVacant p{color:#b4c6d3;line-height:1.38;margin:.45em 0}
#cgCard .cgReading .cgRail{margin:.62em 0 .38em}
#cgCard .cgLocation{font:.9em var(--small);color:var(--ice);letter-spacing:.035em;text-transform:uppercase;margin-bottom:.55em}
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
#cgCard .cgActions{display:grid;grid-template-columns:1fr 1fr;gap:.5em}
#cgCard .cgActions button{display:flex;align-items:center;justify-content:center;min-height:max(2.65em,34px);padding:.42em .55em;box-shadow:var(--raised);font:1em Space,sans-serif;border:1px solid #577081;background:var(--plate);color:var(--text)}
#cgCard .cgActions button:disabled{opacity:.5}
#cgCard .cgActions [data-do=transfer]{border-color:#70beb9;background:#1a4245;color:#b7fff3}
#cgCard .cgActions :is([data-do=dismantle],[data-do=confirm]){color:#ffc2a0;border-color:#805951}
#cgCard .cgActions :is(p,:nth-child(odd):has(+p)){grid-column:1/-1}
#cgCard .cgActions p{margin:0}
#cgCard .cgActions button:enabled:is(:hover,:focus-visible){outline:2px solid var(--gold);outline-offset:-2px}
#pause .pPack:has(.cgMini) .pGear{flex:1.1}
#pause .cgMini{container-type:size;flex:1;min-height:5.7em}
#pause .cgMini .cgCapacity,#pause .cgMini .cgRail,#pause .cgMini .cgSlot :is(span,b){display:none}
#pause .cgMini .cgGrid{--cell:min(100cqh/var(--rows),100cqw/var(--cols));margin:auto}
#pause .cgMini button.cgSlot{margin:1px;cursor:pointer}
#pause .cgMini .cgArt{inset:1%}
@media (max-height:550px),(max-width:900px){
 #cgCard{width:98vw;height:96dvh;--cell:min(4.25vw,7dvh)}
 #cgCard .cgBody{gap:.55em;padding:.55em;grid-template-columns:1fr 1fr 1.1fr}
 #cgCard .cgBody[data-wide]{grid-template-columns:9fr 7fr 8fr}
 #cgCard .cgBay,#cgCard .cgInfo{padding:.55em;gap:.42em}
 #cgCard .sfTop{padding:.2em .8em;min-height:2.8em}
 #cgCard .cgReading .cgPhoto{height:4em;margin-bottom:.4em}
 #cgCard .cgReading .cgRail{flex-wrap:wrap;gap:.22em}
 #cgCard .cgActions button{padding:.32em .27em}
 #cgCard .cgBar{padding:.42em .9em}
 #cgCard .cgRail strong{font-size:1.32em}
 #cgCard .cgActions{gap:.35em}
 #cgCard .cgPack{gap:.5em}
 #cgCard .cgPack .cgGrid{width:min(100%,calc(var(--cols)*min(4.6vw,8dvh)))}
 #cgCard .cgBody .cgSlot b{font-size:.79em}
 #cgCard .cgBody .cgSlot b::before{content:none}
}
@media (orientation:portrait) and (max-width:900px) {
 #cgCard{height:97dvh;font-size:clamp(11px,3.05vw,17px);--cell:5.3vw}
 #cgCard .cgBody,#cgCard .cgBody[data-wide]{grid-template-columns:1fr 1fr;grid-template-rows:minmax(0,1.15fr) minmax(0,1fr)}
 #cgCard .cgBody:not([data-wide]){grid-template-rows:minmax(0,.75fr) minmax(0,1fr)}
 #cgCard .cgBody[data-wide]{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) minmax(0,.85fr) minmax(0,1.25fr)}
 #cgCard .cgBody[data-wide]>.cgBay .cgGrid{width:100%}
 #cgCard .cgBody[data-wide] .cgPack{flex-direction:row;min-height:0;overflow:hidden}
 #cgCard .cgBody[data-wide] .cgPack .cgBay{min-width:0;flex:1}
 #cgCard .cgBody[data-wide] .cgPack .cgGrid{width:min(100%,calc(var(--cols) * 4.3dvh));margin-inline:auto}
 #cgCard .cgBody[data-wide] .cgBay>.cgRail{flex-direction:row;align-items:center}
 #cgCard .cgBody[data-wide] .cgBay>.cgRail strong{white-space:nowrap}
 #cgCard .cgBody[data-solo]{grid-template-columns:1fr;padding-inline:5%}
 #cgCard .cgInfo{grid-column:1/-1}
 #cgCard .sfTop .sfWing{display:none}
 #cgCard .cgBay>.cgRail{align-items:start;flex-direction:column;gap:.15em}
 #cgCard .cgBay>.cgRail strong{white-space:normal}
 #cgCard .cgPack .cgGrid{width:100%}
 #cgCard .cgReading .cgPhoto{float:right;width:40%;height:5em;margin:0 .1em .4em .4em}
 #cgCard .cgSlot span{display:none}
 #cgCard .cgReading .cgStats .sfReading{grid-template-columns:minmax(0,1fr) auto;gap:.3em}
 #cgCard .cgReading .cgStats .sfReading small{font-size:.82em}
 #cgCard .cgReading .cgStats .sfReading b{font-size:.95em}
 #cgCard .cgActions button,#cgCard #cgClose{min-height:40px}
 #cgCard .cgActions{grid-template-columns:1fr 1fr}
}
@media(max-height:430px) and (orientation:landscape){
 #cgCard .cgActions button,#cgCard #cgClose{min-height:30px}
 #cgCard .cgReading .cgPhoto{float:right;width:39%;height:3.7em;margin:0 .13em .5em .4em}
 #cgCard .cgReading .cgRail{clear:both}
 #cgCard .cgReading .cgStats .sfReading{grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.3em}
 #cgCard .cgReading .cgStats .sfReading small{font-size:.82em}
 #cgCard .cgReading .cgStats .sfReading b{font-size:.92em}
 #cgCard .cgLocation{font-size:.84em;margin-bottom:.32em}
 #cgCard .cgBar{font-size:.96em}
 #cgCard .cgPack [data-fixed] .cgGrid{width:min(100%,calc(5*5.9dvh))}
}
#cgCard .cgSlot b[data-compact]{font-size:min(1em,28cqw);padding-inline:.12em;letter-spacing:0}
#cgCard .cgSlot b[data-compact]::before{content:none}
@container (max-width:32px){
 #cgCard .cgBody .cgSlot:has(b) b{font-size:min(10px,42cqw);padding-inline:.1em;letter-spacing:0;line-height:1.05}
 #cgCard .cgSlot b::before{content:none}
 #cgCard .cgBody .cgSlot:has(b) b[data-compact]{font-size:0}
 #cgCard .cgSlot b[data-compact]::after{content:attr(data-compact);font:min(10px,44cqw)/1.05 var(--small)}
 #cgCard .cgSlot .cgLock{right:1px;top:4px;width:7px;height:5px}
 #cgCard .cgSlot .cgLock:after{border-width:1px}
}
@media(max-width:355px){#cgCard .sfTop h2{font-size:1.64em}#cgCard .cgActions button{font-size:.95em}}
`;
