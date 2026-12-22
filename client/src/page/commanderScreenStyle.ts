import { kit } from '../platform/kitSurface.ts';

// The commander screen's own layout: its four slots, its foot and the hold on Delete. The frame, the commander's
// profile, the buttons and the banner glyphs are the pause menu's (`pauseStyle.ts`, `commanderLook.ts`,
// `starfarerSurface.ts`, `commanderBanner.ts`).
export const commanderScreenStyle = `
#panel.view-commanders{background:radial-gradient(ellipse at 50% 45%,#040a1573,#040a15e0 78%);animation:cmRise .35s ease-out}
@keyframes cmRise{from{opacity:0}}
#pause.cmScreen:focus{outline:none}
#pause.cmScreen h1{flex:none;letter-spacing:.04em;margin:0 auto 0 0;white-space:nowrap}
#pause.cmScreen .pPaused:before{content:none}
#pause .cmWhose{min-width:0;color:var(--ice);font:1em var(--small);text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pause :is(#cmBack,#cmRetry,#cmDelete,#cmPlay){flex:none;gap:.7em;min-height:2.8em;padding:.3em 1.05em;font:1.03em Space;white-space:nowrap}
#pause .cmBody{display:grid;grid-template-columns:minmax(0,37%) minmax(0,1fr);gap:var(--g);padding:var(--g);flex:1;min-height:0}
#pause.cmScreen .pDock[data-empty]:before{filter:brightness(.55)}
#pause.cmScreen .sfOrigin{justify-content:flex-start;gap:2em;min-height:4.7em}
#pause.cmScreen .sfOrigin h3{margin-top:.24em}
#pause .cmSlots{display:grid;grid-template-rows:repeat(4,minmax(0,1fr));gap:.85em;min-height:0}
#pause .cmSlot{isolation:isolate;overflow:hidden;flex-direction:column;align-items:flex-start;gap:.25em;padding:.4em 1.2em .4em 7.4em;margin-left:1.5em;text-align:left}
#pause .cmSlot:not(.pEmpty){border-color:var(--edge);box-shadow:var(--raised)}
#pause .cmSlot.pEmpty{padding-left:1.4em}
#pause .cmSlot :is(small,strong){max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-transform:uppercase}
#pause .cmSlot small{color:#deebf4;letter-spacing:.075em;font:.86em/1.3 var(--small)}
#pause .cmSlot small b{color:#93abba}
#pause .cmSlot strong{font:2em/1.1 var(--title);letter-spacing:.025em}
#pause .cmSlot:not(.pEmpty) :is(small,strong){text-shadow:0 .08em .22em #000,0 0 .42em #000}
#pause .cmSlot.pEmpty :is(small,strong){color:inherit}
#pause .cmSlot .pFabric b{left:1em;top:50%;height:min(82%,5.6em);transform:translateY(-50%)}
#pause .cmSlot[aria-pressed=false]>.pFabric{filter:brightness(.62) saturate(.8)}
#pause .cmSlot[aria-pressed=true]{margin-left:0;border:1px solid var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}
#pause .cmSlot[aria-pressed=true]>.pFabric:after{box-shadow:inset 0 0 0 1px var(--gold)}
#pause .cmSlot.pEmpty[aria-pressed=true]{background:linear-gradient(112deg,${kit.slot[0]},${kit.slot[1]})}
#pause .cmSlot[aria-pressed=true] strong{color:var(--gold)}
#pause .cmSlot:disabled{opacity:1}
#pause.cmScreen footer{display:flex;align-items:center;gap:var(--gap);flex:none;min-height:3.7em;padding:.63em var(--g);border-top:1px solid #4a6176;background:var(--grain),#0a1522}
#pause #cmSaid{margin-right:auto}
#pause #cmSaid[data-refused]{color:#ff958a}
#pause .cmKeys{display:flex;align-items:center;gap:.5em;color:var(--muted);font:.95em var(--small)}
#pause #cmDelete{overflow:hidden;border-color:#714f4e;color:#ffb8a1;touch-action:none}
#pause #cmDelete i{position:absolute;inset:0;background:#a34a3a;transform:scaleX(var(--held,0));transform-origin:left}
#pause #cmDelete :is(span,kbd){position:relative}
#pause #cmPlay{min-width:9em}
@media(max-width:900px),(max-height:560px){#pause .cmKeys{display:none}}
@media(max-height:480px){
 #pause.cmScreen .sfOrigin{min-height:0}
 #pause .cmSlots{gap:.5em}
 #pause.cmScreen footer{min-height:0;padding-block:.4em}
}
@media(max-width:560px),(max-aspect-ratio:4/5){
 #pause .cmBody{display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain}
 #pause .cmSlots{flex:none;grid-template-rows:repeat(4,5.2em)}
 #pause.cmScreen footer{flex-wrap:wrap}
 #pause #cmSaid{flex:1 0 100%}
 #pause #cmSaid:empty{display:none}
 #pause :is(#cmRetry,#cmDelete,#cmPlay){flex:1}
}
@media(pointer:coarse){
 #pause.cmScreen header{height:auto;min-height:calc(44px + .7em)}
 #pause :is(#cmBack,#cmRetry,#cmDelete,#cmPlay){min-height:44px}
}
@media(prefers-reduced-motion:reduce){#panel.view-commanders{animation:none}}
#panel.view-commanders:has([data-reduced-motion]){animation:none}
`;
