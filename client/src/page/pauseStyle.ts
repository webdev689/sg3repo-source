// Pause v2 metal rails, inventory cells, hangar and profile. All sizes share a
// baseline fitted to the available stage height and width, including safe areas.
import { artAt } from '../platform/art.ts';

export const pauseStyle = `
@font-face{font-family:Display;src:url(${artAt('pause/display')}) format("woff2")}
@font-face{font-family:Signal;src:url(${artAt('pause/signal')}) format("woff2")}
#panel.view-paused{background:#03070fab;justify-content:center;align-items:center}
#pause{
 --gold:#ffd18a;--text:#f4efda;--muted:#a7bcd1;--line:#374a5e;--hard:#070d17;
 --p:1.12em;--g:.98em;--title:Display,Barlow,sans-serif;--small:Signal,DM,monospace;
 font:clamp(11px,min(1.32vw,2.36dvh),19px)/1.2 DM,monospace;color:var(--text);letter-spacing:0;
 position:relative;isolation:isolate;display:flex;flex-direction:column;margin:auto;width:min(92%,79em);height:min(92%,51em);
 background:linear-gradient(#142235,#0a111e 17%,#0a111eed 86%,#101c2c);
 box-shadow:0 0 0 2px #02050b,0 14px 45px #000b,inset 0 0 0 3px #0a1220;border:1px solid #69829b;
}
#pause::after{content:'';position:absolute;inset:-2px;pointer-events:none;--a:linear-gradient(90deg,#bed2e2 0%,#7995ab 100%);background:var(--a) left top,var(--a) left top,var(--a) right top,var(--a) right top,var(--a) left bottom,var(--a) left bottom,var(--a) right bottom,var(--a) right bottom;background-size:16px 3px,3px 12px;background-repeat:no-repeat}
#pause *{min-width:0;scrollbar-width:thin;scrollbar-color:#526c84 var(--hard)}
#pause :is(h2,h3,h4,p,b,strong,em){margin:0;font-weight:400;font-style:normal}
#pause :is(img,canvas,.pGun,.pSymbol,.pObject){display:block;pointer-events:none;image-rendering:pixelated;flex-shrink:0}
#pause button{position:relative;display:flex;align-items:center;justify-content:center;color:inherit;font:inherit;letter-spacing:0;padding:0;margin:0;border:1px solid var(--line);background:#162231;box-shadow:inset 0 1px #ffffff0a;min-height:0}
#pause button:disabled{opacity:.5;cursor:default}
#pause button:is([aria-pressed=true],[aria-selected=true]){color:var(--gold);border-color:#dfa964;background:#302a24}
#pause button:active:not(:disabled){filter:brightness(1.35)}
@media (hover:hover){#pause button:hover:not(:disabled){border-color:var(--gold);filter:brightness(1.18)}}
#pause :is(button,input,[tabindex]):focus-visible,#panel[data-pad] #pause button:focus{outline:2px solid #b2edff;outline-offset:-3px;z-index:2}
#pause kbd{display:inline-grid;place-items:center;padding:.18em .35em;color:var(--muted);font:.85em/1 DM;border:1px solid #657d95;background:#0a121e}
#pause :is(h2,h3,h4){text-transform:uppercase}
#pause h2{font:1.82em/1.05 var(--title);letter-spacing:.03em;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}
#pause h3{font:1.44em/1 var(--title);letter-spacing:.05em;color:var(--text)}
#pause h4{font:.94em/1.2 var(--small);letter-spacing:.04em;color:var(--gold)}
#pause p{color:var(--muted);line-height:1.48;font:1em/1.45 DM}
#pause .pSymbol{height:1.38em;aspect-ratio:1;background:currentColor;mask:url(${artAt('pause/symbols')}) var(--at) / 600% 300% no-repeat}
#pause .pObject{aspect-ratio:1;height:2.35em;background:url(${artAt('pause/items')}) var(--at) / 700% 200% no-repeat}
#pause .pGun{width:79%;aspect-ratio:16/7;background:url(${artAt('mission/menus/weapons')}) 0 var(--row) / 100% 1700% no-repeat}
#pause header{height:3.5em;flex:none;display:flex;align-items:center;gap:1.1em;padding:0 var(--g);background:repeating-linear-gradient(0deg,#00000010 0px 1px,transparent 1px 3px)}
#pause header img{width:11.2em;max-height:80%;object-fit:contain;margin-right:auto}
#pause header span{display:flex;align-items:center;gap:.85em;text-transform:uppercase;font:1em var(--small);color:var(--muted)}
#pause header b{color:#56708b}
#pause header i{width:.5em;height:.5em;background:#82d3ba;box-shadow:0 0 0 2px #194446}
#pause #continue{padding:0 .84em;gap:.78em;min-height:2.12em;font:1.1em var(--small)}
#pause nav{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--line);padding:1px 0;flex:none}
#pause .pTab{background:#101b2b;color:var(--muted);font:1.45em/1 var(--title);letter-spacing:.06em;height:2.1em;gap:.46em;border:0}
#pause .pTab .pSymbol{height:1.04em}
#pause .pTab[aria-selected=true]{background:linear-gradient(0deg,#503929,#28252a);box-shadow:inset 0 -3px #ffcb7f}
#pause .pTab[aria-selected=true]::after{position:absolute;bottom:0;content:'';border:.26em solid transparent;border-bottom-color:var(--gold)}
#pause [role=tabpanel]{display:grid;grid-template-columns:minmax(0,39%) 1fr;grid-template-rows:minmax(0,1fr);gap:var(--g);padding:var(--g);flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
#pause .pPane{border:1px solid var(--line);background:#101925;padding:var(--p);box-shadow:inset 0 2px #1a2838,inset 0 -3px #080e18;min-height:0}
#pause .pLine{display:flex;align-items:center;gap:.75em;flex:none}
#pause .pLine>i{height:1px;background:var(--line);flex:1}
#pause .pLine>span{color:var(--gold);display:flex;align-items:center;gap:.45em}
#pause .pLine .pSymbol{height:1em}
#pause .pSmall,#pause #clear{font:1em/1 var(--small);letter-spacing:.025em;padding:.35em .78em;min-height:2em;color:#dfebf2}
#pause .pCard{display:flex;flex-direction:column;padding:0}
#pause .pHead{display:flex;align-items:center;gap:.85em;padding:.72em var(--p)}
#pause .pHead>div{flex:1}
#pause .pHead .pSymbol{height:2.55em;color:#97b1cd}
#pause .pHead h2{margin-top:.12em}
#pause .pDock{position:relative;isolation:isolate;display:flex;align-items:center;justify-content:center;flex:1;min-height:0;overflow:hidden;border-block:1px solid var(--line)}
#pause .pDock:before{content:'';position:absolute;inset:0;background:#0b1828 url(${artAt('pause/hangar')}) center / 100% 100%;image-rendering:pixelated;z-index:-1}
#pause .pDock .pSymbol{height:33%;color:#cecaba}
#pause .pauseActor{image-rendering:auto;position:absolute;bottom:14%;height:76%;max-width:80%;object-fit:contain;object-position:bottom;filter:drop-shadow(2px 3px 0 #04071080)}
#pause .pDock button{position:absolute;width:max(2.5em,32px);height:max(2.5em,32px);background:#0a1321db}
#pause .pDock [data-turn=left]{left:.8em}
#pause .pDock [data-turn=right]{right:.8em}
#pause .pDock button:after{content:'';width:.55em;height:.55em;transform:rotate(45deg);border-top:2px solid currentColor;border-right:2px solid currentColor;margin-right:.25em}
#pause .pDock [data-turn=left]:after{transform:rotate(225deg);margin:0 0 0 .25em}
#pause .pVitals{display:flex;gap:.65em;align-items:center;padding:.3em var(--p);background:#0a111d}
#pause .pVitals .pSymbol{color:#ff8b7e;height:1.18em}
#pause .pVitals>i:last-child{height:.53em;flex:1;display:flex;background:#253244;box-shadow:0 0 0 2px #070d17}
#pause .pVitals b{background:#e56e5e;box-shadow:inset 0 2px #ffac83;background-image:repeating-linear-gradient(112deg,transparent 0px 20px,#17121f 20px 22px)}
#pause .pDetails{display:grid;gap:.64em;padding:var(--p)}
#pause .pDetails>div{display:flex;justify-content:space-between;align-items:center;text-align:right}
#pause .pDetails span{display:flex;align-items:center;gap:.5em;font:1em var(--small);color:var(--muted)}
#pause .pDetails>div:last-child{border-top:1px solid var(--line);padding-top:.6em}
#pause .pDetails .pSymbol{height:1em}
#pause .pPack{display:flex;flex-direction:column;gap:.75em}
#pause .pGear{display:grid;grid-template-columns:2.72fr repeat(4,1fr);gap:.39em;height:19%;min-height:3.9em}
#pause .pEquip{gap:.3em;flex-direction:column;font:1em var(--small);overflow:hidden}
#pause .pEquip:not(#equipPrimary) span{font-size:.88em}
#pause .pEquip .pObject{height:min(2.5em,53%)}
#pause .pEquip .pSymbol{height:min(1.9em,50%)}
#pause button.pEmpty{background:repeating-linear-gradient(-45deg,#101925 0 3px,#0e1621 3px 6px);color:var(--muted)}
#pause #equipPrimary{flex-direction:row;justify-content:space-evenly;gap:.4em;padding:0 .38em;background:linear-gradient(105deg,#1c344d,#122233);color:var(--gold)}
#pause #equipPrimary .pGun{width:49%}
#pause #equipSupport .pGun{max-height:52%}
#pause #equipPrimary b{display:block;margin-top:.15em;font:1.34em/1 var(--title);color:var(--text)}
#pause .pGrid{flex:1;display:grid;grid-template-columns:repeat(6,1fr);grid-template-rows:repeat(3,minmax(0,1fr));gap:.3em;min-height:0}
#pause .pSlot{position:relative;overflow:hidden;background:linear-gradient(#0d1521,#182538);border:1px solid #384c60;box-shadow:inset 0 0 0 2px #0b121c}
#pause span.pSlot{display:grid;place-items:center;background:#0b131f;border-color:#263648}
#pause span.pSlot:before{content:'';width:.26em;height:.26em;background:#2c3a4c}
#pause .pSlot .pObject{height:85%}
#pause .pSlot .pSymbol{height:63%;color:#b2b893}
#pause .pSlot b{font:1em/1 DM;position:absolute;bottom:.16em;right:.16em;background:#080d16e0;padding:.06em .22em;color:var(--text)}
#pause .pSlot[aria-pressed=true]{background:linear-gradient(#332a25,#51402e);box-shadow:inset 0 0 0 1px var(--gold)}
#pause .pInspect,#pause #itemInfo{display:flex;align-items:center;gap:.72em}
#pause .pInspect{background:#0a121e;min-height:4.8em;padding:.42em .65em;border-left:3px solid var(--gold)}
#pause #itemInfo{flex:1}
#pause #itemInfo .pGun{width:4em}
#pause #itemInfo .pSymbol{height:2.4em;color:#adb999}
#pause #itemInfo span{display:block;font:1em/1.15 var(--small);color:var(--muted);margin-top:.28em}
#pause #packAction{color:var(--gold)}
#pause .pScroll{overflow:auto;overscroll-behavior:contain}
#pause .pScroll .pLine{margin-bottom:1em}
#pause #packBuffs{flex:1;min-height:0}
#pause .sfBuffs{padding:.1em .86em .47em;border:1px solid var(--line);background:#0a121e;overflow-wrap:anywhere}
#pause .sfBuffs .sfPerksTitle{margin:.5em 0}
#pause .sfBuffs h3{color:var(--gold)}
#pause .sfBuffs small{color:var(--muted);font:1em var(--small)}
#pause .sfBuff{position:relative;display:flex;align-items:center;gap:.61em;padding:.45em .65em;background:#112235;margin:.23em 0}
#pause .sfBuff svg{width:1.49em;color:var(--fx);flex:none}
#pause .sfBuff span{display:block;color:#c5d6e6;font-size:.94em}
#pause .sfBuff i{position:absolute;bottom:0;left:0;height:2px;background:var(--fx)}
#pause .sfBuff strong{margin-left:auto;color:var(--fx);font:1em var(--small);white-space:nowrap;flex:none}
#pause .pName{background:#0b1622 url(${artAt('pause/backdrops')}) 0 0 / 800% 1000% no-repeat;image-rendering:pixelated;padding:1em 1.25em;margin:0 0 1em;aspect-ratio:4;display:flex;flex-direction:column;justify-content:center;border:1px solid var(--line)}
#pause .objective small,#pause .liveNote span,#pause .record span,#pause .ord span{color:var(--gold);font:1em var(--small);text-transform:uppercase}
#pause .objective h2{margin:.25em 0 .5em;white-space:normal}
#pause .liveNote{margin-top:.9em;color:#d1dae0;padding:.55em 0 .55em 1em;border-left:3px solid #688c97}
#pause .routeLine{display:flex;flex-wrap:wrap;gap:.56em;padding:0;margin:1em 0 0;list-style:none}
#pause .routeLine li{font:1em var(--small);padding:.26em .4em;border:1px solid var(--line);color:var(--muted)}
#pause .routeLine .done{color:var(--ice)}
#pause .routeLine [aria-current]{color:var(--gold);border-color:var(--gold)}
#pause .record{padding:.9em 1em;background:#142032;color:#d3dfeb;border-left:3px solid #495d77;margin-bottom:.88em}
#pause .record>div,#pause .ord,#pause .gauge{display:flex;align-items:center;gap:.55em}
#pause .record span,#pause .rounds,#pause .ord strong,#pause .gauge output{margin-left:auto}
#pause .record.found{border-color:var(--gold)}
#pause .record.found span{color:var(--ice)}
#pause .record blockquote{color:var(--text);margin:.55em 0 0;font:1.05em/1.38 DM}
#pause .gunrow{display:flex;gap:.8em;align-items:center;padding:1em;min-height:6.8em;margin-bottom:.7em;border-left:3px solid #49606e;background:linear-gradient(90deg,#172737,#0c1825)}
#pause .gunrow.active{border-color:var(--gold);background:linear-gradient(100deg,#292a26,#18212a)}
#pause .gunrow strong{font:1.68em var(--title);text-transform:uppercase}
#pause .gunrow small{display:block;margin-top:.22em;color:var(--muted);font:1em var(--small)}
#pause .gunrow.active small{color:var(--gold)}
#pause .gunrow.empty{justify-content:space-between;font:1em var(--small);text-transform:uppercase;color:var(--muted)}
#pause .gunrow .weaponArt{width:10em;height:4.375em;--cel:4.375em}
#pause .rounds{text-align:right;color:var(--text)}
#pause .rounds span,#pause .supplyBrief{color:var(--muted)}
#pause .ord{padding-block:1em}
#pause .supplyBrief{line-height:1.4}
#pause .preferences{display:grid;gap:1em;margin-bottom:1.3em}
#pause .preferences input[type=range]{width:100%;margin:0;height:2.6em}
#pause .gauge{font:1.06em var(--small)}
#pause .check{font:1em DM;min-height:2.8em;gap:.8em}
#pause .check input{width:1.4em;height:1.4em}
#pause .local{display:grid;gap:.8em;line-height:1.35;color:var(--muted)}
#pause .app{display:grid;gap:.55em;margin-bottom:1.3em;line-height:1.35;color:var(--muted)}
#pause .app:empty{display:none}
#pause .app h3{margin:0;font:1.06em var(--small);color:var(--fg)}
#pause .app p{margin:0}
#pause .app select{min-height:2.6em;background:#111a20;border:1px solid var(--line);padding:0 .6em}
#pause .appVersion{display:flex;align-items:center;gap:1.2em;flex-wrap:wrap}
#pause #clear{color:#ffb8a1}
#pause #return{width:100%;margin-top:.75em;color:var(--gold)}
#pause .controls{font:1em/1.3 DM;table-layout:auto;letter-spacing:0;width:100%}
#pause .controls tr{height:2.12em}
#pause .controls thead tr{border-bottom:1px solid var(--line)}
#pause .controls tbody tr:nth-child(even){background:#17253296}
#pause .controls :is(th,td){padding:.3em .5em;text-transform:none;font:inherit}
#pause .controls th{text-align:left}
#pause .controlhint{font:1em/1.4 DM;color:var(--muted);margin:.89em 0 .12em .48em}
@media(max-height:515px),(max-width:800px){
 #pause{width:min(98%,93em);height:96%;--p:.68em;--g:.64em}
 #pause .pTab{height:2em;font-size:1.32em}
 #pause header{height:3em}
 #pause .pDetails{gap:.3em}
 #pause .pPack{gap:.45em}
 #pause .pHead{padding:.42em .72em}
 #pause .pInspect{min-height:3.8em}
 #pause .pGrid{gap:.2em}
 #pause .pSmall{min-height:2.25em}
 #pause .pGear{gap:.2em}
 #pause .preferences{gap:.42em;margin-bottom:.65em}
 #pause .preferences input[type=range]{height:2.32em}
 #pause .check{min-height:2.34em}
 #pause .pScroll .pLine{margin-bottom:.65em}
 #pause .local{gap:.5em}
 #pause #return{margin-top:.45em}
 #pause .pGun{max-height:92%}
}
@media(max-height:360px),(max-width:650px){
 #pause{font-size:10px}
 #pause .pHead .pSymbol,#pause kbd{display:none}
 #pause .pGear{min-height:3.2em}
 #pause .pInspect{min-height:3.3em}
 #pause .pPack{gap:.32em}
 #pause .pDock{min-height:6.8em}
 #pause .pSlot .pObject{height:80%}
 #pause .pDetails>div:nth-child(2){display:none}
 #pause #equipPrimary b{font-size:1.14em}
 #pause .pEquip:not(#equipPrimary) span{font-size:.8em}
 #pause .gunrow .weaponArt{width:7.2em;height:3.15em;--cel:3.15em}
 #pause .gunrow strong{font-size:1.44em}
}
@media(max-width:550px),(max-height:302px){
 #pause [role=tabpanel]{display:flex;flex-direction:column}
 #pause .pPane{min-height:auto;overflow:visible}
 #pause .pPack{min-height:25em}
 #pause .pDock{min-height:16em}
 #pause .pTab .pSymbol{display:none}
 #pause header span{font-size:.84em}
 #pause .pTab{font-size:1.16em}
}
`;
