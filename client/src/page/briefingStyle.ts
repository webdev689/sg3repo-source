import { artAt } from '../platform/art.ts';
import { kit } from '../platform/kitSurface.ts';
import { sideInk } from '../platform/postMark.ts';
import { panelInk } from './panelInk.ts';

// The briefing's own layout, in the pause menu's plates, type and colors: the map beside the orders, the four pads, and
// one long column of each on a phone held upright.
export const briefingStyle = `
#briefing{
 ${panelInk} --red:#ff8a7c;
 position:absolute;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;isolation:isolate;overflow:hidden;
 padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
 background:radial-gradient(ellipse at 50% 45%,#040a1599,#040a15ea 78%);color:var(--text);text-align:left;
 font:clamp(11px,min(1.16vw,1.98dvh),26px)/1.25 Space,sans-serif;letter-spacing:0;
 touch-action:manipulation;user-select:none;-webkit-user-select:none;cursor:default;pointer-events:auto;animation:brRise .3s ease-out
}
@keyframes brRise{from{opacity:0}}
#briefing,#briefing *{box-sizing:border-box}
#briefing *{min-width:0;scrollbar-width:thin;scrollbar-color:#526c84 var(--hard)}
#briefing [hidden]{display:none!important}
#briefing :is(h1,h2,h3,h4,p,b,small,ul,ol,dl,dt,dd){margin:0;padding:0;font-weight:400;font-style:normal;list-style:none}
#briefing .brFrame{position:relative;isolation:isolate;display:flex;flex-direction:column;width:min(95%,88em);height:min(95%,50.5em);padding:2px;
 background:linear-gradient(135deg,#b1c6d4,#475d70 15% 80%,#92aebe);clip-path:var(--cut)}
#briefing .brFrame:before{content:'';position:absolute;inset:2px;clip-path:var(--cut);background:linear-gradient(125deg,#142334fc,#0a1420fd 52%,#101c29fc);z-index:-1}
#briefing button{position:relative;display:flex;align-items:center;justify-content:center;gap:.7em;margin:0;padding:.35em .9em;min-height:2.4em;font:inherit;
 letter-spacing:0;text-transform:none;text-shadow:none;color:var(--text);cursor:pointer;appearance:none;border:1px solid var(--line);border-radius:0;background:#182a3a;box-shadow:inset 0 1px #ffffff0a}
#briefing button:disabled{opacity:.45;cursor:default}
#briefing button[aria-pressed=true]:disabled{opacity:1}
#briefing button:enabled:hover{border-color:var(--gold)}
#briefing button:enabled:active{filter:brightness(1.3)}
#briefing :is(button,canvas):focus-visible{outline:2px solid #fff1bd;outline-offset:2px}
#briefing kbd{display:inline-grid;place-items:center;padding:.14em .42em;min-width:1.65em;color:#dce9f2;font:.9em/1.18 var(--small);border:1px solid #60798c;background:#182c3d;border-radius:.2em;box-shadow:0 2px #080f17}
#briefing[data-touch] kbd{display:none}
#briefing :is(h1,h2,h3,h4){text-transform:uppercase}
#briefing h2{font:2.1em/1.05 var(--title);letter-spacing:${kit.headingTrack}em}
#briefing h3{font:.92em/1.3 var(--small);letter-spacing:.09em;color:var(--gold)}
#briefing p{color:var(--muted);font:1.04em/1.4 Space;letter-spacing:0;text-transform:none;text-shadow:none}
#briefing small{color:var(--muted);font:.88em/1.3 var(--small)}
#briefing .brLine{display:flex;align-items:center;gap:.8em;margin-top:.1em}
#briefing .brLine i{flex:1;height:1px;background:var(--line)}

#briefing header{flex:none;display:flex;align-items:center;gap:1.1em;height:3.9em;padding:0 var(--g);background:linear-gradient(90deg,#091421,#15253790 40%,#09141fe0)}
#briefing header img{width:10.5em;max-height:72%;object-fit:contain}
#briefing h1{border-left:1px solid var(--line);padding-left:.75em;font:1.7em/1 var(--title);letter-spacing:.03em;color:var(--gold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#briefing .brWhere{margin-right:auto;font:1em var(--small);text-transform:uppercase;letter-spacing:.04em;color:var(--ice);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#briefing header button{flex:none;white-space:nowrap}
#briefing nav{position:relative;flex:none;display:flex;align-items:center;background:#0a1522;border-block:1px solid var(--line)}
#briefing nav kbd{position:absolute;left:1.2em;z-index:1;pointer-events:none}
#briefing nav kbd:last-child{left:auto;right:1.2em}
#briefing nav button{flex:1;height:2em;min-height:0;border:0;background:none;box-shadow:none;color:#a8bed0;font:1.5em/1 var(--title);text-transform:uppercase;letter-spacing:.025em}
#briefing nav button[aria-selected=true]{color:var(--gold);background:linear-gradient(0deg,#463628,#222328 90%);box-shadow:inset 0 -3px var(--gold)}
#briefing nav button:focus-visible{outline-offset:-3px}
#briefing footer{position:relative;flex:none;display:flex;align-items:center;gap:var(--gap);min-height:3.9em;padding:.6em var(--g);border-top:1px solid #4a6176;background:#0a1522}
#briefing #brSaid{flex:1}
#briefing #brMates{flex:none;display:flex;gap:.45em}
#briefing #brMates:empty,#briefing:has(.brSquad:not([hidden])) #brMates{display:none}
#briefing #brMates li{display:flex;align-items:center;gap:.6em;padding:.3em .8em;border:1px solid var(--line);background:#14232f}
#briefing #brMates i{flex:none;width:.85em;height:.85em;border:2px solid #7d95a8;border-radius:50%}
#briefing #brMates li[data-ready] i{border:0;border-radius:0;background:var(--ice);clip-path:polygon(38% 74%,86% 14%,100% 26%,40% 98%,0 56%,14% 42%)}
#briefing #brMates :is(b,small){display:block;max-width:9em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#briefing #brMates b{font:1.1em/1.1 var(--title);letter-spacing:.02em}
#briefing #brMates li[data-ready] small{color:var(--ice)}
#briefing #brSaid[data-refused]{color:var(--red)}
#briefing #brSaid[data-counting]{color:var(--gold);font:1.9em/1 var(--title);letter-spacing:.02em;font-variant-numeric:tabular-nums}
#briefing #brHeard{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#briefing footer button{min-width:11.5em;min-height:2.6em;border:0;font-size:1.1em;color:${kit.resumeText};background:${kit.resume};clip-path:polygon(0 0,100% 0,100% calc(100% - .45em),calc(100% - .45em) 100%,0 100%)}
#briefing footer button kbd{color:#d0fff5;background:#18353a;border:0;box-shadow:none}
#briefing footer button:focus-visible{outline-color:#17423e;outline-offset:-4px}
#briefing footer button[data-counting]{color:#131d2a;background:var(--gold)}
#briefing footer button[data-counting] kbd{color:#ffe9c8;background:#4a3722}
#briefing footer button[data-counting]:focus-visible{outline-color:#523917}

#briefing .brStep{flex:1;min-height:0;display:grid;gap:var(--g);padding:var(--g)}
#briefing .brBrief{grid-template-columns:minmax(0,1.06fr) minmax(0,1fr)}
#briefing .brGround{display:flex;flex-direction:column;gap:.8em;min-height:0}
#briefing .brMap{position:relative;flex:1;min-height:0;container-type:size;display:grid;place-items:center;border:1px solid var(--line);
 background:repeating-linear-gradient(#ffffff05 0 1px,transparent 1px 4px),radial-gradient(circle,#12283a,#07111c 72%)}
#briefing #brMap{display:block;width:calc(min(100cqw,100cqh) - .9em);height:calc(min(100cqw,100cqh) - .9em);cursor:crosshair;touch-action:none;transition:opacity .2s}
#briefing #brMap[data-fixed]{cursor:default}
#briefing .brMap[data-wait] #brMap{opacity:.22}
#briefing #brWait{position:absolute;color:var(--ice);font:1.1em var(--small);letter-spacing:.04em}
#briefing #brWait:empty{display:none}
#briefing #brRead{flex:none;display:flex;align-items:stretch;min-height:4.4em;border:1px solid var(--line);background:#101c2a}
#briefing #brRead[data-wait]>*{visibility:hidden}
#briefing .brTone{--tone:var(--ice);flex:1;display:flex;align-items:center;gap:.8em;padding:.5em .95em;border-left:.28em solid var(--tone)}
#briefing .brTone[data-tone=heard]{--tone:var(--gold)}
#briefing .brTone[data-tone=seen]{--tone:var(--red)}
#briefing .brTone i{flex:none;width:1.5em;height:1.5em;background:var(--tone);clip-path:polygon(38% 74%,86% 14%,100% 26%,40% 98%,0 56%,14% 42%)}
#briefing .brTone:not([data-tone=clear]) i{clip-path:polygon(evenodd,50% 0,100% 92%,0 92%,50% 0,50% 32%,42% 34%,45% 62%,55% 62%,58% 34%,50% 32%,50% 68%,43% 70%,43% 80%,57% 80%,57% 70%,50% 68%)}
#briefing .brTone b{display:block;color:var(--tone);font:1.5em/1.05 var(--title);letter-spacing:.02em}
#briefing .brTone small{color:var(--text)}
#briefing dl{display:flex}
#briefing dl div{display:flex;flex-direction:column;justify-content:center;gap:.15em;padding:.45em .95em;border-left:1px solid var(--line)}
#briefing dt{color:var(--muted);font:.86em/1.2 Space;white-space:nowrap}
#briefing dd{font:1.25em/1.1 var(--small);white-space:nowrap}

#briefing #brOrders{display:flex;flex-direction:column;gap:.52em;overflow:auto;overscroll-behavior:contain;padding:var(--p);border:1px solid var(--line);background:#101c2a}
#briefing #brOrders>*{flex:none}
#briefing .brFront{display:grid;gap:.45em;padding:.6em .8em;border:1px solid var(--line);background:linear-gradient(90deg,#1b2d41,#142334)}
#briefing .brFront header{height:auto;padding:0;background:none;justify-content:space-between;align-items:baseline}
#briefing .brFront header b{font:1.35em/1.1 var(--title);text-transform:uppercase;letter-spacing:.02em}
#briefing .brFront small{white-space:nowrap}
#briefing .brBar{position:relative;height:.85em;background:linear-gradient(90deg,var(--on) var(--got),var(--off) 0);clip-path:polygon(.4em 0,100% 0,calc(100% - .4em) 100%,0 100%)}
#briefing .brBar i{position:absolute;inset:0 auto 0 calc(var(--got) - 1.5px);width:3px;background:#06121e}
#briefing .brSides{display:flex;justify-content:space-between;gap:1em}
#briefing .brSides span:last-child{text-align:right}
#briefing .brSides b{display:block;color:var(--side);font:1.1em/1.15 var(--small)}
#briefing .brSides [data-own] b:before{content:'';display:inline-block;width:.6em;height:.6em;margin-right:.45em;background:var(--side);transform:rotate(45deg) translateY(-.08em)}
#briefing .brPerks b{display:block}
#briefing :is(.brKinds,.brLevels){display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:.45em}
#briefing .brKinds button{justify-content:space-between;min-height:3em;text-align:left}
#briefing .brKinds small{flex:none}
#briefing .brKinds b{font:1.35em/1.1 var(--title);text-transform:uppercase;letter-spacing:.02em}
#briefing .brLevels button{flex-direction:column;gap:.3em;min-height:3.2em;padding:.4em .2em}
#briefing .brLevels i{display:flex;gap:.18em;height:.62em}
#briefing .brLevels u{width:.42em;height:100%;background:#5f788b;transform:skewX(-16deg)}
#briefing :is(.brKinds,.brLevels) button[aria-pressed=true]{color:var(--gold);border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold);background:linear-gradient(112deg,${kit.slot[0]},${kit.slot[1]})}
#briefing .brLevels [aria-pressed=true] u{background:var(--gold)}
/* What a level opens, with the padlock of the Commander ID. */
#briefing .brLevels [data-locked]{opacity:1;color:#8fa5b5;background:#0a1523}
#briefing .brLevels small{position:relative;padding-left:1.05em;font:.94em var(--small);white-space:nowrap;color:#b3c5d4}
#briefing .brLevels small:before,#briefing .brLevels small:after{content:'';position:absolute;box-sizing:border-box}
#briefing .brLevels small:before{left:0;bottom:.12em;width:.8em;height:.58em;background:#b3c5d4;border-radius:1px}
#briefing .brLevels small:after{left:.12em;bottom:.62em;width:.56em;height:.5em;border:.12em solid #b3c5d4;border-bottom:0;border-radius:50% 50% 0 0}
#briefing #brOrders dl{border:1px solid var(--line);min-height:2.4em}
#briefing #brOrders dl div{flex:1 1 auto;white-space:nowrap;flex-direction:row;align-items:center;justify-content:space-between;gap:.5em}
#briefing #brOrders dl div:first-child{border:0}
#briefing ol{display:grid;gap:.35em}
#briefing ol :is(button,div){display:flex;width:100%;justify-content:flex-start;align-items:center;gap:.95em;min-height:2.8em;padding:.2em .9em;text-align:left;border:1px solid var(--line);background:linear-gradient(90deg,#1b2d41,#142334)}
#briefing ol span b{display:block;line-height:1.25}
#briefing .brNumber{flex:none;display:grid;place-items:center;width:1.65em;height:1.65em;margin:.35em;transform:rotate(45deg);border:1.5px solid #ffd082;background:#06121e}
#briefing .brNumber b{transform:rotate(-45deg);color:#ffd082;font:600 1em/1 Space}
#briefing ol button:is(:hover,:focus-visible) .brNumber{background:#ffd082}
#briefing ol button:is(:hover,:focus-visible) .brNumber b{color:#06121e}
#briefing .brPost{flex:none;display:grid;place-items:center;width:1.9em;height:2.1em;background:${sideInk.none};clip-path:polygon(0 6%,100% 6%,100% 94%,0 94%)}
#briefing .brPost b{color:#06121e;font:600 1em/1 Space}
#briefing .brPost[data-holder=ours]{background:${sideInk.ours};clip-path:polygon(0 0,100% 0,100% 62%,50% 100%,0 62%)}
#briefing .brPost[data-holder=theirs]{background:${sideInk.theirs};clip-path:polygon(50% 0,100% 38%,100% 100%,0 100%,0 38%)}
#briefing .brMarks{display:grid;grid-template-columns:repeat(auto-fill,minmax(13em,1fr));gap:.35em}
#briefing .brMarks :is(button,div){display:flex;width:100%;justify-content:flex-start;align-items:center;gap:.7em;min-height:2.8em;padding:.2em .8em;text-align:left;border:1px solid var(--line);background:linear-gradient(90deg,#1b2d41,#142334)}
#briefing .brMarks span b{display:block;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#briefing .brPin{flex:none;display:grid;place-items:center;width:1.8em;height:1.8em;border:1.5px solid var(--text);border-radius:50% 50% 50% 0;color:var(--text);background:#06121e;font:600 .95em/1 Space;text-transform:uppercase}
#briefing .brPin[data-yours]{color:var(--gold);border-color:var(--gold)}
#briefing .brKey{display:grid;grid-template-columns:repeat(auto-fill,minmax(10.5em,1fr));gap:.3em .8em}
#briefing .brKey span{display:flex;align-items:center;gap:.55em;font-size:.94em}
#briefing .brKey canvas{flex:none;width:1.6em;height:1.6em;border-radius:50%}
#briefing .brNote{font-size:.94em}

#briefing .brSquad{grid-template-rows:minmax(0,1fr) auto}
#briefing .brPads{display:flex;gap:var(--gap);min-height:0}
#briefing .brPads>*{flex:1 1 0}
#briefing .brPads>.brYou{flex-grow:1.5}
#briefing .brPick{position:absolute;inset:0;z-index:2;min-height:0;border:0;background:none;box-shadow:none}
#briefing .brPick:focus-visible{outline-offset:-3px}
#briefing .brPad:has(.brPick:hover){border-color:#8ba2b3}
#briefing .brPad[data-chosen]{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}
#briefing .brPad{position:relative;display:flex;flex-direction:column;min-height:0;border:1px solid var(--line);background:linear-gradient(106deg,#18293b,#101b2a)}
#briefing .brPad h4{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:.88em/1.3 var(--small);letter-spacing:.08em;color:var(--gold)}
#briefing .brWho{flex:none;display:flex;align-items:center;gap:.85em;padding:.65em .95em}
#briefing .brWho>span{flex:none;width:3em}
#briefing .brWho svg{display:block;width:100%;height:auto}
#briefing .brWho :is(h2,small){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#briefing .brDock{position:relative;isolation:isolate;flex:1;min-height:0;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;border-block:1px solid var(--line)}
#briefing .brDock:before{content:'';position:absolute;inset:0;z-index:-2;background:#0b1828 url(${artAt('pause/hangar')}) center bottom / cover;image-rendering:pixelated}
#briefing .brBeam{position:absolute;z-index:-1;left:50%;bottom:4%;width:min(17em,78%);height:88%;transform:translateX(-50%);
 background:radial-gradient(ellipse at 50% 100%,#79ead64d,transparent 62%) bottom / 100% 34% no-repeat,linear-gradient(0deg,#79ead633,transparent 80%);clip-path:polygon(14% 0,86% 0,100% 100%,0 100%)}
#briefing [data-ready] .brBeam{background:radial-gradient(ellipse at 50% 100%,#a9fff0a6,transparent 66%) bottom / 100% 40% no-repeat,linear-gradient(0deg,#79ead68c,#79ead61a);animation:brPulse 1s ease-in-out}
@keyframes brPulse{50%{filter:brightness(1.45)}}
#briefing .brDock canvas{height:86%;aspect-ratio:52/67;margin-bottom:2.2%;image-rendering:pixelated;filter:drop-shadow(2px 3px 0 #04071080)}
#briefing .brState{position:absolute;left:0;top:0;padding:.35em .8em;font:.95em/1.2 var(--small);text-transform:uppercase;letter-spacing:.06em;color:var(--muted);background:#08131fd9}
#briefing [data-ready] .brState{color:#0d2429;background:var(--ice)}
#briefing .brKit{flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto auto;min-height:4.7em}
#briefing .brKit>div{display:flex;align-items:center;gap:.5em;padding:.45em .8em;border-left:1px solid var(--line);flex-wrap:wrap;align-content:center}
#briefing .brKit>:not(.brArm){display:grid;grid-template-columns:auto 1fr;gap:.2em .5em}
#briefing .brKit>:not(.brArm) small{grid-column:1/-1}
#briefing .brKit>div:first-child{border:0}
#briefing .brKit b{font:1.2em/1.1 var(--small)}
#briefing .brArm{flex-wrap:nowrap!important}
#briefing .brArm span{flex:none}
#briefing .brArm b{display:block;font:1.5em/1.05 var(--title);text-transform:uppercase}
#briefing .brGun{flex:1;height:3.4em;background:url(${artAt('mission/menus/weapons')}) center var(--row) / auto 1700% no-repeat;image-rendering:pixelated}
#briefing .brGun.brFitted{background:center/contain no-repeat}
#briefing .brLoot{flex:none;width:1.6em;height:1.6em}
#briefing .brLoot svg{display:block;width:100%;height:100%}
#briefing .brEmpty{align-items:center;justify-content:center;gap:.6em;position:relative;border:1px dashed #405466;color:#94aabc;background:repeating-linear-gradient(-45deg,#0d1825 0 4px,#101c2a 4px 8px)}
#briefing .brEmpty h4{position:absolute;left:.95em;top:.8em;color:#94aabc}
#briefing .brEmpty i{width:4.6em;height:1.7em;border:2px solid #4d6478;border-radius:50%;box-shadow:0 0 0 .5em #0d182580,0 0 0 calc(.5em + 1px) #33475a}
#briefing .brEmpty b{font:1.25em/1 var(--title);text-transform:uppercase;letter-spacing:.03em}
#briefing .brPad:not(.brYou) .brKit{grid-template-columns:minmax(0,1fr)}
#briefing .brSquad aside{display:grid;grid-template-columns:minmax(0,2.1fr) minmax(0,1fr) minmax(0,1fr);gap:var(--g)}
#briefing .brAboard p{margin-top:.5em}
#briefing .brCrew{display:flex;gap:.45em;margin-top:.5em;padding:2px;overflow-x:auto;overscroll-behavior-x:contain}
#briefing .brMate{flex:1 0 6em;max-width:8.5em;flex-direction:column;gap:0;padding:.2em;min-height:0;background:linear-gradient(#253846,#0f1c29)}
#briefing .brMate canvas{width:100%;height:4em;object-fit:contain;image-rendering:pixelated}
#briefing .brMate span{width:100%;text-align:center}
#briefing .brMate :is(b,small){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#briefing .brMate b{font:1.15em/1.15 var(--title);text-transform:uppercase;letter-spacing:.03em}
#briefing .brMate[data-on]{border-color:var(--ice);box-shadow:inset 0 0 0 1px var(--ice)}
#briefing .brMate[data-on] small{color:var(--ice)}
#briefing .brSquad ul{display:flex;flex-wrap:wrap;gap:.45em;margin-top:.5em}
#briefing .brSquad li{padding:.35em .75em;border:1px solid var(--line);background:#14232f}
#briefing li[data-tone]:before{content:'';display:inline-block;width:.6em;height:.6em;margin-right:.5em;background:var(--ice)}
#briefing li[data-tone=heard]:before{background:var(--gold);transform:rotate(45deg)}
#briefing li[data-tone=seen]:before{background:var(--red);clip-path:polygon(50% 0,100% 100%,0 100%)}

#briefing[data-steady],#briefing[data-steady] *{animation:none!important;transition:none!important}
@media(prefers-reduced-motion:reduce){#briefing,#briefing *{animation:none!important;transition:none!important}}
@media(max-height:560px) and (min-aspect-ratio:1/1){
 #briefing .brFrame{width:100%;height:100%;display:grid;grid-template:auto minmax(0,1fr) auto/auto auto minmax(0,1fr) auto;clip-path:none}
 #briefing .brFrame:before{clip-path:none}
 #briefing header{display:contents}
 #briefing header img{display:none}
 #briefing h1{border:0;padding:0 0 0 var(--g)}
 #briefing :is(h1,.brWhere,header button){grid-row:1;align-self:center}
 #briefing .brWhere{padding:0 1.2em 0 .8em}
 #briefing nav{grid-area:1/3;border-block:0;border-inline:1px solid var(--line)}
 #briefing nav button{height:100%;min-height:44px}
 #briefing header button{grid-column:4;min-height:44px;border:0;padding:0 var(--g);background:none}
 #briefing :is(.brStep,footer){grid-column:1/-1}
 #briefing .brStep{border-top:1px solid var(--line)}
 #briefing .brStep{gap:.8em;padding:.7em var(--g)}
 #briefing footer{min-height:0;padding-block:.35em}
 #briefing #brRead{min-height:0}
 #briefing :is(#brMates small,.brKit>:not(.brArm) small,.brPad:not(.brYou) h4 span){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 #briefing .brPad h4{letter-spacing:0}
 #briefing .brSquad aside{grid-template-columns:minmax(0,1fr)}
 #briefing .brSquad aside>:not(.brAboard),#briefing .brAboard .brLine{display:none}
 #briefing .brMate{flex-direction:row;gap:.6em;max-width:14em;min-height:44px}
 #briefing .brMate canvas{width:2.6em;height:2.6em}
 #briefing .brMate span{text-align:left}
}
@media(max-aspect-ratio:1/1){
 #stage:has(#briefing){width:100vw;height:100vh;height:100dvh}
 #stage:has(#briefing)>canvas{height:56.25vw}
 #briefing{font-size:clamp(12px,3.1vw,20px)}
 #briefing dl div{padding-inline:.6em}
 #briefing .brFrame{width:100%;height:100%}
 #briefing .brStep{display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain}
 #briefing .brStep>*{flex:none}
 #briefing .brGround{position:static}
 #briefing .brMap{flex:none;container-type:inline-size;aspect-ratio:1}
 #briefing #brMap{width:calc(100cqw - 1em);height:calc(100cqw - 1em);touch-action:pan-y}
 #briefing #brRead{flex-wrap:wrap}
 #briefing .brTone{flex:1 0 100%}
 #briefing #brRead dl{flex:1 0 100%;border-top:1px solid var(--line)}
 #briefing #brRead dl div{flex:1}
 #briefing #brRead dl div:first-child{border-left:0}
 #briefing #brOrders{overflow:visible}
 #briefing .brPads{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
 #briefing .brPad:not(.brYou) h4 span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 #briefing .brPad h4{letter-spacing:0}
 #briefing .brYou{order:-1;grid-column:1/-1;height:max(24em,52dvh)}
 #briefing .brPad:not(.brYou){height:max(15em,30dvh)}
 #briefing .brPad:not(.brYou) .brWho>span,#briefing .brPad:not(.brYou) .brGun{display:none}
 #briefing .brMate{flex:0 0 7em}
 #briefing footer{flex-wrap:wrap}
 #briefing #brMates{flex:1 0 100%}
 #briefing #brMates li{flex:1}
 #briefing .brEmpty i{display:none}
 #briefing .brSquad aside{display:grid;grid-template-columns:1fr}
}
@media(max-width:620px),(max-height:560px){
 #briefing #brOrders dl div{flex-direction:column;align-items:flex-start;justify-content:center;gap:.1em}
}
@media(max-width:620px){
 #briefing .brKinds button{flex-direction:column;align-items:flex-start;justify-content:center;gap:.15em}
 #briefing #brMates small{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 #briefing header{gap:.8em;padding:0 .9em}
 #briefing header img{display:none}
 #briefing h1{border:0;padding:0}
 #briefing .brStep{padding:.9em}
 #briefing .brLevels b{font-size:.94em}
 #briefing .brLevels small span{display:none}
 #briefing footer{padding-inline:.9em}
 #briefing footer button{min-width:9.5em}
}
@media(pointer:coarse){
 #briefing kbd{display:none}
 #briefing :is(button,footer button,nav button,.brKinds button,.brLevels button,ol button){min-height:44px}
 #briefing header{height:auto;min-height:calc(44px + .7em)}
}
`;
