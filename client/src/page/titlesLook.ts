// The Titles card's own layout. Its frame, title bar, buttons and focus are the inspections' (`starfarerStyle.ts`).
export const titlesLook = `
#pause .ccActions{display:flex;gap:.5em;flex:none}
/* The buttons go under a homeworld they would leave no room for. */
#pause .ccProfile .sfOrigin{flex-wrap:wrap}
#pause .ccProfile .sfOrigin>div:first-child{flex:1 1 4.9em}
#pause .ccActions .sfIdIcon{width:1em}
/* Earned, its page not opened yet. */
#pause .tiNew{display:block;flex:none;width:.6em;height:.6em;background:var(--gold);transform:rotate(45deg);box-shadow:0 0 .6em var(--gold);animation:tiNew 1.6s ease-in-out infinite}
@keyframes tiNew{50%{opacity:.35}}
#pause #tiCard{width:min(94vw,64em);scroll-padding-top:4em}
/* As tall as its longest page, so nothing moves as the pages turn. */
#pause .tiBody{min-height:36.6em;display:grid;grid-template-columns:minmax(0,18.5em) minmax(0,1fr);gap:.66em;padding:.66em;background:linear-gradient(115deg,#273747,#0a121b 40%)}
#pause .tiSeals{display:grid;grid-auto-rows:1fr;gap:.4em}
#pause .tiSeals button{display:flex;justify-content:flex-start;gap:.85em;min-height:4.9em;padding:.45em .9em .45em .8em;text-align:left;background:var(--grain),#101d2b;border-color:#33475a}
#pause .tiSeals canvas{image-rendering:auto;flex:none;width:3.25em;aspect-ratio:5/6;filter:drop-shadow(0 .14em .14em #0008)}
#pause .tiSeals button>span{flex:1;min-width:0;display:grid;gap:.16em}
#pause .tiSeals b{font:1.36em/1.06 var(--title);letter-spacing:.014em;color:#b9c6d0;overflow-wrap:anywhere}
#pause .tiSeals [data-earned] b{color:#fff6e4}
#pause #tiCard .tiSeals small{display:flex;justify-content:space-between;gap:.6em;color:#93a9b9;font-size:.78em}
#pause #tiCard .tiSeals [data-earned] small{color:var(--gold)}
#pause #tiCard .tiSeals [data-worn] small{color:var(--ice)}
#pause #tiCard .tiSeals [aria-pressed=true]:not([data-earned]) :is(small,small i){color:#c6d6de}
#pause .tiSeals button[aria-pressed=true]{background:linear-gradient(100deg,#64482e,#272223);border-color:var(--gold);box-shadow:inset .2em 0 var(--gold)}
#pause .tiSeals small i{font:1.05em var(--reading);letter-spacing:0;color:var(--muted)}
#pause .tiSeals .tiNew{position:absolute;right:.7em;top:.7em}
#pause .tiBar{--fill:linear-gradient(#ffd99a,#d69a48);display:flex;gap:2px;height:.44em}
#pause .tiBar i{flex:1;background:var(--fill) 0/var(--share) 100% no-repeat #050c15;box-shadow:inset 0 0 0 1px #2c4155}
#pause .tiPage{display:grid;grid-template-rows:auto 1fr;gap:.66em;min-width:0}
#pause .tiHero{display:flex;align-items:center;gap:1.5em;padding:1.15em 1.5em;border:1px solid var(--line);box-shadow:var(--raised);background:linear-gradient(98deg,color-mix(in srgb,var(--cloth) 82%,#0a1520),#101c2a 72%)}
#pause .tiSeal{position:relative;flex:none;width:7.3em;filter:drop-shadow(0 .3em .3em #0009)}
#pause .tiSeal canvas{image-rendering:auto;display:block;width:100%;aspect-ratio:5/6}
#pause .tiSeal canvas+canvas{position:absolute;inset:0;animation:tiGild .62s .16s cubic-bezier(.16,1,.3,1) backwards}
@keyframes tiGild{from{clip-path:inset(0 0 100% 0)}to{clip-path:inset(0)}}
/* A glint crosses an earned one, a pixel of the drawing at a time, and rests off it. */
#pause .tiGlint{position:absolute;inset:0;clip-path:polygon(10% 8%,38% 8%,38% 2%,62% 2%,62% 8%,90% 8%,98% 15%,98% 60%,94% 73%,80% 87%,58% 98%,42% 98%,20% 87%,6% 73%,2% 60%,2% 15%)}
#pause .tiGlint:after{content:"";position:absolute;inset:0;translate:-100%;background:linear-gradient(112deg,#0000 34%,#fff7de40 34% 42%,#fff7dea6 42% 54%,#fff7de40 54% 62%,#0000 62%);animation:tiGlint 6s .9s infinite}
@keyframes tiGlint{0%,86%{translate:-100%;animation-timing-function:steps(40)}to{translate:100%}}
#pause .tiAbout{flex:1;min-width:0}
#pause #tiCard .tiAbout>small{color:var(--gold);font-size:.92em}
#pause .tiAbout h3.ccRibbon{font-size:2.3em;margin:.16em 0 .34em;animation:tiWipe .15s ease-out}
@keyframes tiWipe{from{clip-path:inset(0 100% 0 0)}}
#pause .tiTotal{display:flex;justify-content:space-between;font:.92em var(--label);color:var(--muted);margin-bottom:.34em}
#pause .tiTotal b{font:1em var(--reading);color:var(--text)}
#pause .tiAbout>.tiBar{height:.62em}
#pause .tiAbout p{font-size:.96em;margin-top:.55em}
#pause .tiHero>.foAction{min-width:6.6em;justify-content:center}
#pause .tiTasks{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:1fr;gap:.5em}
#pause .tiTasks li:last-child:nth-child(odd){grid-column:1/-1}
#pause .tiTasks li{display:grid;grid-template:auto 1fr auto/auto minmax(0,1fr) auto;column-gap:.85em;padding:.85em 1em .95em;min-height:6.1em;background:var(--grain),var(--plate);border:1px solid #33475a}
#pause .tiTasks b{font:1.3em/1.1 var(--title);color:#fff6e4}
#pause .tiTasks p{font-size:.98em;line-height:1.34;color:#c6d6de;margin:.2em 0 .6em;text-wrap:pretty}
#pause .tiTasks :is(p,.tiBar){grid-column:2/-1}
#pause .tiTasks li>span{font:1em var(--reading);color:var(--text);white-space:nowrap}
#pause .tiMark{width:.72em;height:.72em;margin:.22em .1em 0;border:.14em solid #7d93a4;transform:rotate(45deg)}
#pause .tiTasks [data-done]{border-color:#3c6d6b;background:var(--grain),#10272d}
#pause .tiTasks [data-done]>span{color:var(--ice)}
#pause .tiTasks [data-done] .tiBar{--fill:linear-gradient(#97ffe0,#52ccb8)}
#pause .tiTasks [data-done] .tiMark{border-color:var(--ice);border-width:0 .2em .2em 0;width:.5em;height:.95em;margin:0 .25em 0 .2em}
@media(pointer:coarse){#pause :is(#tiOpen,#tiClose,.tiSeals button,.tiHero>.foAction){min-height:44px}}
@media(max-height:540px) and (min-width:591px) and (min-aspect-ratio:5/4){
 #pause #tiCard{width:min(96vw,68em);max-height:96dvh}
 #pause #tiCard .sfTop{min-height:3.1em}
 #pause .tiBody{min-height:30.9em;grid-template-columns:minmax(0,16em) minmax(0,1fr);gap:.5em;padding:.5em}
 #pause .tiSeals{gap:.3em}
 #pause .tiSeals button{min-height:3.7em;padding-block:.25em}
 #pause .tiSeals canvas{width:2.7em}
 #pause .tiHero{gap:1.1em;padding:.6em 1em}
 #pause .tiSeal{width:5.4em}
 #pause .tiAbout h3.ccRibbon{font-size:1.9em;margin:.1em 0 .2em}
 #pause .tiAbout p{margin-top:.3em}
 #pause .tiTasks{gap:.36em}
 #pause .tiTasks li{min-height:4.9em;padding:.5em .75em .6em}
 #pause .tiTasks p{margin:.12em 0 .4em}
}
@media(max-width:590px),(max-aspect-ratio:4/5){
 #pause .tiBody{min-height:67.5em;align-content:start;grid-template-columns:minmax(0,1fr);gap:.55em;padding:.55em}
 #pause .tiSeals{grid-template-columns:repeat(3,minmax(0,1fr));gap:.36em}
 #pause .tiSeals button{flex-direction:column;gap:.35em;min-height:0;padding:.55em .3em .6em;text-align:center}
 #pause .tiSeals button>span{flex:none;width:100%;justify-items:center}
 #pause #tiCard .tiSeals small{flex-wrap:wrap;justify-content:center;gap:0 .6em}
 #pause .tiSeals b{font-size:1.14em}
 #pause .tiSeals .tiBar{width:84%;margin-top:.2em}
 #pause .tiSeals button[aria-pressed=true]{box-shadow:inset 0 -.2em var(--gold)}
 #pause .tiHero{flex-wrap:wrap;gap:.8em 1em;padding:.85em 1em}
 #pause .tiSeal{width:5.4em}
 #pause .tiAbout h3.ccRibbon{font-size:1.8em}
 #pause #tiCard .tiHero>.foAction{flex:1 0 100%}
 #pause .tiTasks{grid-template-columns:minmax(0,1fr)}
 #pause .tiTasks li{min-height:0;padding:.7em .85em .8em}
}
@media(max-width:359px){#pause .tiBody{min-height:76em}}
`;
