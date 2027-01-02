import { artAt } from '../platform/art.ts';
import { UI_ENTER } from '../platform/uiMotion.ts';
import { kit } from '../platform/kitSurface.ts';
import { sideInk } from '../platform/postMark.ts';
import { plates } from './missionPlates.ts';
import { rarityStyle } from './rarityFrame.ts';
import { panelInk } from './panelInk.ts';
// The layout of a mission's planning, in the pause menu's plates, type and colors: the map and its key beside the
// orders, the four pads over the crew, and one long column of each on a phone held upright.
export const briefingStyle = `${plates('#briefing')}
${rarityStyle}
#briefing{
 ${panelInk}
 position:absolute;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;isolation:isolate;overflow:hidden;
 padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
 background:radial-gradient(ellipse at 27% 35%,#0c3444ec,#04101cf9 79%);color:var(--text);text-align:left;
 font:clamp(11px,min(1.14vw,1.92dvh),26px)/1.25 Space,sans-serif;letter-spacing:0;
 touch-action:manipulation;user-select:none;-webkit-user-select:none;cursor:default;pointer-events:auto;animation:brRise ${UI_ENTER}s ease-out
}
@keyframes brRise{from{opacity:0}}
#briefing [hidden]{display:none!important}
/* Keep the console at the viewport edges when the tactical map takes over.
   The mission sheet keeps its own modal focus and input capture. */
#briefing .brFrame{width:100%;height:100%;--p:.85em;--g:1em;clip-path:none;padding:0;background:none}
#briefing .brFrame:before{display:none}
#briefing header{background:linear-gradient(#04111ef7,#071622d9);box-shadow:inset 0 -1px #77e0ee49}
#briefing h1{padding:0;border:none;color:var(--text)}
#briefing header button{color:var(--ice);background:none;box-shadow:none;border:0}
#briefing .brWhere{font:1em var(--reading)}
@media(min-aspect-ratio:2/1) and (min-height:561px){
 #briefing .brStep{padding-inline:max(var(--g),calc((100% - 106em)/2))}
}
#briefing h1{line-height:1.15}
#briefing[data-pad] kbd span:first-child,#briefing:not([data-pad]) kbd span+span{display:none}
#briefing[data-pad] .brPick:focus,#briefing[data-pad] nav button:focus{outline-offset:-3px}
#briefing [aria-selected=false]:disabled{color:var(--muted)}
#briefing nav button:enabled:hover{color:var(--text);box-shadow:inset 0 -2px var(--ice)}
#briefing .brLine[data-expedition] h3{text-transform:none}
#briefing .brLine small{font-size:.82em;letter-spacing:.03em;text-transform:uppercase}
#briefing .brStep{background:repeating-linear-gradient(127deg,transparent 0 4px,#abc9e405 4px 5px)}
#briefing[data-touch] kbd{display:none}
#briefing nav{position:relative;flex:none;display:flex;align-items:center;background:linear-gradient(${kit.nav[0]},${kit.nav[1]});border-block:1px solid #173245;box-shadow:none}
#briefing nav kbd{position:absolute;left:1.2em;z-index:1;pointer-events:none}
#briefing nav kbd:last-child{left:auto;right:1.2em}
#briefing nav button{flex:1;height:2em;min-height:0;border:0;background:none;box-shadow:none;color:#a8bed0;font:1.5em/1 var(--title);text-transform:uppercase;letter-spacing:.025em}
#briefing nav button i{display:grid;place-items:center;width:1.35em;height:1.35em;font:normal .62em/1 var(--small);color:#a8bed0;border:1px solid #60798c}
#briefing nav button[aria-selected=true] i{color:#131d2a;border-color:var(--gold);background:var(--gold)}
#briefing nav button[aria-selected=true]{color:var(--gold);background:linear-gradient(#ffca7500,#ffca751b);text-shadow:0 2px 1px #100a04;box-shadow:inset 0 -2px ${kit.underline}}
#briefing nav button:focus-visible{outline-offset:-3px}
#briefing footer{position:relative;flex:none;display:flex;align-items:center;gap:var(--gap);min-height:3.9em;padding:.6em var(--g);border-top:1px solid #4a6176;background:var(--grain),linear-gradient(#112334,#0a1522);box-shadow:0 -.2em .75em #01061155}
#briefing #brSaid{flex:1;overflow-wrap:anywhere}
#briefing #brMates{display:flex;gap:.45em;max-width:54%}
#briefing #brMates:empty,#briefing:has(.brSquad:not([hidden])) #brMates{display:none}
#briefing #brMates li{display:flex;align-items:center;gap:.6em;padding:.3em .65em;border:1px solid;border-color:var(--edge);background:var(--plate)}
#briefing #brMates i{flex:none;width:.85em;height:.85em;border:2px solid #7d95a8;border-radius:50%}
#briefing #brMates li[data-ready] i{border:0;border-radius:0;background:var(--ice);clip-path:var(--tick)}
#briefing #brMates :is(b,small){display:block;max-width:14.5em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#briefing #brMates b{font:1.1em/1.1 var(--title);letter-spacing:.02em}
#briefing #brMates li[data-ready] small{color:var(--ice)}
#briefing #brMates li[data-leads] i{border-color:var(--gold);border-radius:0;transform:rotate(45deg) scale(.86)}
#briefing #brMates li[data-leads][data-ready] i{transform:none;background:var(--gold)}
#briefing #brSaid[data-refused]{color:var(--red)}
#briefing #brSaid[data-locked]{color:var(--ice)}
#briefing #brSaid[data-locked]:before{content:'';display:inline-block;width:.95em;height:.95em;margin-right:.6em;vertical-align:-.08em;background:var(--ice);clip-path:var(--tick)}
#briefing #brHeard{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
#briefing .brStep{flex:1;min-height:0;display:grid;gap:var(--g);padding:var(--g)}
#briefing .brBrief{grid-template-columns:minmax(0,1.11fr) minmax(0,1fr)}
#briefing .brGround{display:grid;grid-template:minmax(0,1fr) auto/minmax(0,1fr) 11.9em;gap:.65em;min-height:0}
#briefing #brRead{grid-column:1/-1}
#briefing #brKeys{grid-area:1/2;display:flex;flex-direction:column;gap:.7em;overflow:auto;overscroll-behavior:contain;padding:var(--p);border:0;border-left:1px solid #83e8fa59;background:linear-gradient(#061725e3,#04111df2);box-shadow:none}
#briefing .brMap{position:relative;min-height:0;container-type:size;display:grid;place-items:center;border:1px solid #41718658;box-shadow:none;
 background:linear-gradient(90deg,#a7ffd709 1px,transparent 1px) center/2em 2em,linear-gradient(#a7ffd709 1px,transparent 1px) center/2em 2em,radial-gradient(circle,#175069,#061726c9 72%)}
#briefing .brMap:before{content:'';position:absolute;inset:.3em;pointer-events:none;border:2px solid #92cbbb;
 clip-path:polygon(0 0,1em 0,1em 1em,calc(100% - 1em) 1em,calc(100% - 1em) 0,100% 0,100% 1em,calc(100% - 1em) 1em,calc(100% - 1em) calc(100% - 1em),100% calc(100% - 1em),100% 100%,calc(100% - 1em) 100%,calc(100% - 1em) calc(100% - 1em),1em calc(100% - 1em),1em 100%,0 100%,0 calc(100% - 1em),1em calc(100% - 1em),1em 1em,0 1em)}
#briefing #brMap{display:block;width:calc(min(100cqw,100cqh) - .9em);height:calc(min(100cqw,100cqh) - .9em);cursor:crosshair;touch-action:none;transition:opacity .2s}
#briefing #brMap[data-fixed]{cursor:default}
#briefing .brMap[data-wait] #brMap{opacity:0}
#briefing #brWait{position:absolute;color:var(--ice);font:1.1em var(--small);letter-spacing:.04em}
#briefing #brWait:empty{display:none}
#briefing #brRead{display:flex;align-items:stretch;min-height:4.85em;border:1px solid;border-color:var(--edge);background:var(--plate);box-shadow:var(--raised)}
#briefing #brRead[data-wait]>*{visibility:hidden}
#briefing .brTone{--tone:var(--ice);flex:1;display:flex;align-items:center;gap:.8em;padding:.48em .8em;border-left:.28em solid var(--tone);background:linear-gradient(90deg,color-mix(in srgb,var(--tone) 12%,transparent),transparent)}
#briefing .brTone[data-tone=heard]{--tone:var(--gold)}
#briefing .brTone[data-tone=seen]{--tone:var(--red)}
#briefing .brTone i{flex:none;width:1.5em;height:1.5em;background:var(--tone);clip-path:var(--tick)}
#briefing .brTone:not([data-tone=clear]) i{clip-path:var(--warn)}
#briefing .brTone .brMode{display:block;color:var(--muted);text-transform:uppercase;font:.84em/1.3 var(--small);letter-spacing:.12em}
#briefing #brRead dl{background:#06101b57}
#briefing #brRead dd{margin-top:.16em}
#briefing .brTone b{display:block;color:var(--tone);font:1.5em/1.05 var(--title);letter-spacing:.02em}
#briefing .brTone small{color:var(--text)}
/* Do not resize the map under the pointer when terrain pushes a landing aside. */
@media(min-aspect-ratio:1/1){
 #briefing #brRead{position:relative}
 #briefing .brMoved{position:absolute;bottom:calc(100% + .9em);left:.45em;padding:.4em .65em;background:#081524f2;border-left:2px solid var(--gold);pointer-events:none}
}
#briefing #brOrders{display:flex;flex-direction:column;gap:.54em;overflow:auto;scroll-padding-block:.6em;overscroll-behavior:contain;padding:var(--p);border:0;border-left:1px solid #83e8fa59;background:linear-gradient(#061725e3,#04111df2);box-shadow:none}
#briefing #brOrders>*{flex:none}
#briefing .brFront{display:grid;gap:.36em;padding:.62em .85em;border:1px solid;border-color:var(--edge);box-shadow:var(--raised);background:var(--grain),var(--plate)}
#briefing .brBattle{display:flex;justify-content:space-between;align-items:center;gap:.5em}
#briefing .brBattle b{font:1.35em/1.1 var(--title);text-transform:uppercase;letter-spacing:.02em}
#briefing .brBattle small{color:var(--text);white-space:nowrap}
#briefing .brFront strong{font:1em var(--small)}
#briefing .brBar{position:relative;height:.68em;background:linear-gradient(transparent 50%,#0003 50%),linear-gradient(90deg,var(--on) var(--got),var(--off) 0);clip-path:polygon(.4em 0,100% 0,calc(100% - .4em) 100%,0 100%)}
#briefing .brBar i{position:absolute;inset:0 auto 0 calc(var(--got) - 1.5px);width:3px;background:#06121e}
#briefing .brSides{display:flex;justify-content:space-between;gap:1em}
#briefing .brSides span:last-child{text-align:right}
#briefing .brSides b{display:block;color:var(--side);font:1em/1.15 Space}
#briefing .brSides [data-own] b:before{content:'';display:inline-block;width:.6em;height:.6em;margin-right:.45em;background:var(--side);transform:rotate(45deg) translateY(-.08em)}
#briefing .brPerks b{display:block;color:var(--ice);font:1.09em/1.2 var(--title);text-transform:uppercase;letter-spacing:.025em}
#briefing :is(.brKinds,.brLevels){display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:.45em}
#briefing .brKinds button{justify-content:space-between;min-height:2.85em;text-align:left;padding:.4em .75em}
#briefing .brKinds [aria-pressed=true] b:before{content:'';display:inline-block;width:.68em;height:.68em;margin-right:.45em;background:var(--gold);clip-path:var(--tick)}
#briefing .brKinds+p{color:var(--text);font-size:1em;line-height:1.3}
#briefing .brKinds small{flex:none}
#briefing .brKinds:has(button:nth-child(3)) button{flex-direction:column;gap:.2em;padding:.4em .12em}
#briefing .brKinds:has(button:nth-child(4)){grid-template-columns:1fr 1fr;grid-auto-flow:row}
#briefing .brKinds:has(button:nth-child(3)) [aria-pressed=true] b:before{display:none}
#briefing .brKinds b{font:1.35em/1.1 var(--title);text-transform:uppercase;letter-spacing:.02em}
#briefing .brLevels button{flex-direction:column;gap:.3em;min-height:3.1em;padding:.4em .2em}
#briefing .brLevels i{display:flex;gap:.18em;height:.62em}
#briefing .brLevels u{width:.42em;height:100%;background:#88a3b7;transform:skewX(-16deg)}
#briefing :is(.brKinds,.brLevels) button[aria-pressed=true]{color:var(--gold);border-color:var(--gold);box-shadow:inset 0 -3px var(--gold);background:linear-gradient(112deg,${kit.slot[0]},${kit.slot[1]})}
#briefing .brLevels [aria-pressed=true] u{background:var(--gold)}
/* What a level opens, with the padlock of the Commander ID. */
#briefing .brLevels [data-locked]{opacity:1;color:#8fa5b5;background:#0a1523}
#briefing .brLevels small{position:relative;padding-left:1.05em;font:.94em var(--small);white-space:nowrap;color:#b3c5d4}
#briefing .brLevels small:before,#briefing .brLevels small:after{content:'';position:absolute;box-sizing:border-box}
#briefing .brLevels small:before{left:0;bottom:.12em;width:.8em;height:.58em;background:#b3c5d4;border-radius:1px}
#briefing .brLevels small:after{left:.12em;bottom:.62em;width:.56em;height:.5em;border:.12em solid #b3c5d4;border-bottom:0;border-radius:50% 50% 0 0}
#briefing #brOrders dl{border:1px solid #2c4155;min-height:2.35em;box-shadow:var(--socket);background:#0a1521}
#briefing #brOrders dl div{flex:1 1 auto;white-space:nowrap;flex-direction:row;align-items:center;justify-content:space-between;gap:.3em;padding:.45em .65em}
#briefing #brOrders dl div:first-child{border:0}
#briefing #brOrders .brInterior{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
#briefing #brOrders .brInterior div:nth-child(odd){border-left:0}
#briefing #brOrders .brInterior div:nth-child(n+3){border-top:1px solid var(--line)}
#briefing #brOrders .brInterior dt{white-space:normal}
#briefing .brFleet{border-left:3px solid var(--gold)}
#briefing .brFleet .brBattle b{color:var(--gold)}
#briefing .brFleet .brSides b{flex:1;min-width:0;--side:${sideInk.ours}}
#briefing .brFleet .brSides b+b{--side:${sideInk.theirs}}
#briefing .brFleet p{line-height:1.24;color:var(--text)}
#briefing .brFleet .brRate{display:flex;gap:.55em;align-items:center;margin-top:.3em;font:1em var(--small)}
#briefing .brFleet .brRate i{flex:1;height:.42em;background:linear-gradient(90deg,var(--side) var(--got),${kit.edge[3]} 0)}
#briefing .brFleet .brForecast{color:var(--gold);word-spacing:.08em;white-space:pre-wrap}
#briefing .brFleet>small{line-height:1.25;white-space:normal}
#briefing .brDoctrine{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,13.5em),1fr));gap:.45em}
#briefing .brDoctrine div{--tone:${sideInk.ours};padding:.42em .68em;background:var(--plate);border-left:.18em solid var(--tone);box-shadow:var(--raised)}
#briefing .brDoctrine div+div{--tone:${sideInk.theirs}}
#briefing .brDoctrine b{color:var(--text);font:1.14em/1.1 var(--title);letter-spacing:.025em;text-transform:uppercase}
#briefing .brDoctrine p{margin-top:.15em;color:var(--text);font-size:1em;line-height:1.25}
#briefing ol{display:grid;gap:.35em}
#briefing .brPosts{grid-template-columns:repeat(auto-fill,minmax(13.5em,1fr))}
#briefing ol :is(button,div){display:flex;width:100%;justify-content:flex-start;align-items:center;gap:.95em;min-height:2.8em;padding:.2em .9em;text-align:left;border:1px solid;border-color:var(--edge);background:var(--plate);box-shadow:var(--raised)}
#briefing ol span{flex:1}
#briefing ol.brFlank button{border-left:3px solid #ffd082;background:linear-gradient(105deg,#62432145,transparent),var(--plate)}
#briefing .brFlankPin{display:block;flex:none;width:.85em;height:.85em;margin:0 .35em;transform:rotate(45deg);border:2px solid #ffd082;background:#162531;box-shadow:inset 0 0 0 .17em #162531,inset 0 0 0 .55em #ffd082}
#briefing .brRange{flex:none;color:var(--ice);white-space:nowrap;font-size:1em}
#briefing ol button:after{content:'';width:.4em;height:.4em;flex:none;transform:rotate(45deg);border:solid var(--muted);border-width:1.5px 1.5px 0 0}
#briefing ol button:is(:hover,:focus-visible){background:linear-gradient(110deg,#64513760,transparent),var(--plate)}
#briefing ol span b{display:block;line-height:1.25}
#briefing ol button:is(:hover,:focus-visible) .brNumber{background:#ffd082}
#briefing ol button:is(:hover,:focus-visible) .brNumber b{color:#06121e}
#briefing .brMarks{display:grid;grid-template-columns:repeat(auto-fill,minmax(13em,1fr));gap:.35em}
#briefing .brMarks :is(button,div){display:flex;width:100%;justify-content:flex-start;align-items:center;gap:.7em;min-height:2.8em;padding:.2em .8em;text-align:left;border:1px solid;border-color:var(--edge);background:var(--plate);box-shadow:var(--raised)}
#briefing .brMarks span b{display:block;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#briefing .brPin{flex:none;display:grid;place-items:center;width:1.8em;height:1.8em;border:1.5px solid var(--text);border-radius:50% 50% 50% 0;color:var(--text);background:#06121e;font:600 .95em/1 Space;text-transform:uppercase}
#briefing .brPin[data-yours]{color:var(--gold);border-color:var(--gold)}
#briefing .brKey{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9.8em),1fr));gap:.55em .8em}
#briefing .brKey span{display:flex;align-items:center;gap:.55em;font-size:.93em;min-height:2.05em}
#briefing .brKey canvas{flex:none;width:1.6em;height:1.6em;border-radius:50%}
#briefing .brNote{font-size:.92em}
#briefing #brKeys .brNote{margin-top:auto;padding-top:.8em;border-top:1px solid var(--line)}
#briefing #brKeys{padding:.8em}
#briefing .brSquad{grid-template-rows:minmax(19.5em,1fr) auto;overflow:auto;overscroll-behavior:contain}
#briefing .brPads{display:flex;gap:var(--gap);min-height:0}
#briefing .brPads>*{flex:1 1 0}
#briefing .brPads>.brYou{flex-grow:1.5}
#briefing .brPick{position:absolute;inset:0;z-index:2;min-height:0;border:0;background:none;box-shadow:none}
#briefing .brPick:focus-visible{outline-offset:-3px}
#briefing .brPad:has(.brPick:hover){border-color:#8ba2b3}
#briefing .brPad[data-chosen]{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}
#briefing .brPad{position:relative;display:flex;flex-direction:column;min-height:0;border:1px solid;border-color:var(--edge);box-shadow:var(--raised);background:var(--plate)}
#briefing .brPad h4{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:.88em/1.3 var(--small);letter-spacing:.08em;color:var(--gold)}
#briefing .brPad h4:has(sg-pilot){display:flex;align-items:baseline;gap:.35em}
#briefing .brWho{flex:none;display:flex;align-items:center;gap:.85em;padding:.65em .95em}
#briefing .brWho>span{flex:none;width:3em}
#briefing .brWho>span svg{display:block;width:100%;height:auto}
#briefing .brWho :is(h2,small){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#briefing .brDock{position:relative;isolation:isolate;flex:1;min-height:0;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;border-block:1px solid #476071;box-shadow:var(--socket)}
#briefing .brDock:before{content:'';position:absolute;inset:0;z-index:-2;background:linear-gradient(0deg,#08192922,transparent 70%,#08142075),#0b1828 url(${artAt('pause/hangar')}) center bottom / cover;image-rendering:pixelated}
#briefing .brBeam{position:absolute;z-index:-1;left:50%;bottom:4%;width:min(17em,78%);height:88%;transform:translateX(-50%);
 background:radial-gradient(ellipse at 50% 100%,#79ead64d,transparent 62%) bottom / 100% 34% no-repeat,linear-gradient(0deg,#79ead633,transparent 80%);clip-path:polygon(14% 0,86% 0,100% 100%,0 100%)}
#briefing .brDock canvas{height:86%;aspect-ratio:52/67;margin-bottom:2.2%;image-rendering:pixelated;filter:drop-shadow(2px 3px 0 #04071080)}
#briefing .brKit{flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto auto;min-height:4.7em}
#briefing .brKit>div{display:flex;align-items:center;gap:.5em;padding:.45em .8em;border-left:1px solid var(--line);flex-wrap:wrap;align-content:center}
#briefing .brKit>:not(.brArm){display:grid;grid-template-columns:auto 1fr;gap:.2em .5em}
#briefing .brKit>:not(.brArm) small{grid-column:1/-1}
#briefing .brKit>div:first-child{border:0}
#briefing .brKit b{font:1.2em/1.1 var(--small)}
#briefing .brArm{position:relative;flex-wrap:nowrap!important;background:#0b17235e}
#briefing .brArm b{overflow-wrap:anywhere}
#briefing .brArm span{max-width:100%;flex:0 1 auto}
#briefing .brArm small[title]{display:block;color:var(--ice)}
#briefing .brArm b{display:block;font:1.5em/1.05 var(--title);text-transform:uppercase}
#briefing .brGun{flex:1;height:3.4em;background:url(${artAt('mission/menus/weapons')}) center var(--row) / auto 1700% no-repeat;image-rendering:pixelated}
#briefing .brGun.brFitted{background:center/contain no-repeat}
#briefing .brLoot{flex:none;width:1.6em;height:1.6em}
#briefing .brLoot svg{display:block;width:100%;height:100%}
#briefing .brEmpty{align-items:center;justify-content:center;gap:.6em;position:relative;border:1px dashed #405466;color:#94aabc;background:repeating-linear-gradient(-45deg,#0d1825 0 4px,#101c2a 4px 8px)}
#briefing .brEmpty h4{position:absolute;left:.95em;top:.8em;color:#94aabc}
#briefing .brEmpty i{width:4.6em;height:1.7em;border:2px solid #4d6478;border-radius:50%;box-shadow:0 0 0 .5em #0d182580,0 0 0 calc(.5em + 1px) #33475a}
#briefing .brEmpty[data-chosen]{border-style:solid;color:var(--gold);background:var(--rings) center / 74% auto no-repeat,linear-gradient(126deg,#292a2d,#0b1826)}
#briefing .brEmpty[data-chosen] i{border-color:var(--gold);background:#ffcc7e23;box-shadow:0 0 0 .5em #fbc06313,0 0 0 calc(.5em + 1px) #e4aa5257,0 0 2em #ffc37229}
#briefing .brPad[data-chosen] h4{color:var(--gold)}
#briefing .brPad[data-chosen] h4:before{content:'';display:inline-block;width:.65em;height:.65em;margin:.05em .6em .05em .12em;background:var(--gold);transform:rotate(45deg)}
#briefing .brEmpty b{font:1.25em/1 var(--title);text-transform:uppercase;letter-spacing:.03em}
#briefing .brPad:not(.brYou) .brKit{grid-template-columns:minmax(0,1fr)}
#briefing .brSquad aside{display:grid;grid-template-columns:minmax(0,2.1fr) minmax(0,1.1fr) minmax(0,1.2fr);gap:.8em}
#briefing .brSquad aside dl{display:grid;gap:.3em;margin-top:.5em}
#briefing .brSquad aside dl div{flex-direction:row;align-items:baseline;justify-content:space-between;gap:.8em;padding:.1em 0;border:0;border-bottom:1px solid #2c4051}
#briefing .brSquad aside dd{overflow:hidden;text-overflow:ellipsis;font-size:1.05em}
#briefing :is(.brAboard,#brPlan) p{margin-top:.5em}
#briefing .brAboard .brRisk{font-size:.96em;color:var(--gold);line-height:1.2}
#briefing .brCrew{display:flex;gap:.45em;margin-top:.5em;padding:3px;overflow-x:auto;overscroll-behavior-x:contain}
#briefing .brMate{flex:1 1 4.55em;min-width:4em;max-width:8.5em;flex-direction:column;gap:0;padding:.2em;min-height:0;background:var(--plate)}
#briefing .brMate canvas{width:100%;height:4em;object-fit:contain;image-rendering:pixelated}
#briefing .brMate span{width:100%;text-align:center}
#briefing .brMate :is(b,small){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#briefing .brMate b{font:1.15em/1.15 var(--title);text-transform:uppercase;letter-spacing:.03em}
#briefing .brMate[data-on]{border-color:var(--ice);box-shadow:inset 0 0 0 1px var(--ice)}
#briefing .brMate[data-on] small{color:var(--ice)}
#briefing .brMate[data-on]{background:linear-gradient(0deg,#20676080,transparent),var(--plate)}
#briefing .brMate:disabled{opacity:1;color:var(--muted)}
#briefing .brMate:disabled canvas{opacity:.5}
#briefing .brMate:disabled small{color:var(--red);white-space:normal}
#briefing .brSquad ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.36em;margin-top:.5em}
#briefing .brSquad li{padding:.4em .6em;border:1px solid;border-color:var(--edge);background:var(--plate);box-shadow:var(--raised)}
#briefing .brSupport li{display:flex;align-items:center;gap:.55em;min-height:3.45em;font-size:.94em}
#briefing .opIcon{flex:none;width:1.98em;height:1.76em;background:#0b1826;border:1px solid #3b5164;image-rendering:auto}
#briefing .brAid{grid-column:1/-1}
#briefing .brSquad .brPerks{grid-template-columns:repeat(auto-fit,minmax(min(100%,15em),1fr))}
#briefing .brPerks li{box-shadow:var(--socket);background:#091521;padding:.38em .7em}
#briefing .brPerks small{font:.94em/1.35 Space}
#briefing [data-tone] dd:before{content:'';display:inline-block;width:.6em;height:.6em;margin-right:.5em;background:var(--ice)}
#briefing [data-tone=heard] dd:before{background:var(--gold);transform:rotate(45deg)}
#briefing [data-tone=seen] dd:before{background:var(--red);clip-path:polygon(50% 0,100% 100%,0 100%)}
#briefing[data-steady],#briefing[data-steady] *{animation:none!important;transition:none!important}
@media(prefers-reduced-motion:reduce){#briefing,#briefing *{animation:none!important;transition:none!important}}
@media(max-height:560px) and (min-aspect-ratio:1/1){
 #briefing .brFrame{width:100%;height:100%;display:grid;grid-template:auto minmax(0,1fr) auto/auto auto minmax(0,1fr) auto;clip-path:none}
 #briefing .brFrame:before{clip-path:none}
 #briefing header{display:contents}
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
 #briefing #brKeys .brNote{display:none}
 #briefing :is(#brMates small,.brKit>:not(.brArm) small,.brPad:not(.brYou) h4 span){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 #briefing .brPad h4{letter-spacing:0}
 #briefing .brSquad{grid-template-rows:minmax(14.8em,calc(100% - 7em)) auto}
 #briefing .brSquad aside{grid-template-columns:minmax(0,1fr);gap:.8em}
 #briefing .brWho{padding:.32em .6em;gap:.45em}
 #briefing .brWho>span{width:2.3em}
 #briefing .brWho h2{font-size:1.7em}
 #briefing .brKit{min-height:3.85em}
 #briefing .brKit>div{padding:.28em .56em}
 #briefing .brKit .brArm{padding-inline:max(.56em,10px)}
 #briefing .brGun{height:2.75em}
 #briefing .brArm b{font-size:1.29em}
 #briefing .brSquad aside dl{display:flex;flex-wrap:wrap;gap:.55em 1.2em}
 #briefing .brSquad aside dl div{border:0}
 #briefing .brSupport ul{grid-template-columns:repeat(4,minmax(0,1fr))}
 #briefing .brMate{flex:1 0 9em;flex-direction:row;gap:.5em;max-width:14em;min-height:44px}
 #briefing .brMate canvas{flex:none;width:36px;height:36px}
 #briefing .brMate span{text-align:left}
}
@media(min-aspect-ratio:1/1) and (max-aspect-ratio:3/2){
 #briefing .brGround{grid-template:minmax(0,1fr) auto auto/minmax(0,1fr)}
 #briefing #brKeys{grid-area:3/1}
 #briefing #brKeys .brNote{display:none}
}
@media(max-height:560px) and (min-aspect-ratio:1/1){
 #briefing #brKeys{grid-area:1/2;gap:.4em;padding:.45em .55em}
 #briefing .brKey{gap:.25em}
 #briefing .brKey span{min-height:1.6em}
 #briefing .brGround{grid-template:minmax(0,1fr) auto/minmax(0,1fr) 10em}
 #briefing .brTone{padding:.35em .5em;gap:.48em}
 #briefing .brTone b{font-size:1.26em}
 #briefing #brRead dl div{padding:.32em .5em}
 #briefing .brSquad{padding-block:.5em}
 #briefing .brFrame{--g:.74em;--p:.65em}
 #briefing #brMates{max-width:42%}
 #briefing .brWhere{max-width:15vw}
 #briefing h1{max-width:19vw}
 #briefing .brPosts{grid-template-columns:minmax(0,1fr)}
}
@media(max-width:740px) and (min-aspect-ratio:1/1){
 #briefing #brKeys{padding:.25em .4em}
 #briefing #brKeys .brLine{display:none}
 #briefing .brKey{grid-template-columns:minmax(0,1fr)}
 #briefing .brKey span{gap:.25em;font-size:.86em}
 #briefing .brTone i,#briefing nav kbd{display:none}
 #briefing #brRead dl div{padding:.28em}
 #briefing #brRead dt{white-space:normal}
 #briefing #brRead dd{font-size:1em}
 #briefing .brKit .brGun{display:none}
 #briefing .brWho>span{width:1.8em}
 #briefing .brPads{gap:.4em}
 #briefing .brFrame{--g:.55em;--p:.5em}
 #briefing .brKinds button{flex-direction:column;gap:.15em;padding:.32em}
 #briefing .brKinds [aria-pressed=true] b:before{display:none}
 #briefing .brLevels small span{display:none}
 #briefing #brSaid{font-size:.95em}
 #briefing .brWhere{display:none}
 #briefing .brSupport ul{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-aspect-ratio:1/1){

 #stage:has(#briefing){width:100vw;height:100vh;height:100dvh}
 #stage:has(#briefing)>canvas{height:56.25vw}
 #briefing{font-size:clamp(12px,3.1vw,20px)}
 #briefing dl div{padding-inline:.6em}
 #briefing .brFrame{width:100%;height:100%}
 #briefing .brStep{display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain}
 #briefing .brStep>*{flex:none}
 #briefing .brGround{display:contents}
 #briefing .brGround>*{flex:none}
 #briefing #brKeys{order:1;overflow:visible}
 #briefing .brMap{container-type:inline-size;aspect-ratio:1}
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
 #briefing .brYou{order:-1;grid-column:1/-1;height:max(18em,35dvh)}
 #briefing .brPad:not(.brYou){height:max(13em,23dvh)}
 #briefing .brPad:not(.brYou) .brWho{padding:.45em .7em}
 #briefing .brPad:not(.brYou) .brKit{min-height:0}
 #briefing .brPad:not(.brYou) :is(.brWho,.brArm) small{display:none}
 #briefing .brPad:not(.brYou) .brWho>span,#briefing .brPad:not(.brYou) .brGun{display:none}
 #briefing .brMate{flex:0 0 7em}
 #briefing footer{flex-wrap:wrap}
 #briefing #brMates{flex:1 0 100%;max-width:100%}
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
 #briefing h1{border:0;padding:0}
 #briefing .brStep{padding:.6em .9em}
 #briefing .brLevels b{font-size:.94em}
 #briefing .brLevels small span{display:none}
 #briefing footer{padding-inline:.9em}
 #briefing footer button{min-width:9.5em}
}
@media(pointer:coarse){
 #briefing :is(button,footer button,nav button,.brKinds button,.brLevels button,ol button){min-height:44px}
 #briefing header{height:auto;min-height:calc(44px + .7em)}
}
`;
