import { sideInk } from '../platform/postMark.ts';
import { plates } from './missionPlates.ts';
import { panelInk } from './panelInk.ts';

// The layout of a mission's results, in the planning screen's plates: how it ended across the top, what it asked and
// paid beside who came home, and one column of it all on a phone held upright, with the way on always in sight.
export const outcomeStyle = `${plates('#outcome')}
#outcome{
 ${panelInk} --tone:var(--red);
 width:100%;height:100%;display:flex;align-items:center;justify-content:center;outline:0;color:var(--text);text-align:left;letter-spacing:0;
 font:clamp(11px,min(1.16vw,1.98dvh),26px)/1.25 Space,sans-serif;animation:ouRise .35s ease-out
}
@keyframes ouRise{from{opacity:0;transform:translateY(.8em)}}
#outcome[data-how=out]{--tone:var(--ice)}
#outcome[data-how=left]{--tone:var(--gold)}
#outcome .brFrame{width:min(95%,82em);max-height:95%}
#outcome .ouBody{flex:0 1 auto;min-height:0;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:var(--g);padding:var(--g);overflow:auto;overscroll-behavior:contain;border-top:1px solid var(--line)}
#outcome .ouBody:focus-visible{outline:2px solid #fff1bd;outline-offset:-3px}
#outcome .ouBody:focus:not(:focus-visible){outline:0}
#outcome .ouEnd{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:.5em 1.2em;padding:1em 1.2em;border:1px solid var(--line);border-left:.35em solid var(--tone);
 background:linear-gradient(90deg,color-mix(in srgb,var(--tone) 16%,#101c2a),#101c2a 62%)}
#outcome .ouEnd>i{flex:none;width:3.4em;height:3.4em;background:var(--tone);clip-path:var(--warn)}
#outcome[data-how=out] .ouEnd>i{clip-path:var(--tick)}
#outcome .ouEnd>div{flex:1 1 17em}
#outcome .ouEnd h2{font-size:2.9em;color:var(--tone)}
#outcome .ouEnd p{margin-top:.2em;color:var(--text)}
#outcome .ouEnd dl{flex:0 1 auto;flex-wrap:wrap}
#outcome :is(.ouDid,.ouTeam){display:flex;flex-direction:column;gap:var(--g)}
#outcome .ouTeam{gap:0}
#outcome :is(.ouDid,.ouTeam)>*{flex:none}
#outcome :is(ol,.ouPaid ul){display:grid;gap:.4em;margin-top:.55em}
#outcome li{display:flex;align-items:center;gap:.8em;border:1px solid var(--line);background:linear-gradient(90deg,#1b2d41,#142334)}
#outcome .ouGoals li{min-height:2.8em;padding:.3em .9em}
#outcome .ouGoals li i{flex:none;width:1.15em;height:1.15em;border:2px solid #7d95a8;border-radius:50%}
#outcome .ouGoals li[data-done] i{border:0;border-radius:0;background:var(--ice);clip-path:var(--tick)}
#outcome .ouGoals li b{flex:1;font-size:1.06em}
#outcome .ouGoals li[data-done] small{color:var(--ice)}
#outcome .ouPosts{display:flex;align-items:center;gap:.45em;margin-top:.7em}
#outcome .ouPosts small{margin-right:auto;color:var(--text)}
#outcome .ouArmies{display:grid;grid-template-columns:1fr 1fr;gap:.9em;margin-top:.6em}
#outcome .ouArmies [data-side=ours]{--side:${sideInk.ours}}
#outcome .ouArmies [data-side=theirs]{--side:${sideInk.theirs}}
#outcome .ouArmies span{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 .8em}
#outcome .ouArmies i{display:block;height:.7em;margin-top:.3em;background:linear-gradient(90deg,var(--side) var(--got),#33475a 0);clip-path:polygon(.4em 0,100% 0,calc(100% - .4em) 100%,0 100%)}
#outcome .ouPaid ul{grid-template-columns:repeat(auto-fit,minmax(9.6em,1fr))}
#outcome .ouPaid li{gap:.5em;padding:.4em .6em}
#outcome .ouPaid svg{flex:none;width:2.3em;height:2.3em}
#outcome .ouPaid b{display:block;font:1.35em/1.05 var(--small);color:var(--gold)}
#outcome :is(.ouPaid,#outcomeFront) p{margin-top:.45em}
#outcome #outcomeFront:empty{position:absolute}
/* The front as it was, and in gold how much of it was won. */
#outcome .ouFront{height:.85em;margin-top:.55em;background:linear-gradient(90deg,var(--ice) var(--was),var(--gold) 0 var(--now),#33475a 0);clip-path:polygon(.4em 0,100% 0,calc(100% - .4em) 100%,0 100%)}
#outcome .ouTeam li{min-height:4.6em;padding:.35em .9em .35em .45em}
#outcome .ouTeam li[data-you]{border-color:var(--gold)}
#outcome .ouTeam canvas{flex:none;width:3.95em;aspect-ratio:61/60;image-rendering:pixelated}
#outcome .ouTeam li>span{flex:1 1 auto}
#outcome .ouTeam :is(b,small){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#outcome .ouTeam span>b{font:1.35em/1.15 var(--title);text-transform:uppercase;letter-spacing:.02em}
#outcome .ouTeam em{margin-left:.6em;color:var(--gold);font:normal .62em/1 var(--small);letter-spacing:.05em}
#outcome .ouTeam li>.ouFate{flex:none;text-align:right}
#outcome .ouTeam .ouFate b{color:var(--ice);font:1.02em/1.3 var(--small);letter-spacing:0}
#outcome .ouTeam .ouFate b:before{content:'';display:inline-block;width:.85em;height:.85em;margin-right:.5em;vertical-align:-.06em;background:currentColor;clip-path:var(--tick)}
#outcome .ouTeam [data-status=carried] .ouFate b{color:var(--gold)}
#outcome .ouTeam [data-status=carried] .ouFate b:before{clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
#outcome .ouTeam [data-status=left] .ouFate b{color:var(--red)}
#outcome .ouTeam [data-status=left] .ouFate b:before{clip-path:polygon(18% 0,50% 32%,82% 0,100% 18%,68% 50%,100% 82%,82% 100%,50% 68%,18% 100%,0 82%,32% 50%,0 18%)}
#outcome .ouTeam [data-status=left] canvas{filter:grayscale(.85) brightness(.75)}
#outcome footer{flex:none;display:flex;justify-content:flex-end;gap:var(--gap);padding:.7em var(--g);border-top:1px solid #4a6176;background:#0a1522}
#outcome footer button:not(.ouFirst){color:var(--text);background:#182a3a;border:1px solid var(--line);clip-path:none}
#outcome[data-reduced-motion]{animation:none}
@media(prefers-reduced-motion:reduce){#outcome{animation:none}}
@media(max-height:560px) and (min-aspect-ratio:1/1){
 #outcome .brFrame{width:100%;height:100%;max-height:none;clip-path:none}
 #outcome .brFrame:before{clip-path:none}
 #outcome header{height:2.6em}
 #outcome header img{display:none}
 #outcome h1{border:0;padding:0}
 #outcome .ouBody{flex:1;gap:.7em var(--g);padding:.7em var(--g)}
 #outcome .ouEnd{padding:.45em .9em}
 #outcome .ouEnd>i{width:2.4em;height:2.4em}
 #outcome .ouEnd h2{font-size:2em}
 #outcome footer{padding-block:.35em}
}
@media(max-aspect-ratio:1/1){
 #outcome{font-size:clamp(12px,3.1vw,17px)}
 #outcome .brFrame{width:100%;height:100%;max-height:none;clip-path:none}
 #outcome .brFrame:before{clip-path:none}
 #outcome .ouBody{flex:1;grid-template-columns:minmax(0,1fr);align-content:start}
 #outcome .ouEnd dl{flex:1 0 100%;display:grid;grid-template-columns:repeat(5,minmax(0,auto))}
 #outcome .ouEnd dl div{padding:.35em .6em;border:0}
 #outcome .ouEnd dd{font-size:1.1em}
 #outcome footer button{flex:1}
}
@media(max-width:620px){
 #outcome .ouEnd dl{grid-template-columns:repeat(3,minmax(0,1fr))}
 #outcome .ouPaid ul{grid-template-columns:1fr 1fr}
 #outcome .ouTeam li>span:not(.ouFate) small{white-space:normal}
 #outcome header{gap:.8em;padding:0 .9em}
 #outcome header img{display:none}
 #outcome h1{border:0;padding:0}
 #outcome .ouBody{padding:.9em}
 #outcome .ouEnd h2{font-size:2.3em;white-space:normal}
 #outcome footer{padding-inline:.9em}
}
@media(pointer:coarse){#outcome footer button{min-height:44px}}
`;
