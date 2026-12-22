// The commander screen's own layout, over the pause menu's frame, plates, buttons and banner glyphs
// (`pauseStyle.ts`, `starfarerSurface.ts`, `commanderBanner.ts`), whose tokens it takes.
export const commanderScreenStyle = `
#panel.view-commanders{background:radial-gradient(ellipse at 50% 45%,#040a1573,#040a15e0 78%);animation:cmRise .35s ease-out}
@keyframes cmRise{from{opacity:0}}
#pause.cmScreen h1{font:1.05em var(--small);letter-spacing:.04em;margin:0 auto 0 0}
#pause.cmScreen .pPaused:before{content:none}
#pause .cmWhose{color:var(--ice);font:1em var(--small);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pause :is(#cmBack,#cmRetry,#cmDelete){background:var(--plate);box-shadow:var(--raised);border-color:var(--edge);font:1.05em Space;gap:.7em;min-height:2.6em;padding:.3em 1em}
#pause .cmBody{display:grid;grid-template-columns:minmax(0,46%) minmax(0,1fr);gap:var(--g);padding:var(--g);flex:1;min-height:0}
#pause .cmChosen{display:flex;flex-direction:column;min-height:0;border:1px solid;border-color:var(--edge);box-shadow:var(--raised);background:linear-gradient(118deg,#192c3f,#0e1a29)}
#pause .cmChosen .pDock{height:auto;min-height:0;flex:1}
#pause .cmChosen .pDock:after{content:'';position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse 34% 9% at 50% 86%,#ffe3b04d,transparent),radial-gradient(ellipse 75% 79% at 50% 38%,transparent 52%,#060d18a8)}
#pause .cmChosen .pDock[data-empty]:before{filter:brightness(.55)}
#pause .cmPlaque{padding:.8em 1.1em 1em;background:var(--plate);border-top:1px solid #55687d;min-height:7.6em}
#pause .cmPlaque h2{font-size:2.3em}
#pause .cmPlaque p{color:var(--gold);text-transform:uppercase;font:.95em/1.4 var(--small)}
#pause .cmPlaque h2+p:last-child{color:var(--muted);text-transform:none;font:1.04em/1.42 Space}
#pause .cmPlaque dl{display:flex;gap:2em;margin:.6em 0 0}
#pause .cmPlaque dt{color:var(--muted);text-transform:uppercase;font:.86em/1.3 var(--small)}
#pause .cmPlaque dd{margin:0;font:1.1em Space}
#pause .cmSlots{display:grid;grid-template-rows:repeat(4,minmax(0,1fr));gap:.85em;min-height:0}
#pause button.cmSlot{isolation:isolate;overflow:hidden;display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;justify-items:start;gap:.1em .8em;padding:.4em 1.2em .4em 7.4em;margin-left:1.5em;border:1px solid;border-color:var(--edge);box-shadow:var(--raised);background:var(--plate);text-align:left}
#pause .cmSlot small{grid-column:1/-1;color:var(--muted);text-transform:uppercase;letter-spacing:.075em;font:.86em/1.2 var(--small)}
#pause .cmSlot strong{font:2em/1.05 var(--title);text-transform:uppercase;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pause .cmSlot>span{align-self:center;font:.95em var(--small);text-transform:uppercase;color:#deebf4}
#pause .cmSlot:is([data-slot]) :is(small,strong,span){text-shadow:0 .08em .22em #000,0 0 .42em #000}
#pause .cmSlot .pFabric b{left:1em}
#pause .cmSlot:not([aria-pressed=true])>.pFabric{filter:brightness(.62) saturate(.8)}
#pause .cmSlot[data-empty]{padding-left:1.4em;border-style:dashed;background:linear-gradient(#111f2ecc,#0c1824cc);box-shadow:var(--socket)}
#pause .cmSlot[data-empty] :is(strong,span){color:var(--muted)}
#pause .cmSlot[data-empty] strong{font-size:1.6em}
#pause .cmSlot[aria-pressed=true]{margin-left:0;border-color:var(--gold);border-style:solid;box-shadow:inset 0 0 0 1px #ffc266,var(--raised),0 0 .58em #f8bc551f}
#pause .cmSlot[aria-pressed=true] strong{color:var(--gold)}
#pause .cmSlot:disabled{opacity:1}
#pause.cmScreen footer{display:flex;align-items:center;gap:.8em;flex:none;min-height:4em;padding:.6em var(--g);border-top:1px solid var(--line);background:#0a1522}
#pause #cmSaid{margin-right:auto;font:1em/1.35 Space;color:var(--muted)}
#pause #cmSaid[data-refused]{color:#ffa387}
#pause .cmKeys{display:flex;gap:1.1em;color:var(--muted);font:.9em var(--small);white-space:nowrap}
#pause .cmKeys span{display:flex;align-items:center;gap:.45em}
#pause #cmDelete{overflow:hidden;border-color:#a75f4c;color:#ffc4ae;touch-action:none}
#pause #cmDelete i{position:absolute;inset:0;background:#b0523f;transform:scaleX(var(--held,0));transform-origin:left}
#pause #cmDelete span{position:relative}
#pause #cmPlay{min-width:9em;min-height:2.6em;border:0;background:var(--gold);color:#131d2a;font:1.2em Space;clip-path:polygon(0 0,100% 0,100% calc(100% - .45em),calc(100% - .45em) 100%,0 100%)}
#panel #pause #cmPlay:is(:focus-visible,:focus){outline-color:#131d2a}
@media(max-width:900px),(max-height:560px){#pause .cmKeys{display:none}}
@media(max-height:480px){
 #pause .cmPlaque{min-height:0;padding:.4em .8em}
 #pause .cmPlaque dl{margin:.2em 0 0}
 #pause .cmSlots{gap:.5em}
 #pause .cmSlot small{display:none}
 #pause.cmScreen footer{min-height:0;padding-block:.4em}
 #pause :is(#cmBack,#cmRetry,#cmDelete,#cmPlay){min-height:40px}
}
@media(max-width:560px),(max-aspect-ratio:4/5){
 #pause.cmScreen header .pPaused{display:flex}
 #pause.cmScreen header img{display:none}
 #pause .cmBody{display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain}
 #pause .cmChosen{flex:none}
 #pause .cmChosen .pDock{flex:none;height:clamp(11em,32dvh,24em)}
 #pause .cmPlaque{min-height:0}
 #pause .cmSlots{flex:none;grid-template-rows:repeat(4,5.2em)}
 #pause.cmScreen footer{flex-wrap:wrap}
 #pause #cmSaid{flex:1 0 100%}
 #pause #cmSaid:empty{display:none}
 #pause :is(#cmBack,#cmRetry,#cmDelete,#cmPlay){min-height:44px}
 #pause footer :is(#cmDelete,#cmPlay,#cmRetry){flex:1}
}
@media(pointer:coarse){#pause :is(#cmBack,#cmRetry,#cmDelete,#cmPlay){min-height:44px}}
@media(prefers-reduced-motion:reduce){#panel.view-commanders{animation:none}}
#panel.view-commanders:has([data-reduced-motion]){animation:none}
`;
