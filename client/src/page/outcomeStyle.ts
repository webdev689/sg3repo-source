import { sideInk } from '../platform/postMark.ts';
import { plates } from './missionPlates.ts';
import { panelInk } from './panelInk.ts';

// Keep the route home outside the scroll area. The available space inside the safe area sets the column count.
export const outcomeStyle = `${plates('#outcome')}
#outcome{
 ${panelInk} --tone:var(--red);
 width:100%;height:100%;display:flex;align-items:center;justify-content:center;outline:0;color:var(--text);text-align:left;letter-spacing:0;
 font:clamp(11px,min(1.16vw,1.98dvh),26px)/1.25 Space,sans-serif;animation:ouRise .35s ease-out
}
@keyframes ouRise{from{opacity:0;transform:translateY(.8em)}}
#outcome[data-how=out]{--tone:var(--ice)}
#outcome[data-how=left]{--tone:var(--gold)}
#outcome[data-expedition] :is(h2,h3){text-transform:none}
#outcome .brFrame{container:results / inline-size;width:min(95%,82em);max-height:95%}
#outcome .ouBody{flex:0 1 auto;min-height:0;display:grid;align-content:start;grid-template-columns:1.15fr 1fr;gap:var(--g);padding:var(--g);overflow:auto;overscroll-behavior:contain;border-top:1px solid var(--line)}
#outcome .ouBody:focus-visible,#panel[data-pad] #outcome .ouBody:focus{outline:2px solid #fff1bd;outline-offset:-3px}
#outcome .ouEnd{grid-column:1/-1;display:flex;align-items:center;gap:.6em 1em;padding:.85em 1em;border:1px solid;border-color:var(--edge);border-left:.32em solid var(--tone);
 background:var(--grain),linear-gradient(105deg,color-mix(in srgb,var(--tone) 16%,#101c2a),#101c2a99 53%),var(--plate);box-shadow:var(--raised)}
#outcome .ouEnd>i{display:grid;place-items:center;flex:none;width:4.4em;height:4.4em;color:var(--tone);background:var(--rings),#09151f88;border-radius:50%;box-shadow:var(--socket)}
#outcome .ouEnd>i:before{content:'';width:57%;height:57%;background:currentColor;clip-path:var(--warn)}
#outcome[data-how=out] .ouEnd>i:before{clip-path:var(--tick)}
#outcome .ouEnd>div{flex:1}
#outcome .ouEnd h2{font-size:2.75em;color:var(--tone);text-shadow:0 2px #050a13}
#outcome .ouEnd p{margin-top:.2em;color:var(--text)}
#outcome .ouEnd dl{flex:none;padding-block:.4em;background:#06111a9c;box-shadow:var(--socket)}
#outcome .ouEnd dl div{padding:.35em .8em;gap:.28em}
#outcome .ouEnd dl div:first-child{border:0}
#outcome .ouEnd dd{font-size:1.3em}
#outcome .ouDid{display:grid;align-content:start;gap:var(--g)}
#outcome :is(ol,.ouPaid ul){display:grid;gap:.45em;margin-top:.55em}
#outcome li{display:flex;align-items:center;gap:.8em;border:1px solid;border-color:var(--edge);background:var(--plate);box-shadow:var(--raised)}
#outcome .ouGoals ol{gap:0;background:#0b1623;box-shadow:var(--socket);padding:.14em}
#outcome .ouGoals li{min-height:2.8em;padding:.3em .9em;border:0;box-shadow:none;background:none}
#outcome .ouGoals li+li{border-top:1px solid var(--line)}
#outcome .ouGoals li:last-child{background:linear-gradient(90deg,#20354a,#152638)}
#outcome .ouGoals li i{flex:none;width:1.15em;height:1.15em;border:2px solid #7d95a8;border-radius:50%}
#outcome .ouGoals li[data-done] i{border:0;border-radius:0;background:var(--ice);clip-path:var(--tick)}
#outcome .ouGoals li b{flex:1;font-size:1.06em}
#outcome .ouGoals li small{color:var(--gold)}
#outcome .ouGoals li[data-done] small{color:var(--ice)}
#outcome .ouPosts{display:flex;align-items:center;gap:.45em;margin-top:.7em}
#outcome .ouPosts small{margin-right:auto;color:var(--text)}
#outcome .ouArmies{display:grid;grid-template-columns:1fr 1fr;gap:.9em;margin-top:.6em}
#outcome .ouArmies [data-side=ours]{--side:${sideInk.ours}}
#outcome .ouArmies [data-side=theirs]{--side:${sideInk.theirs}}
#outcome .ouArmies span{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 .8em}
#outcome :is(.ouArmies,.ouFront) i{display:block;height:.7em;box-shadow:0 0 0 .12em #06101b,0 .12em .02em .12em #bcdffa35}
#outcome .ouArmies i{margin-top:.38em;background:linear-gradient(90deg,var(--side) var(--got),#33475a 0)}
#outcome .ouPaid ul{grid-template-columns:repeat(auto-fit,minmax(min(9.25em,23%),1fr))}
#outcome .ouPaid li{gap:.5em;padding:.48em .55em}
#outcome .ouPaid li>:is(svg,i){flex:none;width:2.4em;height:2.4em;filter:drop-shadow(0 .16em .1em #0009)}
#outcome .ouPaid b{display:block;font:1.35em/1.05 var(--small);color:var(--loot)}
#outcome .ouPaid small{font:.9em/1.15 Space}
#outcome :is(.ouPaid,#outcomeFront) p{margin-top:.45em}
#outcome #outcomeFront:empty{position:absolute}
#outcome #outcomeFront{overflow-wrap:anywhere}
#outcome .ouFront{display:flex;align-items:center;gap:.7em;margin-top:.55em}
#outcome .ouFront small{color:var(--ice)}
#outcome .ouFront small:last-child{color:var(--gold)}
#outcome .ouFront i{flex:1;background:linear-gradient(90deg,var(--ice) var(--was),var(--gold) 0 var(--now),#33475a 0)}
#outcome .ouTeam li{--fate:var(--ice);min-height:5.35em;padding:.45em .9em .45em .65em;border-right:.24em solid var(--fate)}
#outcome .ouTeam li[data-status=carried]{--fate:var(--gold)}
#outcome .ouTeam li[data-status=left]{--fate:var(--red)}
#outcome .ouTeam li[data-you]{border-color:var(--gold) var(--fate) var(--gold) var(--gold);background:linear-gradient(110deg,#ffbb5f17,transparent 75%),var(--plate)}
#outcome .ouTeam canvas{flex:none;width:4.35em;aspect-ratio:61/60;image-rendering:pixelated;filter:drop-shadow(0 .14em .12em #0007)}
#outcome .ouTeam li>span{flex:1;overflow-wrap:anywhere}
#outcome .ouTeam span>b{display:flex;flex-wrap:wrap;align-items:center;gap:.2em .5em;font:1.45em/1.12 var(--title);text-transform:uppercase;letter-spacing:.02em}
#outcome .ouTeam small{display:block;margin-top:.25em}
#outcome .ouTeam em{padding:.21em .42em;color:var(--gold);background:#0a1725;box-shadow:var(--socket);font:normal .62em/1.1 var(--small);letter-spacing:.02em}
#outcome .ouTeam [data-you] em{background:var(--gold);color:var(--hard);box-shadow:none}
#outcome .ouTeam li>.ouFate{flex:none;text-align:right}
#outcome .ouTeam .ouFate b{display:block;color:var(--fate);font:1.02em/1.3 var(--small);letter-spacing:0}
#outcome .ouTeam .ouFate small{font-size:1em;color:var(--text)}
#outcome .ouTeam .ouFate b:before{content:'';display:inline-block;width:.85em;height:.85em;margin-right:.5em;vertical-align:-.06em;background:currentColor;clip-path:var(--tick)}
#outcome .ouTeam [data-status=carried] .ouFate b:before{clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
#outcome .ouTeam [data-status=left] .ouFate b:before{clip-path:polygon(18% 0,50% 32%,82% 0,100% 18%,68% 50%,100% 82%,82% 100%,50% 68%,18% 100%,0 82%,32% 50%,0 18%)}
#outcome .ouTeam [data-status=left] canvas{filter:grayscale(.85) brightness(.75)}
#outcome footer{flex:none;display:flex;justify-content:flex-end;gap:var(--gap);padding:.7em var(--g);border-top:1px solid #4a6176;background:#0a1522}
#outcome footer button:not(.ouFirst){color:var(--text);background:var(--plate);border:1px solid;border-color:var(--edge);clip-path:none}
#panel[data-pad] #outcome .ouFirst:focus{outline:2px solid #17423e;outline-offset:-4px}
#outcome footer button:not(.ouFirst):focus-visible,#panel[data-pad] #outcome footer button:not(.ouFirst):focus{outline:2px solid #fff1bd;outline-offset:-3px}
#outcome[data-reduced-motion]{animation:none}
@media(prefers-reduced-motion:reduce){#outcome{animation:none}}
@media(max-height:560px) and (min-aspect-ratio:1/1){
 #outcome .brFrame{width:100%;height:100%;max-height:none;clip-path:none}
 #outcome .brFrame:before{clip-path:none}
 #outcome header{height:2.6em}
 #outcome header img{display:none}
 #outcome h1{border:0;padding:0}
 #outcome .ouBody{--g:.6em;flex:1;column-gap:.9em}
 #outcome .ouEnd{padding:.35em .75em}
 #outcome .ouEnd>i{width:3em;height:3em}
 #outcome .ouEnd h2{font-size:2em}
 #outcome .ouEnd dl{padding:0}
 #outcome .ouEnd dl div{padding:.4em .7em}
 #outcome .ouEnd dd{font-size:1.12em}
 #outcome :is(ol,.ouPaid ul,.ouFront){margin-top:.35em}
 #outcome .ouGoals li{min-height:2.17em;padding-block:.24em}
 #outcome .ouTeam li{min-height:4.3em;gap:.65em;padding:.3em .6em}
 #outcome .ouTeam canvas{width:3.6em}
 #outcome .ouPaid li{padding:.3em .28em;gap:.26em}
 #outcome .ouPaid li>:is(svg,i){width:2em;height:2em}
 #outcome .ouPaid b{font-size:1.22em}
 #outcome .ouPosts{margin-top:.25em}
 #outcome .ouPosts .brPost{font-size:.88em}
 #outcome .ouArmies{margin-top:.15em}
 #outcome .ouArmies i{margin-top:.24em}
 #outcome #outcomeFront p{margin-top:.2em;font-size:.95em}
 #outcome footer{padding-block:.35em}
}
@media(max-aspect-ratio:1/1){
 #outcome{font-size:clamp(12px,3.1vw,17px)}
 #outcome .brFrame{width:100%;height:100%;max-height:none;clip-path:none}
 #outcome .brFrame:before{clip-path:none}
 #outcome .ouBody{flex:1;grid-template-columns:1fr}
 #outcome footer button{flex:1}
}
@container results (max-width:66em){
 #outcome .ouEnd{flex-wrap:wrap}
 #outcome .ouEnd dl{flex:1 0 100%;display:grid;grid-template-columns:repeat(auto-fit,minmax(7em,1fr))}
 #outcome .ouEnd dl div{padding:.32em .5em}
 #outcome .ouEnd dd{font-size:1.1em}
 #outcome .ouTeam .ouFate b{font-size:.92em}
 #outcome .ouPaid ul:has(li:nth-child(4)){grid-template-columns:1fr 1fr}
}
@container results (max-width:52em){
 #outcome .ouTeam li{gap:.4em;padding:.3em .45em}
 #outcome .ouTeam canvas{width:3em}
 #outcome .ouTeam span>b{font-size:1.3em}
 #outcome .ouTeam .ouFate b{font-size:.9em}
 #outcome .ouGoals li{padding-inline:.55em;gap:.45em}
 #outcome .ouGoals li small{max-width:46%;text-align:right}
 #outcome header{gap:.8em;padding:0 .9em}
 #outcome header img{display:none}
 #outcome h1{border:0;padding:0}
 #outcome .ouEnd h2{font-size:2.15em}
 #outcome footer{padding-inline:.8em}
 #outcome footer button{min-width:0}
}
@container results (max-width:42em){
 #outcome .ouBody{grid-template-columns:1fr}
}
@container results (max-width:36em){
 #outcome .ouBody{padding:.72em}
 #outcome .ouEnd{padding:.6em;gap:.6em}
 #outcome .ouEnd>i{width:3em;height:3em}
 #outcome .ouTeam li{gap:.5em;padding:.3em .5em}
 #outcome .ouTeam canvas{width:3.4em}
 #outcome .ouEnd dl:has(div:nth-child(5)){grid-template-columns:repeat(6,1fr)}
 #outcome .ouEnd dl:has(div:nth-child(5)) div{grid-column:span 2}
 #outcome .ouEnd dl:has(div:nth-child(5)) div:nth-child(n+4){grid-column:span 3}
 #outcome .ouEnd dl:has(div:nth-child(5)) div:nth-child(4){border:0}
}
@media(pointer:coarse){#outcome footer button{min-height:44px}}
`;
