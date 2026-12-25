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
#pause #opList{grid-area:1/1;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:.75em;scrollbar-gutter:stable;padding:.85em .6em .85em .95em}
#pause .opMain{grid-area:1/2;display:flex;flex-direction:column;gap:.75em;min-height:0}
#pause #opDetail{display:flex;flex-direction:column;gap:.75em;flex:none}

#pause .opArt{position:relative;flex:1;min-height:0;border:1px solid var(--line);overflow:hidden;background:radial-gradient(ellipse at 50% 58%,#334a5fb0,transparent 72%),repeating-linear-gradient(90deg,#8fb4cc0d 0 1px,transparent 1px 3em),repeating-linear-gradient(0deg,#8fb4cc0d 0 1px,transparent 1px 3em),#0a1522}
#pause #opShip{position:absolute;inset:0;width:100%;height:100%;image-rendering:auto}
#pause #opGear{position:absolute;inset:0;display:grid;place-items:center}
#pause :is(#opShip,#opGear)[hidden]{display:none}
#pause #opGear .pGun{width:auto;height:84%;max-width:92%}
#pause #opGear .opIcon{height:58%;width:auto;aspect-ratio:9/8;border:0;background:none}
#pause .opCrate{display:block;position:relative;height:78%;aspect-ratio:1}
#pause .opCrate svg{position:absolute;width:100%;height:100%}

#pause .opSect{display:flex;flex-direction:column;gap:.36em;flex:none}
#pause .opHead{display:flex;justify-content:space-between;align-items:baseline;padding-right:.1em}
#pause .opHead small{font:.95em var(--small);color:var(--muted)}
#pause .opRow{justify-content:flex-start;gap:.7em;min-height:2.5em;padding:0 3.1em 0 .85em;overflow:hidden;text-align:left;text-transform:none;touch-action:manipulation}
#pause .opRow b{flex:1;font:1.1em Space;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pause .opRow small{font:.95em var(--small);color:var(--muted);white-space:nowrap}
#pause .opRow[data-mark=locked]{color:#9db0c0;background:#101d2a}
#pause .opRow[aria-pressed=true]{color:var(--text);border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold);background:linear-gradient(120deg,#624c38,#282838)}
#pause .opRow[aria-pressed=true] small{color:#f0dcb8}
#pause .opMark{position:absolute;right:0;top:0;height:100%;width:2.55em;clip-path:polygon(28% 0,100% 0,100% 100%,0 100%);background:var(--done);color:#d8fff5}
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
#pause .opRanks li{display:flex;align-items:center;gap:.8em;padding:.06em .7em .06em 0;color:#9db0c0;background:linear-gradient(90deg,#22364860,transparent)}
#pause .opRanks b{width:1.75em;text-align:center;font:1em/1.42 var(--small);background:#2b3d4e;color:#c4d3df}
#pause .opRanks span{font:1em Space}
#pause .opRanks [data-rank=has] b{background:var(--done);color:#d8fff5}
#pause .opRanks [data-rank=next] b{background:var(--gold);color:#131d2a}
#pause .opRanks [aria-current]{color:var(--text)}
#pause .opBrings{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.4em}
#pause .opBrings .opHead{grid-column:1/-1}
#pause .opBring{justify-content:flex-start;gap:.5em;min-height:2.5em;padding:0 .6em;overflow:hidden;text-transform:none;text-align:left;touch-action:manipulation}
#pause .opBring b{color:var(--gold);font:1em var(--small)}
#pause .opBring span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:1em Space}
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
 #pause .opBring .opIcon{display:none}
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
 #pause.opScreen :is([data-tab=ordnance],[data-tab=modules]) .opMain{display:grid;grid-template:minmax(0,1fr) auto auto/minmax(0,1fr) 38%}
 #pause.opScreen :is([data-tab=ordnance],[data-tab=modules]) #opDetail{display:contents}
 #pause :is([data-tab=ordnance],[data-tab=modules]) .opArt{grid-area:1/2}
 #pause :is([data-tab=ordnance],[data-tab=modules]) .opName{grid-area:1/1;align-self:center}
 #pause :is([data-tab=ordnance],[data-tab=modules]) :is(.opTwo,.opBrings,.opBuy){grid-column:1/-1}
 #pause .opTwo section{min-height:0}
 #pause.opScreen [data-tab=ordnance] .opTwo{grid-template-columns:1fr}
 #pause.opScreen [data-tab=ordnance] .opTwo :is(section+section,h4){display:none}
 #pause .opRanks{grid-template-columns:5fr 3fr}
 #pause.opScreen .opIcon{display:none}
 #pause.opScreen #opGear .opIcon{display:block}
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
`;
