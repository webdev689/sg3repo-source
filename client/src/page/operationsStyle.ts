// The large screen's own layout, in the pause menu's frame (`pauseStyle.ts`): the list to one side, and what is picked
// in it large on the other, over its facts, its price and the button that pays it.
export const operationsStyle = `
#panel.view-operations{background:linear-gradient(90deg,#040a15c8,#08101a9c,#040a15c8);animation:cmRise .3s ease-out}
#pause.opScreen:focus{outline:none}
#pause.opScreen{--done:#1f6f66;--shut:#38303c}
#pause.opScreen header{gap:1.1em}
#pause.opScreen h1{flex:0 1 auto;margin:0;font:2.1em/1.05 var(--title);letter-spacing:.02em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:.12em}
#pause.opScreen .pLocation{white-space:nowrap}
#pause .opFunds{display:flex;flex:none;gap:1.4em;margin-left:auto;font:1.05em var(--small)}
#pause .opFunds span{display:flex;align-items:center;gap:.45em}
#pause .opFunds svg{width:1.35em;height:1.35em}
#pause .opFunds b{color:var(--gold)}
#pause .opFunds small{font-size:.9em;color:var(--muted)}
#pause #opLeave{flex:none;padding:0 .95em;gap:.7em;min-height:2.34em;font:1.05em Space}
#pause.opScreen kbd{font-size:.89em}
#pause[data-by=touch] kbd,#pause[data-by=keys] kbd>span+span,#pause[data-by=pad] kbd>span:first-child{display:none}
#pause.opScreen #opView{grid-template-columns:minmax(0,37%) minmax(0,1fr);overflow:hidden}
#pause #opList{grid-area:1/1;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:.75em;scrollbar-gutter:stable;scroll-padding-block:.32em;padding:.85em .6em .85em .95em}
#pause .opMain{grid-area:1/2;display:flex;flex-direction:column;gap:.75em;min-height:0}
#pause #opDetail{display:flex;flex-direction:column;gap:.75em;flex:none}

#pause .opArt{position:relative;flex:1;min-height:0;border:1px solid var(--line);overflow:hidden;background:radial-gradient(ellipse at 50% 58%,#334a5fb0,transparent 72%),repeating-linear-gradient(90deg,#8fb4cc0d 0 1px,transparent 1px 3em),repeating-linear-gradient(0deg,#8fb4cc0d 0 1px,transparent 1px 3em),#0a1522}
#pause #opShip{position:absolute;inset:0;width:100%;height:100%;image-rendering:auto}
#pause #opGear{position:absolute;inset:0;container-type:size}
#pause :is(#opShip,#opGear)[hidden]{display:none}
#pause #opGear .opIcon{aspect-ratio:9/8;border:0;background:none}

#pause .opSect{display:flex;flex-direction:column;gap:.36em;flex:none}
#pause .opHead{display:flex;justify-content:space-between;align-items:baseline;padding-right:.1em}
#pause .opHead small{font:.95em var(--small);color:var(--muted)}
#pause .opSect .opHead small{flex:none;white-space:nowrap}
#pause .opRow{justify-content:flex-start;gap:.7em;min-height:2.5em;padding:0 3.1em 0 .85em;overflow:hidden;text-align:left;text-transform:none;touch-action:manipulation}
#pause .opRow b{flex:1;font:1.1em Space;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pause .opRow small{font:.95em var(--small);color:var(--muted);white-space:nowrap}
#pause .opRow[data-mark=locked]{color:#9db0c0;background:#101d2a}
#pause .opRow[aria-pressed=true]{color:var(--text);border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold);background:linear-gradient(120deg,#624c38,#282838)}
#pause .opRow[aria-pressed=true] small{color:#f0dcb8}
#pause .opMark{position:absolute;right:0;top:0;height:100%;width:2.55em;clip-path:polygon(28% 0,100% 0,100% 100%,0 100%);background:var(--done);color:#d8fff5}
#pause .opRow[aria-pressed=true] .opMark{inset:1px 1px 1px auto;height:auto}
#pause .opRow:focus-visible .opMark,#panel[data-pad] #pause .opRow:focus .opMark{inset:2px 2px 2px auto;height:auto}
#pause .opMark:before,#pause .opMark:after{content:'';position:absolute;box-sizing:border-box;left:58%;top:50%}
#pause [data-mark=done]>.opMark:after{width:.42em;height:.8em;border:solid;border-width:0 .16em .16em 0;transform:translate(-50%,-62%) rotate(42deg)}
#pause [data-mark=open]>.opMark{background:var(--gold);color:#131d2a}
#pause [data-mark=locked]>.opMark{background:var(--shut);color:#d7a49c}
#pause :is([data-mark=open],[data-mark=locked])>.opMark:after{width:.86em;height:.64em;background:currentColor;transform:translate(-50%,-10%)}
#pause :is([data-mark=open],[data-mark=locked])>.opMark:before{width:.6em;height:.62em;border:.14em solid;border-bottom:0;border-radius:.32em .32em 0 0;transform:translate(-50%,-98%)}
#pause [data-mark=open]>.opMark:before{transform:translate(2%,-98%)}
#pause .opIcon{width:1.98em;height:1.76em;background:#0b1826;border:1px solid #3b5164}

#pause .opName{border-left:3px solid var(--gold);padding:.05em 0 .05em .95em}
#pause .opName h4{color:var(--ice)}
#pause #opAdvice{grid-area:2/1;border-left:3px solid var(--ice);background:var(--hard);padding:.5em .7em;max-height:calc(100dvh - 140px);overflow:auto}
#pause #opAdvice:empty{display:none}
#pause #opView:has(#opAdvice:not(:empty)){grid-template-rows:minmax(0,1fr) auto}
#pause #opView:has(#opAdvice:not(:empty)) .opMain{grid-row:1/3}
@media(max-height:460px){
 #pause #opAdvice{padding:.32em .54em}
 #pause #opAdvice p{line-height:1.2}
}
@media(max-width:560px),(max-aspect-ratio:1/1){
 #pause.opScreen #opView:has(#opAdvice:not(:empty)){overflow:auto}
 #pause #opAdvice{flex:none}
 #pause.opScreen #opView:has(#opAdvice:not(:empty)) #opList{min-height:12em}
}
#pause p.opLesson{font:1em/1.3 var(--label);color:var(--text)}
#pause p+.opLesson{margin-top:.35em}
#pause .opLesson b,#pause .opLesson strong{color:var(--gold)}
#pause[data-by=keys] [data-hand]:not([data-hand=keys]),#pause[data-by=pad] [data-hand]:not([data-hand=pad]),#pause[data-by=touch] [data-hand]:not([data-hand=touch]){display:none}
#pause #opView[data-tab=modules] .opMain{overflow:auto}
#pause #opView[data-tab=modules] .opArt{min-height:6em}
#pause .opName p{margin-top:.2em}
#pause .opTwo{display:grid;grid-template-columns:1fr 1fr;gap:.75em}
#pause .opTwo section{border:1px solid var(--line);background:#101c2a;padding:.65em .95em;min-height:8.6em}
#pause .opTwo h4{margin-bottom:.4em}
#pause .opTwo p b{color:var(--text)}
#pause .opTwo ul,#pause .opTwo ol{list-style:none;margin:0;padding:0}
#pause .opChips{display:grid;grid-template-columns:repeat(auto-fill,minmax(9.1em,1fr));gap:.36em .5em}
#pause .opChips:has(b){grid-template-columns:1fr}
#pause .opChips li{display:flex;align-items:center;gap:.45em;font:1em Space}
#pause .opChips span{line-height:1.1}
#pause .opChips b{margin-left:auto;color:var(--gold);font:.95em var(--small);white-space:nowrap}
#pause .opRanks{display:grid;gap:.24em}
#pause .opRanks li{display:flex;align-items:center;gap:.6em;padding:.06em .3em .06em 0;color:#9db0c0;background:linear-gradient(90deg,#22364860,transparent)}
#pause .opRanks b{flex:none;width:1.75em;text-align:center;font:1em/1.42 var(--small);background:#2b3d4e;color:#c4d3df}
#pause .opRanks span{font:1em Space;text-wrap:pretty}
#pause .opRanks [data-rank=has] b{background:var(--done);color:#d8fff5}
#pause .opRanks [data-rank=next] b{background:var(--gold);color:#131d2a}
#pause .opRanks [data-rank=next]{background:linear-gradient(90deg,#70503359,transparent);color:#f3dcae}
#pause .opRanks [aria-current]{background:linear-gradient(90deg,#25605c77,transparent);color:var(--text)}
#pause .opRanks [aria-current] b{box-shadow:inset 0 -2px var(--ice)}
#pause .opBrings{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.4em;container:opSlots / inline-size}
#pause .opBrings .opHead{grid-column:1/-1}
#pause .opBring{justify-content:flex-start;gap:.39em;min-height:2.8em;padding:.18em .43em;text-transform:none;text-align:left;touch-action:manipulation}
#pause .opBring b{color:var(--gold);font:1em var(--small)}
#pause .opBring span{font:1em/1.14 Space;overflow-wrap:anywhere}
#pause .opBring[aria-pressed=true]{border-color:var(--gold);background:linear-gradient(120deg,#624c38,#282838)}
#pause .opBring[aria-disabled=true]{color:#9db0c0;background:#101d2a;cursor:default}
#pause .opNeeds{display:flex;align-items:center;gap:.55em;margin-top:.3em;color:#e3b0a6}
#pause .opNeeds[data-has=true]{color:var(--ice)}
#pause .opNeeds i{width:.7em;height:.7em;border:2px solid currentColor}
#pause .opNeeds[data-has=true] i{background:currentColor}
#pause .opLevels{display:grid;gap:.36em}
#pause .opLevels li{display:flex;align-items:center;gap:.8em;font:1em Space}
#pause .opLevels span{flex:1}
#pause .opLevels b{color:var(--gold);font:1em var(--small)}
#pause .opLevels em{display:flex;gap:.25em}
#pause .opLevels i{width:1.5em;height:.55em;background:#33475a;transform:skewX(-14deg)}
#pause .opLevels [data-on]{background:var(--gold)}

#pause #opSaid{min-height:1.42em;margin-block:-.2em;color:var(--gold)}
#pause .opBuy{display:grid;grid-template-columns:1fr 1fr;gap:.75em}
#pause .opBuy>div{display:flex;justify-content:space-between;align-items:center;gap:.6em;min-height:3.1em;border:1px solid var(--line);background:#0b1723;padding:0 1em;font:1.05em var(--small);color:var(--muted)}
#pause .opBuy>div:only-child{grid-column:1/3}
#pause .opBuy>div b{display:flex;align-items:center;gap:.4em;color:var(--gold);font-size:1.12em}
#pause .opBuy svg{width:1.3em;height:1.3em}
#pause .opBuy button{overflow:hidden;gap:.7em;min-height:3.1em;border:0;background:var(--gold);color:#131d2a;font:1.12em Space;touch-action:none;user-select:none;-webkit-user-select:none;clip-path:polygon(0 0,100% 0,100% calc(100% - .5em),calc(100% - .5em) 100%,0 100%)}
#pause .opBuy button i{position:absolute;inset:0;background:#f29f45;transform:scaleX(var(--held,0));transform-origin:left}
#pause .opBuy button:active{filter:none}
#pause .opBuy button :is(span,kbd){position:relative}
#pause .opBuy button kbd{color:#ffe6bd;background:#3d3327;border:0;box-shadow:none}
#pause .opBuy button[aria-disabled=true]{background:#2a3642;color:#b7c4ce;cursor:default;box-shadow:none}
#pause .opBuy button:not([aria-disabled=true]):focus-visible,#panel[data-pad] #pause .opBuy button:not([aria-disabled=true]):focus{outline-color:#17423e}

#pause #registry{display:flex;flex-direction:column;flex:1}
#pause #registry .fieldhead{margin:0 0 .5em;font:.95em var(--small);letter-spacing:.09em;color:var(--gold)}
#pause #registry .fieldhead span{color:var(--muted);letter-spacing:0}
#pause #registry .row{gap:.6em}
#pause #registry input{height:2.75em;padding:0 .8em;font:1.15em Space;border:1px solid #60798c;background:#0b1723}
#pause #registry #suggest{min-width:0;padding:0 1em;min-height:3.15em;text-transform:none}
#pause #registry #err{min-height:1.5em;margin:.35em 0 0;font:.95em/1.4 Space;color:#ffa387}
#pause #registry .set{margin-top:.35em;border:0}
#pause #registry .choice{grid-template-columns:1fr 2.6em 7.4em 2.6em;min-height:3em;border-top:1px solid var(--line)}
#pause #registry .choice>span{font:1em Space;color:var(--muted)}
#pause #registry .choice output{grid-area:1/3;font:1.1em Space}
#pause #registry .choice>.r{grid-area:1/4}
#pause #registry .choice>:is(.l,.r){background:none;border:0;box-shadow:none;height:2.8em;min-height:0;color:var(--ice)}
#pause #registry .choice>:is(.l,.r):before{width:.55em;height:.55em;border-width:0 0 .16em .16em}
#pause #registry .chips{grid-area:2/1/3/5;gap:.3em;margin:0 0 .7em}
#pause #registry .at-livery .chips{grid-template-columns:repeat(6,1fr)}
#pause #registry .at-interior .chips{grid-template-columns:repeat(8,1fr)}
#pause #registry .set+.set{margin-top:0}
#pause #registry .chips button{min-height:2.9em;background:none;border:0;box-shadow:none}
#pause #registry .chips i{width:calc(100% - .5em);height:2.2em}
@media(max-width:1000px),(max-height:560px){
 #pause.opScreen .pLocation{display:none}
 #pause .opFunds small{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
}
@media(max-height:560px){
 /* No label, the smallest of them .95 of this, shows under 11 px on a phone. */
 #pause.opScreen{font-size:max(11.6px,2.04dvh)}
 #pause.opScreen h4{font-size:.95em}
 #pause.opScreen #opView{gap:.8em;padding:.8em}
 #pause :is(.opMain,#opDetail){gap:.5em}
 #pause .opName h4{display:none}
 #pause .opTwo section{min-height:7.6em;padding:.5em .8em}
 #pause .opBrings .opHead{display:none}
 #pause .opBring{gap:.33em;padding:0 .32em}
 #pause .opBring .opIcon{width:2.25em;height:2em;flex:none}
 #pause .opChips{gap:.2em .8em}
}
@media(max-width:560px),(max-aspect-ratio:4/5){
 #pause.opScreen h1{font-size:1.7em}
 #pause.opScreen .opFunds{gap:.8em}
 #pause.opScreen #opView{display:flex;flex-direction:column;gap:.7em;padding:.7em}
 #pause.opScreen .opMain{flex:none}
 #pause .opArt{flex:none;height:clamp(8em,20dvh,20em)}
 #pause.opScreen #opList{order:2;flex:1 1 0;min-height:0;overflow:auto}
 #pause .opTwo section{min-height:8.2em;padding:.5em .7em}
 #pause .opName h4{display:none}
 #pause .opBuy{grid-template-columns:2fr 3fr}
}
/* A phone keeps the picture, the price and the list, and leaves out what another tab says. */
@media(max-height:420px),(max-width:560px){
 #pause.opScreen [data-tab=vessel] .opTwo,#pause.opScreen [data-tab=modules] .opTwo section+section,#pause .opBuy>div:not(:only-child)>span{display:none}
 #pause.opScreen [data-tab=modules] .opTwo{grid-template-columns:1fr}
 #pause.opScreen [data-tab=modules] .opTwo section{min-height:0}
 #pause .opBuy>div:not(:only-child){justify-content:center}
}
/* Held sideways, it shows the picture beside the name, and the ranks two by two. */
@media(max-height:420px) and (min-aspect-ratio:4/5){
 #pause.opScreen [data-tab=modules] .opMain{display:grid;grid-template:minmax(min-content,1fr) auto auto auto/minmax(0,1fr) 38%}
 #pause.opScreen [data-tab=modules] #opDetail{display:contents}
 #pause [data-tab=modules] .opArt{grid-area:1/2}
 #pause [data-tab=modules] .opName{grid-area:1/1;align-self:center}
 #pause [data-tab=modules] :is(.opTwo,.opBrings,.opBuy,#opSaid){grid-column:1/-1}
 #pause .opTwo section{min-height:0}
 #pause.opScreen .opChips .opIcon{display:none}
}
@media(pointer:coarse){
 #pause #registry .at-interior .chips{grid-template-columns:repeat(4,1fr)}
 #pause.opScreen header{height:auto;min-height:calc(44px + .7em)}
 #pause.opScreen .pTab{min-height:44px}
 #pause :is(#opLeave,.opRow,.opBring,.opBuy button,.opBuy>div,#registry #suggest,#registry input){min-height:44px}
 #pause #registry .choice{grid-template-columns:1fr 44px 7em 44px}
 #pause #registry .choice>:is(.l,.r){height:44px}
 #pause #registry .chips button{min-height:44px}
}
@media(prefers-reduced-motion:reduce){#panel.view-operations{animation:none}}
#panel.view-operations:has([data-reduced-motion]){animation:none}

/* The catalogue, selected specimen and loadout use the same native plate.
   Subsample only when smaller than the ink. */
#pause .opRow[data-ordnance]{min-height:3.32em;padding-left:.45em;gap:.6em}
#pause .opRow[data-ordnance] b{white-space:normal;line-height:1.24;overflow-wrap:anywhere}
#pause.opScreen .opIcon{image-rendering:auto}
#pause .opRow .opIcon{display:block;width:3.15em;height:2.8em;flex:none;background:linear-gradient(150deg,#0c1724,#162532);border-color:#395061}
#pause .opRow[aria-pressed=true] .opIcon{border-color:#b69464;background:#231e1c}
#pause.opScreen #opView[data-tab=ordnance] .opMain{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,56%);grid-template-rows:minmax(min-content,1fr) auto auto auto auto;overflow:auto;align-content:start}
#pause #opView[data-tab=ordnance] #opDetail{display:contents}
#pause #opView[data-tab=ordnance] .opArt{grid-area:1/2;min-height:max(90px,8.7em)}
#pause #opView[data-tab=ordnance] .opName{grid-area:1/1;align-self:center;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;column-gap:.65em;row-gap:.26em}
#pause #opView[data-tab=ordnance] .opName h2{white-space:normal;overflow-wrap:anywhere;overflow:visible;text-overflow:clip;line-height:1.12}
#pause #opView[data-tab=ordnance] .opName p{grid-column:1/-1}
#pause #opView[data-tab=ordnance] .opName .opIcon{display:block;width:4.05em;height:3.6em;grid-area:1/1/3/2;background:none;border:none;filter:drop-shadow(0 .26em .1em #040a10)}
#pause #opView[data-tab=ordnance] :is(.opTwo,.opBrings,.opBuy,#opSaid){grid-column:1/-1}
#pause #opView[data-tab=ordnance] #opSaid:empty{display:none}
#pause .opFilm:not([data-started]):not(:modal){background:none}
#pause .opFilm[data-started] .opSpecimen,#pause .opFilm:not([data-started]) video{visibility:hidden}
#pause .opSpecimen{display:grid;position:absolute;inset:0;place-items:center}
#pause .opSpecimen small{position:absolute;top:.72em;left:.85em;font:.9em var(--small);letter-spacing:.12em;color:var(--muted)}
#pause #opGear .opSpecimen .opIcon{width:min(55cqw,62cqh);height:auto;image-rendering:pixelated;filter:drop-shadow(0 .46em .28em #040812b5)}
#pause #opGear .pGun{width:min(76cqw,146cqh);height:auto;filter:drop-shadow(0 .46em .28em #040812b5)}
#pause .opFilm{container-type:size;display:grid;position:relative;place-items:center;width:100%;height:100%;padding:0;margin:0;border:0;color:var(--text);background:#060e16;overflow:hidden;box-sizing:border-box}
#pause .opFilm video{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:contain;cursor:pointer}
#pause .opFilm::backdrop{background:#020811ed}
#pause .opFilm button{position:absolute;bottom:.52em;left:.58em;width:max(32px,2.66em);height:max(32px,2.66em);background:#081323e8;border-color:#65849a;cursor:pointer}
#pause .opFilm button:hover{color:var(--ice)}
#pause .opFilm button svg{width:1.28em;height:1.28em}
#pause #opZoom{left:auto;right:.58em}
#pause .opTime{position:absolute;bottom:0;left:0;width:100%;height:2px;background:var(--ice);transform-origin:left;transform:scaleX(var(--played,0));pointer-events:none}
#pause #opGear[data-unavailable] :is(video,#opZoom,.opTime){display:none}
#pause .opFilm:not([data-started]):not(:modal) #opPlayback{color:var(--ice)}
@container (max-height:145px){#pause .opSpecimen small{display:none}}
/* Keep the footage and the poster clear of controls, including on touch. */
#pause .opFilm:not(:modal){--opRail:max(34px,2.8em);grid-template:1fr 1fr/minmax(0,1fr) var(--opRail)}
#pause .opFilm:not(:modal) .opSpecimen{right:var(--opRail)}
#pause .opFilm:not(:modal) .opSpecimen>*{max-width:96%}
#pause .opFilm:not(:modal) :is(video,.opTime){width:calc(100% - var(--opRail))}
#pause .opFilm:not(:modal) :is(#opPlayback,#opZoom){position:relative;inset:auto;grid-column:2;width:100%;height:100%;background:linear-gradient(120deg,#1a2b3a,#0f1b28);border:0;border-left:1px solid var(--line);color:var(--ice);touch-action:manipulation}
#pause .opFilm:not(:modal) #opPlayback{grid-row:1;border-bottom:1px solid var(--line)}
#pause .opFilm:not(:modal) #opZoom{grid-row:2;color:var(--text)}
#pause .opFilm:not(:modal) :is(#opPlayback,#opZoom):hover{color:var(--gold)}
@media(pointer:coarse){#pause .opFilm:not(:modal){--opRail:44px}}
/* The squad slot keeps its number, plate and complete variant name. */
@container opSlots (max-width:43em){
 #pause .opBring{gap:.24em;padding:.14em .28em}
 #pause .opBring .opIcon{width:1.92em;height:1.71em}
 #pause .opBring span{font-size:max(11px,.95em)}
}
@container opSlots (max-width:38em){
 #pause.opScreen .opBring{display:grid;grid-template-columns:auto auto;justify-content:center;align-content:center;column-gap:.35em;row-gap:.08em;padding:.14em}
 #pause.opScreen .opBring b{justify-self:end}
 #pause.opScreen .opBring .opIcon{width:1.8em;height:1.6em}
 #pause.opScreen .opBring span{grid-column:1/-1;text-align:center;line-height:1.06}
}

@media(pointer:coarse){#pause .opFilm button{width:44px;height:44px;bottom:2px;left:2px}#pause .opFilm #opZoom{right:2px}}
@media(max-height:560px),(max-width:1080px){
 #pause.opScreen .opRow[data-ordnance]{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-rows:auto auto;column-gap:.55em;row-gap:.12em;min-height:max(44px,3.85em);padding:.32em 2.84em .32em .36em}
 #pause.opScreen .opRow[data-ordnance] .opIcon{grid-row:1/3;width:3.38em;height:3em;display:block}
 #pause.opScreen .opRow[data-ordnance] b{align-self:end}
 #pause.opScreen .opRow[data-ordnance] small{align-self:start}
}
@media(max-height:570px),(max-width:1080px){
 #pause.opScreen #opView[data-tab=ordnance] .opMain{grid-template-columns:minmax(0,1fr) minmax(0,51%);gap:.5em}
 #pause.opScreen #opView[data-tab=ordnance] .opName{padding-left:.64em}
 #pause.opScreen #opView[data-tab=ordnance] .opName h2{font-size:1.56em}
 #pause.opScreen #opView[data-tab=ordnance] .opName h4{display:none}
 #pause.opScreen #opView[data-tab=ordnance] .opName p{font-size:1em;line-height:1.25}
 #pause.opScreen #opView[data-tab=ordnance] .opName .opIcon{width:2.7em;height:2.4em}
 #pause.opScreen #opView[data-tab=ordnance] .opArt{min-height:90px}
}
@media(max-height:500px) and (min-aspect-ratio:4/5){
 #pause.opScreen #opView[data-tab=ordnance] .opTwo{grid-template-columns:1fr}
 #pause.opScreen #opView[data-tab=ordnance] .opTwo section{min-height:0;padding:.24em .55em}
 #pause.opScreen #opView[data-tab=ordnance] .opTwo :is(section+section,h4){display:none}
 #pause.opScreen #opView[data-tab=ordnance] .opRanks{grid-template-columns:3fr 2fr;gap:.15em}
 #pause.opScreen #opView[data-tab=ordnance] .opName{display:block}
 #pause.opScreen #opView[data-tab=ordnance] .opName .opIcon{display:none}
 #pause.opScreen #opView[data-tab=ordnance]{padding-block:.52em;grid-template-columns:minmax(0,34%) minmax(0,1fr)}
 #pause.opScreen #opView[data-tab=ordnance] #opList{padding:.55em}
 #pause.opScreen #opView[data-tab=ordnance] .opMain{gap:.29em;grid-template-columns:minmax(0,1fr) minmax(0,47%)}
}
/* Short landscape screens need a single toolbar so all four ranks, mission slots
   and the price can stay in sight beside the catalogue. Keep tabs in place across pages. */
@media(max-height:374px) and (min-width:561px),(max-height:409px) and (min-width:561px) and (max-width:719px){
 #pause.opScreen{display:grid;grid-template:auto minmax(0,1fr)/minmax(0,1fr) auto}
 #pause.opScreen header{grid-area:1/2;gap:.85em;min-height:48px;padding-inline:.7em}
 #pause.opScreen #opTitle{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 #pause.opScreen .opFunds{gap:.8em}
 #pause.opScreen nav{grid-area:1/1;align-self:stretch}
 #pause.opScreen .pTab{height:100%}
 #pause.opScreen #opView{grid-area:2/1/3/3}
}
@media(max-height:365px) and (min-aspect-ratio:4/5){
 #pause.opScreen{height:98%}
 #pause.opScreen #opView[data-tab=ordnance]{padding-block:.32em}
 #pause.opScreen #opView[data-tab=ordnance] .opName p{line-height:1.17}
 #pause.opScreen #opView[data-tab=ordnance] .opName h2{font-size:1.42em}
 #pause.opScreen #opView[data-tab=ordnance] .opTwo section{padding-block:.12em}
 #pause.opScreen #opView[data-tab=ordnance] .opRanks li{gap:.35em}
 #pause.opScreen #opView[data-tab=ordnance] .opRanks span{line-height:1.1}
 #pause.opScreen #opView[data-tab=ordnance] .opRanks b{line-height:1.25}
 #pause.opScreen #opView[data-tab=ordnance] #opSaid{min-height:min-content;line-height:1.25;margin:0}
 #pause.opScreen #opView[data-tab=ordnance] .opMain{gap:.19em}
}
@media(max-width:630px) and (min-aspect-ratio:4/5){
 #pause.opScreen .opRow[data-ordnance] b{font-size:1em}
 #pause.opScreen .opRow[data-ordnance] .opIcon{width:2.925em;height:2.6em}
}
@media(max-aspect-ratio:1/1),(max-width:560px){
 #pause.opScreen #opView[data-tab=ordnance]{overflow:auto}
 #pause.opScreen #opView[data-tab=ordnance] .opMain{flex:none}
 #pause.opScreen #opView[data-tab=ordnance] .opArt{height:clamp(90px,16dvh,20em)}
 #pause.opScreen #opView[data-tab=ordnance] #opList{order:2;flex:1;min-height:12em;overflow:auto}
}
@media(max-width:560px){
 #pause.opScreen #opView[data-tab=ordnance] .opBrings{grid-template-columns:repeat(2,minmax(0,1fr))}
}
/* Expanded footage is always 16:9. Reserve a separate control strip so the
   camera's picture, including its ammunition counters, remains unobscured. */
#pause .opFilm .opFrame,#pause .opFilm .opSlate,#pause .opFilm #opSeek[hidden],#pause .opFilm:modal .opTime{display:none}
#pause .opFilm:modal{--opPicture:min(54vw,calc(96dvh - 70px));position:fixed;inset:0;margin:auto;width:calc(var(--opPicture)*16/9 + 2px);height:calc(var(--opPicture) + 70px);max-width:none;max-height:none;border:1px solid var(--line);background:linear-gradient(115deg,#162a3b,#0a1724)}
#pause .opFilm:modal :is(video,.opSpecimen){height:var(--opPicture);background:#070f18}
#pause .opFilm:modal :is(#opPlayback,#opZoom){position:absolute;inset:auto auto 11px 10px;width:46px;height:46px;background:#142637;border:1px solid #546b80;color:var(--text)}
#pause .opFilm:modal #opZoom{left:auto;right:10px}
#pause .opFilm:modal button:is(:hover,:focus-visible){color:var(--ice);border-color:var(--ice)}
#pause .opFilm:modal .opSlate{display:block;position:absolute;pointer-events:none;inset:auto 136px 38px 70px;text-align:left;font:22px/26px var(--title);text-transform:uppercase;letter-spacing:.015em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pause .opFilm:modal .opFrame{display:block;position:absolute;bottom:42px;right:70px;font:13px/18px var(--small);letter-spacing:.04em;color:var(--ice)}
#pause .opFilm:modal #opSeek{display:block;position:absolute;inset:auto 65px 0;width:calc(100% - 130px);height:44px;cursor:ew-resize;appearance:none;touch-action:none;color:var(--ice);border:none;background:none;margin:0;padding:0 5px;box-sizing:border-box}
#pause .opFilm #opSeek:focus-visible{outline:2px solid var(--gold);outline-offset:-3px}
#pause .opFilm #opSeek::-webkit-slider-runnable-track{height:4px;background:linear-gradient(90deg,var(--ice) calc(100% * var(--played,0)),#4c6174 0)}
#pause .opFilm #opSeek::-webkit-slider-thumb{appearance:none;width:12px;height:18px;background:var(--gold);margin-top:-7px;border-radius:1px}
#pause .opFilm #opSeek::-moz-range-track{height:4px;background:#4c6174}
#pause .opFilm #opSeek::-moz-range-progress{height:4px;background:var(--ice)}
#pause .opFilm #opSeek::-moz-range-thumb{border:none;width:12px;height:18px;background:var(--gold);border-radius:1px}
#pause .opFilm .opFail:not(:empty){pointer-events:none;position:absolute;inset:auto var(--opRail,0px) 0 0;background:#081522f2;color:var(--text);text-align:center;font:clamp(10px,1em,16px)/1.2 Space;padding:.34em .15em}
#pause .opFilm:modal .opFail:not(:empty){bottom:68px}
#pause #opGear[data-unavailable] .opFilm #opPlayback{grid-row:1/-1;color:var(--gold)}
@container (max-width:490px){
 #pause .opFilm:modal .opSlate{font-size:clamp(15px,4.3cqw,19px);right:128px}
 #pause .opFilm:modal .opFrame{font-size:12px}
}
@container (max-width:354px){
 #pause .opFilm:modal .opSlate{right:68px}
 #pause .opFilm:modal .opFrame{display:none}
}
`;
