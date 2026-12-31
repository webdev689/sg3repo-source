// Shared between the campaign, Sol Court and the portable deployment.
export const settingsStyle = `
#pause[data-reduced-motion] *,#pause[data-reduced-motion] *::before,#pause[data-reduced-motion] *::after,#pause[data-reduced-motion] dialog::backdrop{animation:none!important;transition:none!important}
:host(.steady) #pause *,:host(.steady) #pause *::before,:host(.steady) #pause *::after,:host(.steady) #pause dialog::backdrop{animation:none!important;transition:none!important}
#pause #pauseView3:is(:not([hidden]),[inert]){display:grid;grid-template-columns:minmax(0,24%) minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;gap:.9em 1.25em;overflow:hidden}
#pause .stRail,#pause .stMain{min-height:0}
#pause .stRail{display:flex;flex-direction:column;gap:.38em;overflow:auto;overscroll-behavior:contain}
#pause .stRail button{padding:0 1em;display:flex;justify-content:flex-start;flex:1 0 3.3em;max-height:4.28em;gap:1em;border:1px solid var(--edge);background:var(--plate);box-shadow:var(--raised);color:#b6cad9}
#pause .stRail button span{font:1.42em/1.1 var(--title);text-transform:uppercase;letter-spacing:.035em}
#pause .stRail button .pSymbol{height:1.53em;color:#8daabb}
#pause .stRail button i:last-child{height:.55em;width:.55em;transform:rotate(45deg);border:solid currentColor;border-width:2px 2px 0 0;margin:0 0 0 auto;opacity:.52}
#pause .stRail button[aria-pressed=true]{color:var(--gold);background:linear-gradient(100deg,#584331,#252628 89%);border-color:#b08a59;box-shadow:inset .28em 0 var(--gold),inset 0 2px #fff2,0 .2em .3em #040a13}
#pause .stRail button[aria-pressed=true] i{color:inherit;opacity:1}
#pause .stMain{border:1px solid var(--edge);background:var(--grain),linear-gradient(145deg,#172c40,#0c1726 67%,#071020);box-shadow:var(--socket)}
#pause .stMain article{height:100%;display:flex;flex-direction:column}
#pause .stHead{display:flex;align-items:center;gap:1.32em;padding:1.08em 1.35em;border-bottom:1px solid #536e84;background:var(--plate);box-shadow:var(--raised)}
#pause .stHead h2{color:var(--text);font-size:2.04em;flex:none;display:flex;align-items:center;gap:.38em;text-shadow:0 2px 1px #020a13}
#pause .stHead h2:before{content:'';height:.68em;width:.14em;background:var(--gold);transform:skewX(-11deg)}
#pause .stHead:after{content:'';height:1px;flex:1;background:var(--rail);box-shadow:0 1px #020d18}
#pause .stHead p{padding-left:1.32em;border-left:1px solid #496276;line-height:1.32;font-size:1em;color:#c3d4df}
#pause .stRows{overflow:auto;overscroll-behavior:contain;scroll-padding-block:1em;flex:1;min-height:0;padding:.38em 1.35em .65em}
#pause .stRow{display:flex;align-items:center;gap:1.5em;margin:0;min-height:4.45em;padding:.62em .13em;border-bottom:1px solid var(--line);text-transform:none;font:1em Space;letter-spacing:0;position:relative;color:var(--text)}
#pause .stRow:last-child{border-bottom-color:transparent}
#pause .stRow:focus-within{background:linear-gradient(90deg,#38536877,#2d405b22)}
#pause .stRow:focus-within .stLabel strong{color:var(--ice)}
#pause .stRow:focus-within output{border-color:var(--ice)}
#pause .stRow:has(input[type=range]){cursor:pointer}
#pause .stLabel{display:grid;gap:.34em;flex:1}
#pause .stLabel strong{font:1.17em/1.2 Space}
#pause .stLabel small{font:.95em/1.4 Space;color:var(--muted)}
#pause .stScale{display:flex;align-items:center;gap:.95em;width:43%}
#pause .stScale output,#pause .stState i{font:1em/1.14 var(--small);letter-spacing:.018em;color:var(--ice)}
#pause .stScale output{padding:.36em .24em;background:#081421;box-shadow:var(--socket);min-width:4.21em;text-align:center;border:1px solid #2a4458}
#pause .stScale input{appearance:none;cursor:pointer;touch-action:pan-y;flex:1;width:100%;font:inherit;margin:0;height:2.6em;background:linear-gradient(90deg,var(--ice) var(--fill),#32495b var(--fill)) center/100% .38em no-repeat}
#pause .stScale input::-webkit-slider-thumb{appearance:none;background:#d2fff5;width:.84em;height:1.56em;border:1px solid #08161f;box-shadow:0 0 0 1px #78cfbf,0 .19em .22em #0007;border-radius:0}
#pause .stScale input::-moz-range-thumb{background:#d2fff5;width:.84em;height:1.56em;border:1px solid #08161f;box-shadow:0 0 0 1px #78cfbf;border-radius:0}
#pause .stChoice select{width:36%;min-width:11em;min-height:2.8em;padding:.36em .65em;border:1px solid #526a7d;box-shadow:var(--socket);cursor:pointer;background:#081421;color:var(--ice);font:1.03em var(--label)}
#pause .stChoice select:focus{border-color:var(--ice)}
#pause .stCheck{cursor:pointer}
#pause .stState{display:flex;align-items:center;flex-direction:row-reverse;gap:.9em;padding:.3em 0}
#pause .stState i:before{content:'OFF';color:#b1bfca}
#pause .stState input{font:inherit;appearance:none;cursor:pointer;box-sizing:border-box;width:3.34em;height:1.77em;border:1px solid #526a7d;border-radius:0;background:linear-gradient(#a9bed0,#728ba0) .2em center/1.19em 1.19em no-repeat #071320;box-shadow:var(--socket);margin:0}
#pause .stState input:checked{border-color:#659f9c;background:linear-gradient(#9dffed,#65c7b5) right .2em center/1.19em 1.19em no-repeat #174446}
#pause .stState input:checked+i:before{content:'ON';color:var(--ice)}
#pause .stState input:focus-visible{outline-offset:2px}
#pause .stFoot{grid-column:1/-1;display:flex;align-items:center;gap:.8em;border-top:1px solid var(--line);padding-top:.86em}
#pause .stFoot>span{display:flex;align-items:center;gap:.65em;margin-right:auto;color:var(--muted);font:.88em/1.4 var(--small)}
#pause .stFoot .pSymbol{height:1.36em;color:var(--ice)}
#pause .stFoot :is(button,#return,#clear),#pause .stRows button{letter-spacing:.01em;min-height:2.8em;font:1.03em Space;text-transform:none;background:var(--plate);box-shadow:var(--raised);padding:.52em 1.25em;border:1px solid #526a7d;margin:0;width:auto;color:var(--text)}
#pause .stFoot #return{color:#122531;background:var(--ice);border-color:var(--ice)}
#pause #pauseView3 .stFoot :is([data-do=quit],[data-do=confirmQuit],#return[data-leave]){border-color:#965a50;color:#ffc4ae;background:linear-gradient(#492b2d,#251c23)}
#pause .stRows .stAct button{flex:none;min-width:11em;text-align:center}
#pause #acForm .stRow:last-child{border-bottom-color:var(--line)}
#pause .stAct :is(label,strong){text-transform:none;margin:0}
#pause .stAct label{font:inherit;letter-spacing:0;color:inherit}
#pause .stSecret{display:flex;gap:.62em;width:52%;justify-content:flex-end}
#pause .stSecret input{flex:1;min-width:0;height:2.8em;margin:0;padding:.4em .8em;font:1.03em Space;border:1px solid #526a7d;border-radius:0;background:#071320;box-shadow:var(--socket);color:var(--text)}
#pause .stLinked{color:var(--ice);font:1em var(--small)}
#pause .stRows .stHold{position:relative;overflow:hidden;touch-action:none;border-color:#a75f4c;color:#ffc4ae}
#pause .stHold i{position:absolute;inset:0;background:#b0523f;transform:scaleX(var(--held,0));transform-origin:left}
#pause .stHold span{position:relative}
#pause #acSaid{position:sticky;bottom:-.65em;margin:0;padding:.7em .13em;background:#0c1726;color:var(--ice);font:1em/1.4 Space}
#pause #acSaid:empty{display:none}
#pause #acSaid[data-refused]{color:#ffa387}
#pause .stRows .row,#pause .stRows .narrow{display:flex;gap:.62em;flex-wrap:wrap;margin:.8em 0}
#pause .stRows button{flex:auto}
#pause .stRows .info{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:.84em;padding:1em 0;color:var(--muted)}
#pause .stRows .info b{color:var(--text);text-align:right}
#pause .stRows summary{color:var(--gold);cursor:pointer;padding:.85em 0;border-bottom:1px solid var(--line)}
#pause .stRows .controls thead{position:sticky;top:0;z-index:1}
#pause #stGroup-bindings .stRows{padding-top:0}
#pause #keyCount{color:var(--ice);font:.88em var(--reading)}
#pause #restoreKeys[aria-disabled=true]{opacity:.6;cursor:default}
#pause #keyRows{margin-bottom:1.3em}
#pause #keyRows h3{display:flex;align-items:center;gap:.7em;padding:.85em 0 .38em;font:1.36em var(--title);color:var(--gold)}
#pause #keyRows h3:after{content:'';height:1px;flex:1;background:var(--rail)}
#pause #keyRows [role=group]{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.35em .66em}
#pause #keyRows button{display:flex;align-items:center;justify-content:space-between;gap:.42em;text-align:left;padding:.34em .65em .34em .89em}
#pause #keyRows kbd{font:1em var(--reading);padding:.3em .45em;min-width:2.8em;text-align:center;border:1px solid #415e75;background:#091624;box-shadow:var(--socket);color:var(--ice)}
#pause #keyRows [data-edited] kbd{border-color:var(--gold);color:var(--gold)}
#pause #bindCard[open]{width:min(94vw,32em)}
#pause #bindCard .bindBody{padding:1.2em 1.35em}
#pause #bindCard .row{margin:1.25em 0 0}
#pause #bindCard #bindPrompt{color:var(--text);font:1.15em/1.45 var(--label);margin:0}
#pause #bindConfirm{background:var(--ice);color:#122531;border-color:var(--ice)}
@media(max-width:680px){#pause #keyRows [role=group]{grid-template-columns:minmax(0,1fr)}}
#pause .stRail button:focus-visible,#panel[data-pad] #pause .stRail button:focus{outline-offset:-4px}
#pause .stFoot #return[data-leave]:focus-visible,#panel[data-pad] #pause .stFoot #return[data-leave]:focus{outline-color:#ffdfcc}
#pause .stFoot #return:not([data-leave]):focus-visible,#panel[data-pad] #pause .stFoot #return:not([data-leave]):focus{outline-color:#17423e}
#pause .stRows p{margin:.62em 0}
@media(min-width:561px) and (max-aspect-ratio:5/4),(max-width:780px){
 #pause .stRail button i:last-child{display:none}
 #pause .stRail button{padding:0 .6em;gap:.48em}
 #pause .stRail button span{font-size:1.21em}
}
@media(max-height:540px){
 #pause #pauseView3{padding:.65em .85em;gap:.6em .85em}
 #pause .stRail{gap:.23em}
 #pause .stRail button{flex-basis:2.96em;padding:0 .7em;gap:.72em}
 #pause .stRail button span{font-size:1.3em}
 #pause .stHead{padding:.66em 1.28em}
 #pause .stHead h2{font-size:1.74em}
 #pause .stRow{min-height:4em;padding:.37em 0}
 #pause .stRows{padding:.28em 1.2em .6em}
 #pause .stFoot{padding-top:.55em}
}
@media(orientation:landscape) and (max-height:560px){
 #pause #pauseView3:is(:not([hidden]),[inert]){padding:.48em .7em;gap:.44em .7em;font-size:max(11px,1em)}
 #pause .stRail button{flex-basis:2.85em;gap:.56em}
 #pause .stRail button span{font-size:1.29em}
 #pause .stHead{padding:.5em .93em;gap:.8em}
 #pause .stHead p{padding-left:.86em}
 #pause .stRows{padding:.18em .93em .32em}
 #pause .stRow{gap:.9em;min-height:3.5em;padding-block:.18em}
 #pause .stScale{gap:.6em}
 #pause .stScale input{height:3.1em}
 #pause .stLabel{gap:.2em}
 #pause .stLabel small{font-size:1em}
 #pause .stFoot{padding-top:.42em;gap:.52em}
 #pause .stFoot :is(button,#return,#clear){padding:.4em .7em;min-height:3.1em}
 #pause .stFoot>span{font-size:.95em}
}
@media(orientation:landscape) and (max-width:650px){
 #pause #pauseView3:is(:not([hidden]),[inert]){grid-template-columns:minmax(105px,24%) minmax(0,1fr)}
 #pause .stRail button{padding-inline:.45em;gap:.42em}
 #pause .stRail button span{font-size:1.17em}
 #pause .stHead p{font-size:.93em}
 #pause .stFoot :is(button,#return,#clear){padding-inline:.52em}
 #pause .stFoot>span{font-size:.92em;gap:.42em}
 #pause .stScale{width:46%}
 #pause .stSecret{width:60%}
}
@media(orientation:landscape) and (max-width:500px){
 #pause .stRail button .pSymbol,#pause .stFoot>span,#pause .stHead p{display:none}
 #pause .stFoot{justify-content:flex-end}
 #pause .stGauge,#pause .stAct,#pause .stChoice{display:grid;gap:.25em}
 #pause .stScale,#pause .stSecret,#pause .stChoice select{width:100%}
}
@media(max-width:680px) and (orientation:portrait){
 #pause #pauseView3:is(:not([hidden]),[inert]){grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;gap:.68em;padding:.82em}
 #pause .stRail{display:grid;grid-template-columns:repeat(3,1fr);gap:.36em;max-height:10.5em}
 #pause .stRail button{padding:.25em .5em;gap:.44em;min-height:max(35px,3em);justify-content:center}
 #pause .stRail:has(button:nth-child(7)){grid-template-columns:repeat(12,1fr)}
 #pause .stRail:has(button:nth-child(7)) button{grid-column:span 4}
 #pause .stRail:has(button:nth-child(7)) button:nth-child(-n+4){grid-column:span 3}
 #pause .stRail:has(button:nth-child(7)) button:nth-child(-n+4) i{display:none}
 #pause .stRail button span{font-size:1.1em;letter-spacing:0}
 #pause .stRail button i:last-child{display:none}
 #pause .stRail button .pSymbol{height:1.15em}
 #pause .stRail button[aria-pressed=true]{box-shadow:inset 0 -2px var(--gold)}
 #pause .stHead{padding:.69em .91em;gap:.81em}
 #pause .stHead h2{font-size:1.56em}
 #pause .stHead p{font-size:.87em;padding-left:.81em}
 #pause .stRows{padding:0 .92em .8em}
 #pause .stRow{padding:.83em 0;gap:.72em}
 #pause .stScale{width:100%}
 #pause .stGauge,#pause .stChoice{display:grid;gap:.25em}
 #pause .stChoice select{width:100%}
 #pause .stAct{display:grid;gap:.5em}
 #pause .stSecret{width:auto}
 #pause .stRows .stAct button{min-height:max(44px,3em)}
 #pause .stSecret input{height:max(44px,3em);font-size:16px}
 #pause .stLabel strong{font-size:1.13em}
 #pause .stFoot{display:grid;grid-template-columns:1fr 1fr;gap:.55em;padding-top:0;border:none}
 #pause .stFoot>span{grid-column:1/-1;font-size:.82em}
 #pause .stFoot :is(button,#return,#clear){padding:.36em .32em;min-height:max(40px,3em);font-size:1em}
}
@media(max-width:370px){
 #pause .stRail button .pSymbol{display:none}
 #pause .stRail button span{font-size:1.09em}
}
`;
