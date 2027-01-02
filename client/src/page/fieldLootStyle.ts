import { UI_ENTER } from '../platform/uiMotion.ts';

// The native dialog owns input, but the game remains visible above and beside the two holds.
// Fit both grids at one pitch so an item keeps its size when lifted across the divider.
export const fieldLootStyle = `
#panel.view-paused.view-loot{background:none}
#panel.view-loot #pause{display:contents}
#panel.view-loot #pause:before{content:none}
.view-loot #cgCard::backdrop{background:linear-gradient(transparent 22%,#01071117 55%,#02060f55);backdrop-filter:none}
.view-loot #cgCard{
 --room:calc(100vw - env(safe-area-inset-right) - env(safe-area-inset-left) - 2em);
 --high:calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom));
 --gap:.9em;--read:19em;--extra:calc(12.1em + max(0px,34px - 2.05em));
 --cell:clamp(30px,min(3.4em,(var(--room) - var(--read) - 6 * var(--gap)) / (var(--source-cols) + var(--pack-cols)),
   (var(--high) * .64 - var(--extra)) / var(--depth)),70px);
 font-size:clamp(13px,min(1vw,1.74dvh),22px);width:min(var(--room),calc((var(--source-cols) + var(--pack-cols)) * var(--cell) + var(--read) + 6 * var(--gap) + 5px));
 height:min(calc(var(--high) * .67),calc(var(--depth) * var(--cell) + var(--extra)));
 margin:auto auto 4dvh;border:1px solid #658092;background:var(--grain),linear-gradient(125deg,#112334f7,#091522f7 67%);
 box-shadow:0 0 0 2px #01091299,0 .6em 2.2em #0009;
}
.view-loot #cgCard .sfTop{min-height:0;padding:.35em var(--gap);gap:.95em;background:linear-gradient(110deg,#203549d9,#122333bf 55%,#0f1c28de);box-shadow:inset 0 1px #cceaff24}
.view-loot #cgCard .sfTop h2{font-size:1.66em;gap:.55em;letter-spacing:.04em}
.view-loot #cgCard .sfTop h2 svg{height:1em;width:1em}
.view-loot #cgCard .sfTop .sfWing{display:flex}
.view-loot #cgCard .sfWing svg{width:1.6em;height:1.28em}
.view-loot #cgCard #cgClose{order:2;min-height:max(2.28em,34px);border:0;background:none;box-shadow:none;letter-spacing:.07em;padding-inline:.46em;font-size:.9em}
.view-loot #cgCard #cgClose:is(:hover,:focus-visible){color:var(--gold);background:#324959}
.view-loot #cgCard .pPaused{margin:0;border:0;padding:.12em 0;box-shadow:none;background:none;letter-spacing:.08em;white-space:nowrap;font-size:.84em}
.view-loot #cgCard .pPaused[data-live]{color:var(--ice)}
.view-loot #cgCard .pPaused[data-return]{color:#ffd8ba;background:#612c1e;padding:.32em .46em}
.view-loot #cgCard .cgBody:not([data-solo]){
 grid-template-columns:calc(var(--source-cols)*var(--cell) + 2 * var(--gap) + 1px) calc(var(--pack-cols)*var(--cell) + 2 * var(--gap) + 1px) minmax(0,1fr);
 grid-template-rows:minmax(0,1fr);padding:0;gap:0
}
.view-loot #cgCard .cgBody :is(.cgBay,.cgInfo){padding:var(--gap);border:none;box-shadow:none;gap:.53em;background:none}
.view-loot #cgCard .cgBody .cgBay{border-right:1px solid #8caac53b}
.view-loot #cgCard .cgBody .cgInfo{background:#040b1480}
.view-loot #cgCard .cgBay>.cgRail{display:flex;flex-flow:row nowrap;align-items:center;gap:.2em}
.view-loot #cgCard .cgBay>.cgRail strong{padding:0 .14em 0 0;line-height:1.1;font-size:1.42em;text-transform:uppercase;letter-spacing:.025em}
.view-loot #cgCard .cgBay>.cgRail strong:before,.view-loot #cgCard .cgBay>.cgRail small:before{content:none}
.view-loot #cgCard .cgBay>.cgRail small{font-size:0;padding:0}
.view-loot #cgCard .cgBay>.cgRail small:after{font:clamp(10px,min(.85vw,1.48dvh),18.7px)/1 var(--reading);letter-spacing:-.02em;content:attr(data-used);content:attr(data-used)/""}
.view-loot #cgCard .cgCapacity{height:3px}
.view-loot #cgCard .cgBay[data-active] .cgCapacity i{background:var(--gold)}
.view-loot #cgCard .cgBody .cgScroll{flex:0 1 auto}
.view-loot #cgCard .cgGrid{box-shadow:inset -1px -1px #344858;background-color:#040c15b3}
.view-loot #cgCard .cgGrid button.cgSlot{margin:1px;box-shadow:inset 0 1px #e3f2ff16}
.view-loot #cgCard .cgGrid button.cgSlot[aria-pressed=true]{box-shadow:inset 0 0 1.2em #ffaf353d}
.view-loot #cgCard .cgBay .cgMoney[data-funds]{display:flex;align-items:center;justify-content:space-between;flex:none;gap:.12em;position:static;height:auto;margin:0;padding:0;box-shadow:none;background:none;border:0;flex-wrap:wrap}
.view-loot #cgCard .cgMoney[data-funds]>div{padding:0;gap:.28em;border:0}
.view-loot #cgCard .cgMoney dt span{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
.view-loot #cgCard .cgMoney svg{width:1.55em;height:1.55em}
.view-loot #cgCard .cgMoney dd{font-size:.96em}
.view-loot #cgCard button[data-cargo-tool]{margin-top:auto}
.view-loot #cgCard .cgReading{padding-right:.16em;overscroll-behavior:contain;scrollbar-color:#678697 #101b27}
.view-loot #cgCard .cgReading .cgPhoto{height:4.05em;margin:0 0 .4em;border-bottom-width:1px;padding:.38em;background:var(--rings),radial-gradient(ellipse,#293e4f,#101e2d 72%)}
.view-loot #cgCard .cgReading .cgPhoto>span{font-size:.7em}
.view-loot #cgCard .cgReading h3{font-size:1.86em;margin:.09em 0 .18em}
.view-loot #cgCard .cgReading p{font-size:.97em;line-height:1.3;margin:.26em 0}
.view-loot #cgCard .cgReading .cgLocation{font-size:.82em;letter-spacing:.06em;text-transform:uppercase;margin:0 0 .45em}
.view-loot #cgCard .cgReading .cgPlan{margin:.32em 0;padding:.28em .45em}
.view-loot #cgCard .cgActions{gap:.35em;padding:.4em 0 0;flex-shrink:0}
.view-loot #cgCard .cgActions button{padding:.25em;min-height:max(34px,2.55em)}
.view-loot #cgCard .cgActions p{font-size:.9em}
.view-loot #cgCard .cgBar{font-size:.9em;line-height:1.2;padding:.55em 1em;color:#b8cfdb;background:#11202dde}
.view-loot #cgCard .cgBar b{letter-spacing:.055em;text-transform:uppercase;font-size:.9em}
@media(pointer:coarse){
 .view-loot #cgCard{--extra:calc(9.9em + 46px)}
 .view-loot #cgCard #cgClose,.view-loot #cgCard button[data-cargo-tool],.view-loot #cgCard .cgActions button{min-height:40px}
}
@media(orientation:landscape) and (max-height:660px), (orientation:landscape) and (max-width:850px){
 .view-loot #cgCard{
  --gap:.56em;--read:17.6em;--extra:calc(7.6em + 41px);--room:calc(100vw - env(safe-area-inset-right) - env(safe-area-inset-left) - 18px);
  --cell:clamp(26px,min(3.25em,(var(--room) - var(--read) - 6 * var(--gap)) / (var(--source-cols) + var(--pack-cols)),
    (var(--high) * .75 - var(--extra)) / var(--depth)),48px);
  height:min(calc(var(--high) * .87),calc(var(--depth)*var(--cell) + var(--extra)));
  font-size:clamp(12px,min(1.52vw,3.14dvh),13px);margin-bottom:2dvh
 }
 .view-loot #cgCard .sfTop{padding:.15em var(--gap);gap:.55em}
 .view-loot #cgCard .sfTop h2{font-size:1.44em}
 .view-loot #cgCard .cgBody :is(.cgBay,.cgInfo){gap:.35em}
 .view-loot #cgCard .cgBay>.cgRail strong{font-size:1.25em;white-space:normal}
 .view-loot #cgCard .cgReading .cgPhoto{float:right;width:33%;height:3.75em;margin:0 .08em .4em .28em}
 .view-loot #cgCard .cgReading .cgLocation{font-size:.81em;letter-spacing:.025em;margin-bottom:.2em}
 .view-loot #cgCard .cgReading .cgPhoto span{display:none}
 .view-loot #cgCard .cgReading .cgPhoto[data-kind=weapon]{width:30%}
 .view-loot #cgCard .cgReading .cgRail{margin:.32em 0 .18em}
 .view-loot #cgCard .cgReading p{line-height:1.25;margin:.21em 0}
 .view-loot #cgCard .cgReading h3{font-size:1.55em}
 .view-loot #cgCard .cgReading .cgPlan{margin:.3em 0}
 .view-loot #cgCard .cgBar{padding:.35em .6em}
 .view-loot #cgCard .cgActions{gap:.26em;padding-top:.3em}
 .view-loot #cgCard #cgClose,.view-loot #cgCard button[data-cargo-tool],.view-loot #cgCard .cgActions button{min-height:34px}
}
@media(orientation:landscape) and (max-width:710px){
 .view-loot #cgCard{--read:32vw;--gap:.42em;--extra:calc(7em + 56px)}
 .view-loot #cgCard .cgBay>.cgRail strong{font-size:1.2em}
 .view-loot #cgCard .cgActions button{font-size:.93em}
 .view-loot #cgCard .cgReading p{margin:.12em 0}
 .view-loot #cgCard .cgMoney svg{width:1.4em;height:1.4em}
}
@media(orientation:portrait){
 .view-loot #cgCard{
  --gap:.64em;--room:min(95vw,44em);
  --cell:max(24px,min(5.7dvh,(var(--room) - 4 * var(--gap) - 5px) / (var(--source-cols) + var(--pack-cols))));
  font-size:clamp(12px,2.9vw,17px);width:var(--room);height:min(77dvh,calc(30em + 72vw));margin-bottom:3dvh
 }
 .view-loot #cgCard .cgBody:not([data-solo]){grid-template-columns:calc(50% + (var(--source-cols) - var(--pack-cols)) * var(--cell) / 2) minmax(0,1fr);grid-template-rows:minmax(0,1.13fr) minmax(0,1fr)}
 .view-loot #cgCard .cgBody .cgBay{border-bottom:1px solid #72839263}
 .view-loot #cgCard .cgInfo{grid-column:1/-1}
 .view-loot #cgCard .cgReading .cgPhoto{float:right;width:32%;margin:0 .18em .42em .55em}
 .view-loot #cgCard .sfTop .sfWing{display:none}
 .view-loot #cgCard .cgBay>.cgRail{align-items:start;flex-direction:column}
 .view-loot #cgCard .cgBay>.cgRail strong{max-width:100%}
 .view-loot #cgCard .sfTop{gap:.4em}
 .view-loot #cgCard .sfTop:has([data-return]) h2{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 .view-loot #cgCard #cgClose{margin-left:auto}
 .view-loot #cgCard .sfTop h2{font-size:1.32em}
}
@media(prefers-reduced-motion:no-preference){
 body:not([data-steady],[data-reduced-motion]) .view-loot #cgCard[open]{transition:opacity ${UI_ENTER}s ease-out,translate ${UI_ENTER}s ease-out}
 @starting-style{.view-loot #cgCard[open]{opacity:0;translate:0 .55em}}
}
`;
