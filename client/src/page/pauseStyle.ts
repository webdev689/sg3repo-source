import { menuMotion } from './motionStyle.ts';
import { kit } from '../platform/kitSurface.ts';
import { panelInk } from './panelInk.ts';
import { surfaceInk } from './starfarerSurface.ts';
import { commanderLook, evidenceLook } from './commanderLook.ts';
import { titlesLook } from './titlesLook.ts';
import { weaponLook } from './weaponLook.ts';
import { settingsStyle } from './settingsStyle.ts';
import { socialStyle } from './socialStyle.ts';
import { wardrobeStyle } from './commanderWardrobe.ts';
import { bannerStyle } from './commanderBanner.ts';
import { artAt } from '../platform/art.ts';
import { starfarerStyle } from './starfarerStyle.ts';

export const pauseStyle = `
/* The two confirmation cards replace Pause. Keep their choices legible at the smallest field size. */
#panel.view-clear .card{
 ${panelInk}${surfaceInk}
 width:min(92%,39em);max-height:94%;padding:1.5em 2em;font:clamp(13px,min(1.25vw,2.14dvh),26px)/1.3 var(--label);
 background:var(--grain),linear-gradient(126deg,#1b3043,#0a1420);box-shadow:var(--raised);border:1px solid;border-color:var(--edge)
}
#panel.view-clear .badge{font:.9em var(--label);gap:.8em;margin-bottom:.92em;color:var(--gold)}
#panel.view-clear .badge .crest{width:2.25em;height:1.75em;color:inherit}
#panel.view-clear .badge i{height:1px;border:0;background:var(--rail)}
#panel.view-clear h1{font:2.5em/1.06 var(--title);margin-bottom:.3em;color:var(--text)}
#panel.view-clear p{font:1.06em/1.46 var(--label);margin:0;color:#c5d8e4}
#panel.view-clear .row{gap:.8em;padding-top:1em;margin-top:1.2em;border-top:1px solid var(--line)}
#panel.view-clear .row button{flex:1;min-height:max(42px,2.86em);font:1.05em var(--label);letter-spacing:.02em;padding:.45em .75em}
#panel.view-clear #keep{background:${kit.resume};color:${kit.resumeText}}
#panel.view-clear #keep:before,#panel.view-clear #keep:after{display:none}
#panel.view-clear #keep:focus-visible,#panel.view-clear[data-pad] #keep:focus{outline:2px solid #17423e;outline-offset:-4px;box-shadow:none}
#panel.view-clear #erase{background:linear-gradient(#492b2d,#251c23);color:#ffc4ae}
#panel.view-clear .row button:hover{filter:brightness(1.14)}
@media(max-height:360px){
 #panel.view-clear .card{padding:.8em 1.2em}
 #panel.view-clear .badge{margin-bottom:.5em}
 #panel.view-clear h1{font-size:2em}
 #panel.view-clear .row{margin-top:.72em;padding-top:.66em}
}
#panel.view-paused{background:linear-gradient(90deg,#040a15b0,#08101a77,#040a15b0);justify-content:center;align-items:center}
#pause{
${panelInk} font:clamp(10px,min(1.2vw,2.04dvh),26px)/1.2 var(--label);color:var(--text);letter-spacing:0;
 position:relative;isolation:isolate;display:flex;flex-direction:column;margin:auto;width:min(91%,80em);height:min(91%,47.8em);
 background:linear-gradient(135deg,#b1c6d4,#475d70 15% 80%,#92aebe);padding:2px;clip-path:var(--cut)
}
#pause:before{content:'';position:absolute;inset:2px;clip-path:var(--cut);background:linear-gradient(125deg,#142334fa,#0a1420fc 52%,#101c29fa);z-index:-1}
#pause *{min-width:0;scrollbar-width:thin;scrollbar-color:#526c84 var(--hard)}
#pause :is(h2,h3,h4,p,b,strong,em){margin:0;font-weight:400;font-style:normal}
#pause :is(img,canvas,.pGun,.pSymbol){display:block;pointer-events:none;image-rendering:pixelated;flex-shrink:0}
#pause button{position:relative;display:flex;align-items:center;justify-content:center;color:inherit;font:inherit;letter-spacing:0;padding:0;margin:0;border:1px solid var(--line);background:#182a3a;box-shadow:inset 0 1px #ffffff0a;min-height:0}
#pause button:disabled{opacity:.45;cursor:default}
#pause button:active:not(:disabled){filter:brightness(1.35)}
@media (hover:hover){#pause button:hover:not(:disabled){border-color:var(--gold);filter:brightness(1.17)}}
#pause :is(button,input,[tabindex]):focus-visible,#panel[data-pad] #pause :is(button,input,[tabindex]):focus{outline:2px solid #affff4;outline-offset:-3px;z-index:2}
#pause kbd{display:inline-grid;place-items:center;padding:.14em .42em;min-width:1.65em;color:#dce9f2;font:1em/1.18 var(--small);border:1px solid #60798c;background:#182c3d;border-radius:.2em;box-shadow:0 2px #080f17}
#pause :is(h2,h3,h4){text-transform:uppercase}
#pause h2,#pause h3{font:2em/1.05 var(--title);letter-spacing:${kit.headingTrack}em}
#pause h2{text-overflow:ellipsis;overflow:hidden;white-space:nowrap;padding-right:.12em}
#pause h3{font-size:1.62em}
#pause h4{font:1.06em/1.06 var(--title);letter-spacing:.05em;color:var(--gold)}
#pause p{font:1.04em/1.42 var(--label);color:var(--muted)}
#pause .pSymbol{height:1.38em;aspect-ratio:1;background:currentColor;mask:url(${artAt('pause/symbols')}) var(--at) / 600% 300% no-repeat}
#pause .pGun{width:79%;aspect-ratio:16/7;background:url(${artAt('mission/menus/weapons')}) 0 var(--row) / 100% 1700% no-repeat}
#pause header{height:4.14em;flex:none;display:flex;align-items:center;gap:1.25em;padding:0 var(--g);background:linear-gradient(90deg,#091421,#15253790 40%,#09141fe0);clip-path:polygon(var(--corner) 0,calc(100% - var(--corner)) 0,100% var(--corner),100% 100%,0 100%,0 var(--corner))}
#pause header img{width:11em;max-height:75%;object-fit:contain}
#pause .pPaused,#pause .pLocation,#pause time{display:flex;align-items:center;gap:.86em;text-transform:uppercase;font:1em var(--label);color:var(--muted);letter-spacing:.04em}
#pause .pPaused{border-left:1px solid var(--line);padding-left:1.2em;margin-right:auto;gap:.54em;color:var(--gold)}
#pause .pPaused:before{content:'';height:.85em;width:.23em;background:currentColor;box-shadow:.39em 0 currentColor;margin-right:.39em}
#pause .pPaused[data-live]{white-space:nowrap;flex:none;gap:.72em;padding:.48em .72em;border:1px solid #a77b47;background:linear-gradient(102deg,#4d3523,#281f1c);box-shadow:var(--socket)}
#pause .pPaused[data-live]:before{width:.7em;margin:0;clip-path:polygon(0 0,100% 50%,0 100%);box-shadow:none}
#pause .pHerald time{flex:none;padding:.35em .54em;background:#06101de0;box-shadow:var(--socket)}
#pause .pHerald #continue{flex:none;min-height:max(32px,2.5em)}
#pause .pHerald .pLocation{overflow-wrap:anywhere}
#pause header b{color:#5d7589}
#pause time{color:var(--ice);font:1.1em var(--reading)}
#pause :is(#continue,#cmPlay){padding:0 .95em;gap:.85em;min-height:2.34em;color:${kit.resumeText};background:${kit.resume};border:0;font:1.05em var(--label);letter-spacing:.02em;clip-path:polygon(0 0,100% 0,100% calc(100% - .45em),calc(100% - .45em) 100%,0 100%)}
#pause :is(#continue,#cmPlay) kbd{color:#d0fff5;background:#18353a;box-shadow:none;border:0;font-size:.89em}
#pause :is(#continue,#cmPlay):focus-visible,#panel[data-pad] #pause :is(#continue,#cmPlay):focus{outline-color:#17423e}
#pause nav{display:flex;align-items:center;position:relative;flex:none;background:#0a1522;border-block:1px solid var(--line)}
#pause nav kbd{position:absolute;pointer-events:none;z-index:3;font-size:.85em;margin:0 1.25em}
#pause nav kbd:last-child{right:0}
#pause .pTab{flex:1;background:transparent;color:#a8bed0;font:1.62em/1 var(--title);letter-spacing:.025em;height:2.07em;gap:.46em;border:0;box-shadow:none}
#pause .pTab+.pTab:before{content:'';position:absolute;left:0;height:44%;width:1px;background:var(--line)}
#pause .pTab .pSymbol{height:.95em}
#pause .pTab[aria-selected=true]{color:var(--gold);background:linear-gradient(0deg,#463628,#222328 90%);box-shadow:inset 0 -3px var(--gold)}
#pause [role=tabpanel]{display:grid;grid-template-columns:minmax(0,37%) minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:var(--g);padding:var(--g);flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
#pause .pPane{border:1px solid var(--line);background:#101c2a;padding:var(--p);min-height:0}
#pause .pLine{display:flex;align-items:center;gap:.8em;flex:none}
#pause .pLine>i{height:1px;background:var(--line);flex:1}
#pause .pLine>span{color:var(--muted);font:.95em var(--small)}
#pause .pLine .pSymbol{height:1em}
#pause .pSmall,#pause #clear{font:.95em/1 var(--label);letter-spacing:.035em;padding:.35em .9em;min-height:2.1em;color:#dfebf2}
#pause .pCard{display:flex;flex-direction:column;padding:0;background:linear-gradient(106deg,#18293b,#101b2a)}
#pause .pHead{display:flex;align-items:center;gap:.83em;padding:.65em .88em;flex:none}
#pause .pHead>div{flex:1}
#pause .pHead h4{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pause .pHead .pSymbol{height:3.44em;color:#97b1cd}
#pause .pHead h2{margin-top:.04em;line-height:1.1}
#pause .pHead .pVitals{flex:0 0 44%;display:grid;gap:.46em}
#pause .pMeter{display:flex;align-items:center;gap:.45em;color:#ff766a;--fill:#e85248;--gleam:#ff9681}
#pause .pMeter+.pMeter{color:var(--ice);--fill:#52ccb8;--gleam:#97ffe0}
#pause .pMeter.low{color:var(--gold);--fill:#e6a151;--gleam:#ffd490}
#pause .pMeter .pSymbol,#pause .pBolt{width:1.15em;height:1.15em}
#pause .pBolt{display:block;background:currentColor;clip-path:polygon(48% 4%,90% 4%,54% 43%,79% 43%,12% 100%,38% 55%,16% 55%)}
#pause .pTrack{flex:1;height:.76em;background:#344456;transform:skew(-14deg);box-shadow:0 0 0 2px #08121f;position:relative}
#pause .pTrack b{display:block;height:100%;background:var(--fill);box-shadow:inset 0 .13em var(--gleam)}
#pause .pTrack:after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 1.5px),#08121f calc(10% - 1.5px) 10%)}
#pause .pMeter strong{font:1.01em/1 var(--reading);min-width:1.8em;text-align:right;color:var(--text)}
#pause .pMeter+.pMeter strong{color:var(--ice)}
#pause .pMeter.low strong{color:var(--gold)}
#pause .pDock{position:relative;isolation:isolate;display:flex;align-items:center;justify-content:center;flex:1;min-height:0;overflow:hidden;border-block:1px solid var(--line)}
#pause .pDock:before{content:'';position:absolute;inset:0;background:#0b1828 url(${artAt('pause/hangar')}) center bottom / cover;image-rendering:pixelated;z-index:-1}
#pause .pDock .pSymbol{height:33%;color:#cecaba}
#pause .pauseActor{image-rendering:auto;position:absolute;bottom:14%;height:80%;max-width:80%;object-fit:contain;object-position:bottom;filter:drop-shadow(2px 3px 0 #04071080)}
#pause .pDock button{position:absolute;width:max(2.28em,34px);height:max(3em,38px);background:#0a1321dc;border:1px solid #60758a}
#pause .pDock [data-turn=left]{left:.76em}
#pause .pDock [data-turn=right]{right:.76em}
#pause .pDock button:after{content:'';width:.55em;height:.55em;transform:rotate(45deg);border-top:2px solid currentColor;border-right:2px solid currentColor;margin-right:.25em}
#pause .pDock [data-turn=left]:after{transform:rotate(225deg);margin:0 0 0 .25em}

#pause .pPack{display:flex;flex-direction:column;gap:var(--gap);border:none;background:none;padding:0}
#pause .pGear{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:minmax(0,1fr) max(30px,29%);gap:.61em;flex:1.85;min-height:11em}
#pause .pPrimary{position:relative;grid-column:1/-1;min-height:0}
#pause .pPrimary #sfGunOpen{position:absolute;top:.52em;right:.62em;max-width:25%;z-index:3}
#pause .pEquip{border:1px solid #445a6e;background:linear-gradient(120deg,#1b2d41,#142334);text-align:left}
#pause .pWeapon{container-type:size;width:100%;height:100%;display:grid;grid-template-rows:auto minmax(0,1fr) auto;justify-content:stretch;justify-items:center;padding:.58em .95em .67em;overflow:hidden;background:repeating-linear-gradient(-55deg,#a0caed04 0 1px,transparent 1px 7px),linear-gradient(118deg,#24394f,#162436)}
#pause .pGunLabel,#pause .pGunName{width:100%;display:flex;align-items:center;justify-content:space-between;gap:.32em}
#pause .pGunLabel{font:.88em var(--label);letter-spacing:.08em;color:var(--muted);align-items:flex-start;flex-direction:column}
#pause .pGunLabel em{display:inline-flex;align-items:center;gap:.44em;letter-spacing:.03em;color:var(--ice)}
#pause .pGunLabel em:before{content:'';height:.5em;width:.5em;background:currentColor}
#pause .pWeapon .pGun{height:auto;width:min(50cqw,220cqh);position:absolute;top:50%;left:50%;transform:translate(-50%,-50%)}
#pause .pWeapon .pGunName{grid-row:3}
#pause .pGunName strong{font:1.8em/1 var(--title);letter-spacing:.025em}
#pause .pGunName b{font:1.36em/1 var(--reading)}
#pause .pGunName small{font-size:.72em;color:var(--muted)}
#pause .pTool{justify-content:flex-start;gap:.67em;padding:0 .77em;font:1em var(--label);letter-spacing:.02em}
#pause .pTool .pLoot{height:min(3.25em,80%);flex:none}
#pause .pTool .pLoot{aspect-ratio:1}
#pause .pTool.pEmpty .pSymbol{color:#70879a}
#pause .pToolName{display:grid;gap:.12em;text-align:left}
#pause .pToolName small{font:.88em/1 var(--label);letter-spacing:.015em;color:var(--muted);text-transform:none;white-space:nowrap}
#pause .pToolName strong{font:1.29em/1.1 var(--title);letter-spacing:0;text-transform:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pause .pTool b{flex:none;margin-left:auto;text-align:right;font:1.12em var(--reading)}
#pause .pTool .pSymbol{height:min(2.7em,62%)}
#pause button.pEmpty{border:1px dashed #405466;background:repeating-linear-gradient(-45deg,#0d1825 0 4px,#101c2a 4px 8px);color:#94aabc}
#pause .pWeapon.pEmpty .pSymbol{height:min(2.7em,90%)}
#pause button.pEquip[aria-pressed=true],#pause button.pSlot[aria-pressed=true]{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold);background:repeating-linear-gradient(-55deg,#ffe7b805 0 1px,transparent 1px 7px),linear-gradient(112deg,#4b3d2e,#29282a)}
#pause .pEquip[aria-pressed=true] :is(.pGunLabel,.pGunName strong),#pause .pTool[aria-pressed=true],#pause .pSlot[aria-pressed=true] span{color:var(--gold)}
#pause #sortPack{gap:.45em;min-width:6em}
#pause #sortPack[aria-pressed=true]{color:var(--ice);border-color:var(--ice)}
#pause #sortPack:before{content:'';width:1em;height:.8em;background:linear-gradient(currentColor,currentColor) 0 0 / 100% 15%,linear-gradient(currentColor,currentColor) 0 50% / 70% 15%,linear-gradient(currentColor,currentColor) 0 100% / 40% 15%;background-repeat:no-repeat}
#pause .pGrid{flex:1;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:repeat(var(--rows,1),minmax(0,1fr));gap:.5em;min-height:5.7em}
#pause .pSlot{position:relative;flex-direction:column;gap:.25em;background:linear-gradient(#172c3f,#122032);border:1px solid #394f63}
#pause .pSlot span{font:.92em/1.15 var(--label);text-transform:none;color:#dce6ed;letter-spacing:0}
#pause span.pSlot{display:grid;place-items:center;background:#08131fd1;border:1px solid #253648}
#pause span.pSlot:before{content:'';width:.72em;height:.72em;background:linear-gradient(#334859,#334859) center / 100% 2px,linear-gradient(#334859,#334859) center / 2px 100%;background-repeat:no-repeat}
#pause .pLoot{display:flex;align-items:center;justify-content:center;flex:none;gap:.13em}
#pause .pSlot .pLoot{width:100%;height:54%;justify-content:flex-start;align-items:flex-start;padding-left:.44em}
#pause .pLoot svg{width:100%;height:100%;display:block}
#pause .pSlot .pLoot svg{width:62%;height:52%;position:absolute;top:15%;left:19%}
#pause .pSlot .pLoot i{width:.2em;height:.43em;transform:skewX(-14deg);background:currentColor;box-shadow:0 1px #000}
#pause #itemInfo .pLoot{height:2.75em;aspect-ratio:1}
#pause #itemInfo .pLoot i{display:none}
#pause .pSlot b{font:.96em/1 var(--reading);position:absolute;top:.3em;right:.3em;background:#08131fe8;padding:.06em .22em;color:var(--text)}
#pause .pGrid:has(>:nth-child(7)){flex:1.5;min-height:8em}
#pause .pGrid:has(>:nth-child(7)) .pSlot span{display:none}
#pause .pGrid:has(>:nth-child(13)){grid-template-rows:repeat(var(--rows),minmax(3.8em,1fr));overflow-y:auto;overscroll-behavior:contain}
#pause .pGrid:has(>:nth-child(7)) .pLoot svg{height:80%;top:10%}
#pause .pInspect,#pause #itemInfo{display:flex;align-items:center;gap:1em}
#pause .pInspect{background:linear-gradient(90deg,#1e3042,#122335);min-height:4.86em;padding:.65em 1em;border-left:3px solid var(--gold)}
#pause #itemInfo{flex:1;justify-content:flex-start}
#pause #itemInfo .pGun{width:6em}
#pause #itemInfo .pSymbol{height:2.35em;color:#afbdd0}
#pause #itemInfo span{display:block;font:.86em/1.2 var(--label);color:var(--muted)}
#pause .pSelected{flex:1}
#pause .pStat{flex:.85;padding-left:1em;border-left:1px solid #425666}
#pause #itemInfo :is(.pStat,.pSelected) span{text-transform:uppercase;margin-bottom:.28em;letter-spacing:.06em}
#pause #itemInfo .pSelected span{color:var(--gold)}
#pause .pSelected b{font:1.6em/.98 var(--title);text-transform:uppercase}
#pause .pStat b{font:1.06em var(--label)}
#pause .pStat b.pReading{font-family:var(--reading)}
#pause .pDescription .pAmount{font:1.08em/1 var(--reading);color:var(--ice);white-space:nowrap}
#pause .pDescription b{font:1.4em/1 var(--title);color:var(--gold)}
#pause #itemInfo .pDescription span{font:1em/1.2 var(--label);margin-top:.14em}
#pause #packAction,#pause #return{background:var(--gold);color:#131d2a;border:0;font-family:var(--label);min-height:2.45em}
#pause #packAction:focus,#pause #return:focus{outline-color:#523917}
#pause .app{display:grid;gap:.55em;margin-bottom:1.3em;line-height:1.35;color:var(--muted)}
#pause .app:empty{display:none}
#pause .app h3{margin:0;font:1.06em var(--title);color:var(--fg)}
#pause .app p{margin:0}
#pause .app select{min-height:2.6em;background:#111a20;border:1px solid var(--line);padding:0 .6em}
#pause .appVersion{display:flex;align-items:center;gap:1.2em;flex-wrap:wrap}
#pause .pPack:has(#packBuffs:not([hidden]))>:is(.pGear,.pLine:not(:first-child),.pInspect){display:none}
#pause #packBuffs{flex:1;min-height:0}
#pause #packBuffs .sfBuffs{margin:0;padding:.05em .7em .5em}
#pause #packBuffs .sfBuff{padding:.62em .7em}
@media(max-height:365px){
 #pause #packBuffs .sfPerksTitle{margin:.4em 0}
 #pause #packBuffs .sfBuff{padding:.23em .55em;margin:.26em 0}
}
#pause .pScroll{overflow:auto;overscroll-behavior:contain}
#pause .pScroll .pLine{margin-bottom:1.1em}
#pause .objective small,#pause .liveNote span,#pause .ord span{color:var(--gold);font:.9em var(--label);text-transform:uppercase;letter-spacing:.045em}
#pause .objective h2{margin:.25em 0 .43em;white-space:normal}
#pause .liveNote{margin-top:.9em;color:#d1dae0;padding:.55em 0 .55em 1em;border-left:3px solid #688c97}
#pause .routeLine{display:grid;grid-template-columns:repeat(3,1fr);gap:1.1em .44em;padding:1.8em 0 0;margin:1.6em 0 0;list-style:none;border-top:1px solid var(--line);counter-reset:route}
#pause .routeLine li:before{content:counter(route,decimal-leading-zero);counter-increment:route;display:block;font:.88em var(--small);margin-bottom:.3em}
#pause .routeLine li{font:1em var(--label);padding-left:.64em;border-left:.19em solid var(--line);color:var(--muted)}
#pause .routeLine .done{color:var(--ice);border-color:#408d87}
#pause .routeLine [aria-current]{color:var(--gold);border-color:var(--gold)}
#pause .ord,#pause .gauge{display:flex;align-items:center;gap:.82em}
#pause .rounds,#pause .ord strong,#pause .gauge output{margin-left:auto}
#pause .gunrow{display:flex;gap:1.4em;align-items:center;padding:1em;min-height:8.4em;margin-bottom:.8em;border-left:3px solid #49606e;background:linear-gradient(90deg,#1c3247,#122132)}
#pause .gunrow.active{border-color:var(--gold);background:linear-gradient(108deg,#40372d,#182331)}
#pause .gunrow strong{font:1.9em var(--title);text-transform:uppercase}
#pause .gunrow small{display:block;margin-top:.22em;color:var(--muted);font:.9em var(--label);text-transform:uppercase}
#pause .gunrow.active small{color:var(--gold)}
#pause .gunrow.empty{justify-content:space-between;font:1em var(--label);text-transform:uppercase;color:var(--muted)}
#pause .gunrow .weaponArt{width:13em;height:5.6875em;--cel:5.6875em}
#pause .rounds{text-align:right;font:1.14em var(--reading);color:var(--text)}
#pause .rounds span,#pause .supplyBrief{color:var(--muted)}
#pause .ord{padding-block:1em}
#pause .supplyBrief{line-height:1.4}
#pause .preferences{display:grid;gap:.45em;margin-bottom:.76em}
#pause .preferences input[type=range]{width:100%;margin:0;height:2.19em;accent-color:var(--ice)}
#pause .gauge{font:1.04em var(--label);letter-spacing:0;text-transform:none;color:var(--text);margin:.31em 0 0}
#pause .gauge output{font:.96em var(--reading);color:var(--ice)}
#pause .check{font:1em var(--label);min-height:2.37em;gap:.85em}
#pause .check input{width:1.45em;height:1.45em;margin:0;accent-color:var(--ice)}
#pause .check input:checked{border-color:var(--ice);background:var(--ice);box-shadow:inset 0 0 0 .24em #0b1a28}
#pause .check input:hover{border-color:var(--ice)}
#pause .local{display:grid;gap:.7em;line-height:1.35;color:var(--muted);padding-top:.9em;border-top:1px solid var(--line)}
#pause #clear{color:#ffb8a1;background:none;border:1px solid #714f4e;text-decoration:none}
#pause #return{width:100%;margin-top:.75em}
#pause .controls{font:max(11px,.97em)/1.32 var(--label);table-layout:fixed;border-collapse:separate;border-spacing:0;letter-spacing:0;width:100%;overflow-wrap:anywhere}
#pause .controls tr{height:2.24em}
#pause .controls thead{position:sticky;top:calc(-1 * var(--p));background:#101c2a;box-shadow:0 1px var(--line)}
#pause .controls tbody tr:nth-child(odd){background:#1a2e428f}
#pause .controls :is(th,td){padding:.3em .5em;text-transform:none;font:inherit}
#pause .controls th{font:1em var(--label);text-align:left}
#pause .controls th[scope=rowgroup]{text-transform:uppercase;letter-spacing:.07em;color:var(--gold);font:.93em/1.4 var(--label);background:var(--plate);border-block:1px solid #42596b;padding:.42em .7em}
#pause .controls th[scope=rowgroup]:before{content:'';display:inline-block;margin-right:.6em;width:.22em;height:.78em;transform:skew(-11deg);background:var(--gold)}
#pause .controls :is(th,td):not(:first-child){border-left:1px solid #33475a87}
#pause .controls td{color:#c9dae6}
#pause .controls th[scope=col]:first-child{width:36%}
#pause .controls th[scope=col]{padding-block:.56em;background:var(--hard)}
@media(hover:hover){#pause .controls tbody tr:hover{background:#21435a}}
#pause .controlhint{font:1em/1.4 var(--label);color:var(--muted);margin:.89em 0 .12em .48em}

@media(max-height:560px),(max-width:900px){
 #pause{width:min(97%,93em);height:min(96%,48em);--p:.75em;--g:.8em;--gap:.52em}
 #pause .pTab{height:2.1em;font-size:1.43em}
 #pause header{height:3.44em}
 #pause .pHead{padding:.46em .68em;gap:.62em}
 #pause .pGear,#pause .pGrid{gap:.39em}
 #pause .pGear{min-height:9.96em}
 #pause .pWeapon{padding:.43em .63em .5em}
 #pause .pInspect{min-height:4.22em;padding:.56em .8em}
 #pause .pGrid{min-height:5.3em}
 #pause .pSmall{min-height:2.46em}
 #pause .pScroll .pLine{margin-bottom:.68em}
 #pause .preferences{gap:.45em;margin-bottom:.65em}
 #pause .preferences input[type=range]{height:2.4em}
 #pause .check{min-height:2.5em}
 #pause .local{gap:.5em}
 #pause #return{margin-top:.45em}
}
@media(max-height:420px),(max-width:760px){
 #pause{--p:.66em;--g:.62em;--gap:.44em}
 #pause .pHead h2{font-size:1.72em}
 #pause .pMeter{gap:.33em}
 #pause .pMeter strong{font-size:.95em}
 #pause .pGrid{min-height:5em}
 #pause .pGrid:has(>:nth-child(7)){min-height:6.42em}
 #pause .pGunName strong{font-size:1.55em}
 #pause .pGunLabel{font-size:.88em}
 #pause .pInspect,#pause #itemInfo{gap:.72em}
 #pause .pStat{padding-left:.7em}
 #pause .pTool{padding:0 .51em;gap:.52em}
 #pause .pTool .pLoot{height:min(2.5em,85%)}
 #pause .pSlot .pLoot i{width:.18em;height:.34em}
 #pause .pDock button{width:3em}
 #pause .gunrow .weaponArt{width:9.2em;height:4.025em;--cel:4.025em}
 #pause .gunrow{gap:.8em;min-height:6.7em}
}
@media(max-height:355px){
 #pause{--gap:.36em}
 #pause .pHead{padding-block:.3em}
 #pause .pGear{min-height:8.4em}
 #pause .pDescription{font-size:.87em}
 #pause .pInspect{padding-block:.38em}
 #pause .pInspect{min-height:3.65em}
 #pause .pGunName strong{font-size:1.34em}
 #pause .pTab{height:2.08em;font-size:1.25em}
 #pause .pGrid:has(>:nth-child(7)){min-height:5.6em}
 #pause .pWeapon .pSymbol{height:1.52em}
 #pause header{height:3.03em}
}
@media(max-width:720px){
 #pause .pLocation{display:none}
 #pause nav kbd{display:none}
 #pause .pGunLabel{letter-spacing:0}
 #pause .pTool{font-size:.92em}
 #pause .pTool:has(b){gap:.36em}
 #pause .pTool:has(b) b{font-size:1em}
 #pause #itemInfo:has(.pStat) .pStat:nth-child(2){display:none}
}
@media(max-aspect-ratio:1/1){
 #stage:has(#panel:is(.view-paused,.view-clear,.view-outcome):not([hidden])){width:100vw;height:100vh;height:100dvh}
 #panel:is(.view-paused,.view-clear,.view-outcome){inset:0;width:100%;height:100%;justify-content:center;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);background:#060f1a}
}
@media(max-width:560px),(max-aspect-ratio:4/5),(max-height:303px){
 #pause{font-size:clamp(11px,2.95vw,16px);width:98%;height:98%;max-height:none;--gap:.7em;--g:.76em;--p:.82em}
 #pause header{gap:.76em;height:3.68em}
 #pause header img{width:8.96em}
 #pause header .pPaused{font-size:.88em;padding-left:.75em}
 #pause header .pLocation,#pause nav kbd,#pause .pTab .pSymbol{display:none}
 #pause #continue{padding:0 .72em;min-height:2.58em}
 #pause .pTab{font-size:1.36em;letter-spacing:.01em;height:2.52em}
 #pause [role=tabpanel]{display:flex;flex-direction:column}
 #pause .pPane{min-height:auto;overflow:visible;flex:none}
 #pause .pHead{padding:.48em .78em}
 #pause .pPack{flex:auto;min-height:28.5em}
 #pause .pGear{min-height:11.5em}
 #pause .pDock{flex:none;height:clamp(10em,22dvh,19em)}
 #pause .pGrid{min-height:5.1em}
 #pause .pPack:has(.pDescription){min-height:30em}
 #pause .pGrid:has(>:nth-child(7)){min-height:9em}
 #pause .pPack:has(.pGrid>:nth-child(7)){min-height:32em}
 #pause .pSlot span{font-size:.78em}
 #pause .pTool .pLoot{height:2.28em}
 #pause .pInspect{min-height:4.4em}
 #pause .pGunName strong{font-size:1.47em}
 #pause .pGunName b{font-size:1.18em}
 #pause .pGunLabel{font-size:.79em}
 #pause .pStat{flex:auto}
 #pause .pStat b{font-size:.96em}
 #pause .pSelected b{font-size:1.37em}
 #pause .pSelected{flex:auto}
 #pause .pTab,#pause .pSmall{touch-action:manipulation}
 #pause .controls{font-size:.92em}
 #pause .controls thead{position:static}
 #pause .gunrow .weaponArt{width:8em;height:3.5em;--cel:3.5em}
 #pause .gunrow{min-height:6em;font-size:.9em}
 #pause .pScroll .pLine{margin-bottom:.85em}
 #pause .preferences input[type=range],#pause .check,#pause #return,#pause #clear{min-height:3.32em}
}
@media(min-width:561px) and (max-aspect-ratio:1/1) and (min-height:560px){
 #pause{font-size:clamp(11px,min(2vw,1.67dvh),22px);width:97%;height:97%;--gap:.7em;--g:.95em;--p:.95em}
 #pause header{gap:.84em}
 #pause header .pLocation{font-size:.83em;gap:.54em;white-space:nowrap}
 #pause .pTab{font-size:1.49em;height:2.2em}
 #pause .pTab .pSymbol{display:block}
 #pause [role=tabpanel]{display:flex;flex-direction:column}
 #pause .pPane{min-height:auto;overflow:visible;flex:none}
 #pause #pauseView0 .pCard{display:grid;grid-template-columns:47% 1fr;grid-template-rows:auto auto 1fr;min-height:15em}
 #pause #pauseView0 .pDock{grid-column:1;grid-row:1 / 4;height:auto;border:0;border-right:1px solid var(--line)}
 #pause #pauseView0 .pHead{padding:.6em .8em;border-bottom:1px solid var(--line)}
 #pause .pHead h2{font-size:1.7em}
 #pause .pPack{flex:auto;min-height:29em}
 #pause .pPack:has(.pGrid>:nth-child(7)){min-height:32em}
 #pause .pGear{min-height:12em}
 #pause .pDock{flex:none;height:18em}
 #pause .routeLine{grid-template-columns:repeat(6,1fr)}
 #pause .pScroll .pLine{margin-bottom:.8em}
 #pause .pGrid{min-height:5.75em}
 #pause .controls thead{position:static}
}
@media(max-width:363px){
 #pause time{display:none}
 #pause .pTab{font-size:1.18em}
 #pause .pTool .pLoot{height:1.9em}
 #pause .pTool:has(b){font-size:.82em}
 #pause .pPack{min-height:29em}
 #pause .pInspect,#pause #itemInfo{gap:.5em}
 #pause .pGunName strong{font-size:1.3em}
}
${starfarerStyle}
${weaponLook}
${commanderLook}${evidenceLook}${titlesLook}
${bannerStyle}
${wardrobeStyle}
${socialStyle}
${settingsStyle}
${menuMotion}
/* The squad keeps fighting during an online pause. Keep that state beside Resume even on a short phone. */
#pause .pHerald .pPaused[data-live]{display:flex}
#panel.view-clear [data-return],#pause .pHerald .pPaused[data-return]{background:#511f19;color:#ffd3c2;border-color:#ec7757}
#pause .pHerald:has([data-return]) :is(img,.pLocation,time){display:none}
@media(orientation:landscape) and (max-height:560px){
 #pause:has(#pauseView3){font-size:clamp(10px,2.04dvh,11px)}
 #pause header.pHerald{height:4em;padding-left:4.6em;gap:.9em}
 #pause .pHerald .pLocation{display:flex;font-size:1.04em;gap:.48em}
 #pause .pHerald img{width:9.25em}
 #pause .pHerald #continue{min-height:3.2em;padding-inline:1.34em}
 #pause nav[role=tablist]:has(#pauseTab3) .pTab{font-size:1.48em;height:2.4em}
 #pause .pHerald .pPaused{font-size:1em}
}
/* Keep the selected item visible below the equipment strip on short landscape displays. */
@media(orientation:landscape) and (max-height:355px){
 #pause header.pHerald{height:3.2em}
 #pause nav[role=tablist]:has(#pauseTab3) .pTab{height:2.08em;font-size:1.25em}
}
@media(max-width:500px){
 #pause .pHerald:has([data-live]) img{display:none}
 #pause .pHerald:has([data-live]) .pPaused{font-size:.91em}
 #pause .pHerald:has([data-live]) .pLocation{display:none}
}
`;
