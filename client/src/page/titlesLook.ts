import { sealStyle } from './sealShield.ts';

// The Titles card's own layout. Its frame, title bar, buttons and focus are the inspections' (`starfarerStyle.ts`).
export const titlesLook = `${sealStyle}
#pause .ccActions{display:flex;gap:.5em;flex:none}
#pause .ccSlots i{font:.92em var(--small);color:var(--gold)}
#pause .ccActions .sfIdIcon{width:1em}
/* Earned, its page not opened yet. */
#pause .tiNew{display:block;flex:none;width:.6em;height:.6em;background:var(--gold);transform:rotate(45deg);box-shadow:0 0 .6em var(--gold);animation:tiNew 1.6s ease-in-out infinite}
@keyframes tiNew{50%{opacity:.35}}
#pause #tiCard{width:min(94vw,64em)}
/* As tall as its longest page, so nothing moves as the pages turn. */
#pause .tiBody{min-height:35.4em;display:grid;grid-template-columns:minmax(0,18.5em) minmax(0,1fr);gap:.66em;padding:.66em;background:linear-gradient(115deg,#273747,#0a121b 40%);align-items:start;align-content:start}
#pause .tiSeals{display:grid;gap:.4em}
#pause .tiSeals button{display:flex;justify-content:flex-start;gap:.85em;min-height:4.9em;padding:.45em .9em .45em .8em;text-align:left;background:var(--grain),#101d2b;border-color:#33475a}
#pause .tiSeals button>span:not(.tiShield){flex:1;min-width:0;display:grid;gap:.16em}
#pause .tiSeals b{font:1.36em/1.06 var(--title);letter-spacing:.014em;color:#b9c6d0;overflow-wrap:anywhere}
#pause .tiSeals [data-earned] b{color:#fff6e4}
#pause #tiCard .tiSeals small{color:#93a9b9;font-size:.78em}
#pause #tiCard .tiSeals [data-earned] small{color:var(--gold)}
#pause #tiCard .tiSeals [data-worn] small{color:var(--ice)}
#pause .tiSeals button[aria-pressed=true]{background:linear-gradient(100deg,#64482e,#272223);border-color:var(--gold);box-shadow:inset .2em 0 var(--gold)}
#pause .tiSeals .tiNew{position:absolute;right:.7em;top:.7em}
#pause .tiBar{height:.4em;background:#050c15;box-shadow:inset 0 0 0 1px #2c4155;overflow:hidden}
#pause .tiBar i{display:block;height:100%;background:linear-gradient(#ffd99a,#d69a48)}
#pause .tiPage{display:grid;gap:.66em;min-width:0}
#pause .tiHero{display:flex;align-items:center;gap:1.5em;padding:1.15em 1.5em;border:1px solid var(--line);box-shadow:var(--raised);background:linear-gradient(98deg,color-mix(in srgb,var(--cloth) 82%,#0a1520),#101c2a 72%)}
#pause .tiHero>.tiShield{width:6.1em}
#pause .tiAbout{flex:1;min-width:0}
#pause #tiCard .tiAbout>small{color:var(--gold);font-size:.92em}
#pause .tiAbout h3.ccRibbon{font-size:2.3em;margin:.16em 0 .34em;animation:tiWipe .15s ease-out}
@keyframes tiWipe{from{clip-path:inset(0 100% 0 0)}}
#pause .tiTotal{display:flex;justify-content:space-between;font:.92em var(--label);color:var(--muted);margin-bottom:.34em}
#pause .tiTotal b{font:1em var(--reading);color:var(--text)}
#pause .tiAbout>.tiBar{height:.62em}
#pause .tiAbout p{font-size:.96em;margin-top:.55em}
#pause .tiHero>.foAction{min-width:6.6em;justify-content:center}
#pause .tiTasks{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5em}
#pause .tiTasks li{display:grid;grid-template:auto 1fr auto/auto minmax(0,1fr) auto;column-gap:.85em;padding:.85em 1em .95em;min-height:6.1em;background:var(--grain),var(--plate);border:1px solid #33475a}
#pause .tiTasks b{font:1.3em/1.1 var(--title);color:#fff6e4}
#pause .tiTasks p{font-size:.98em;line-height:1.34;color:#c6d6de;margin:.2em 0 .6em;text-wrap:pretty}
#pause .tiTasks :is(p,.tiBar){grid-column:2/-1}
#pause .tiTasks li>span{font:1em var(--reading);color:var(--text);white-space:nowrap}
#pause .tiMark{width:.72em;height:.72em;margin:.22em .1em 0;border:.14em solid #7d93a4;transform:rotate(45deg)}
#pause .tiTasks [data-done]{border-color:#3c6d6b;background:var(--grain),#10272d}
#pause .tiTasks [data-done]>span{color:var(--ice)}
#pause .tiTasks [data-done] .tiBar i{background:linear-gradient(#97ffe0,#52ccb8)}
#pause .tiTasks [data-done] .tiMark{border-color:var(--ice);border-width:0 .2em .2em 0;width:.5em;height:.95em;margin:0 .25em 0 .2em}
@media(pointer:coarse){#pause :is(#tiOpen,#tiClose,.tiSeals button,.tiHero>.foAction){min-height:44px}}
@media(max-height:540px) and (min-width:591px) and (min-aspect-ratio:5/4){
 #pause #tiCard{width:min(96vw,68em);max-height:96dvh}
 #pause #tiCard .sfTop{min-height:3.1em}
 #pause .tiBody{min-height:29.4em;grid-template-columns:minmax(0,16em) minmax(0,1fr);gap:.5em;padding:.5em}
 #pause .tiSeals{gap:.3em}
 #pause .tiSeals button{min-height:3.7em;padding-block:.25em}
 #pause .tiSeals .tiShield{width:2.2em}
 #pause .tiHero{gap:1.1em;padding:.6em 1em}
 #pause .tiHero>.tiShield{width:4.4em}
 #pause .tiAbout h3.ccRibbon{font-size:1.9em;margin:.1em 0 .2em}
 #pause .tiAbout p{margin-top:.3em}
 #pause .tiTasks{gap:.36em}
 #pause .tiTasks li{min-height:4.9em;padding:.5em .75em .6em}
 #pause .tiTasks p{margin:.12em 0 .4em}
}
@media(max-width:590px),(max-aspect-ratio:4/5){
 #pause .tiBody{min-height:64em;grid-template-columns:minmax(0,1fr);gap:.55em;padding:.55em}
 #pause .tiSeals{grid-template-columns:repeat(3,minmax(0,1fr));gap:.36em}
 #pause .tiSeals button{flex-direction:column;gap:.35em;min-height:0;padding:.55em .3em .6em;text-align:center}
 #pause .tiSeals button>span:not(.tiShield){flex:none;width:100%;justify-items:center}
 #pause .tiSeals b{font-size:1.14em}
 #pause .tiSeals .tiBar{width:84%;margin-top:.2em}
 #pause .tiSeals button[aria-pressed=true]{box-shadow:inset 0 -.2em var(--gold)}
 #pause .tiHero{flex-wrap:wrap;gap:.8em 1em;padding:.85em 1em}
 #pause .tiHero>.tiShield{width:4.5em}
 #pause .tiAbout h3.ccRibbon{font-size:1.8em}
 #pause #tiCard .tiHero>.foAction{flex:1 0 100%}
 #pause .tiTasks{grid-template-columns:minmax(0,1fr)}
 #pause .tiTasks li{min-height:0;padding:.7em .85em .8em}
}
`;
