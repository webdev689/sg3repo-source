// Crew console inspection, using the same ink and type as the Starfarer card.
export const workshopStyle = `
#envoy #cnWorkshop{padding:.8em 1em;width:100%;margin-bottom:.6em}
#envoy #wk{position:fixed;inset:0;max-width:none;max-height:none;margin:auto;width:min(98vw,110em);height:min(96dvh,68em);padding:0;border:1px solid #587185;color:var(--text);background:var(--hard);font:clamp(12px,min(1.14vw,1.62dvh),25px)/1.35 var(--label);overflow:hidden;letter-spacing:0}
#wk::backdrop{background:#040a13de}
#envoy #wk .wkShell{display:grid;grid-template-rows:auto 1fr auto;height:100%;background:linear-gradient(117deg,#122437,#080f19 74%)}
#envoy #wk :is(header,footer,.wkPair,.wkBtns,.wkSupplies){display:flex;align-items:center;justify-content:space-between;gap:.7em}
#envoy #wk header{padding:1em 1.35em;background:linear-gradient(0deg,#0d1a28,#203348);border-bottom:1px solid #4a6579}
#envoy #wk h1{font:2em/1 var(--title);color:var(--gold);text-transform:uppercase}
#envoy #wk h2{font:3em/1 var(--title);text-transform:uppercase;letter-spacing:.035em}
#envoy #wk h3{font:1.35em/1.12 var(--title);letter-spacing:.04em;text-transform:uppercase}
#envoy #wk .wkSupplies{font-size:.9em;color:var(--muted);gap:1.5em}
#envoy #wk .wkSupplies b{font:1.18em var(--reading);white-space:nowrap;margin-left:.35em;color:var(--text)}
#envoy #wk button,#envoy #wk select{padding:.5em .8em;font:1em/1.2 var(--label);min-height:2.65em;background:#152638;border:1px solid #495f75;color:var(--text);cursor:pointer}
#envoy #wk button[aria-pressed=true],#envoy #wk button:enabled:hover{border-color:var(--gold);background:linear-gradient(155deg,#3b332a,#1d2530);box-shadow:inset 0 0 0 1px #ffd18a44;color:var(--gold)}
#envoy #wk button:disabled{opacity:.48;cursor:default}
#envoy #wk button.wkGo{color:#aaffea;border-color:#548e8a;background:linear-gradient(#1e464b,#132d35)}
#envoy #wk button.wkRisk,.wkLoss{color:#ffa08b}
#envoy #wk .wkGain{color:var(--ice)}
#envoy #wk footer{background:#0c1927;border-top:1px solid var(--line);padding:.72em 1.5em;font: 1em var(--label);color:var(--ice)}
#envoy #wk .wkMain{display:grid;grid-template-columns:14% 49% 37%;min-height:0}
#envoy #wk .wkMain>*{overflow:auto;overscroll-behavior:contain;min-height:0;padding:1.2em}
#envoy #wk .wkMain>main{padding:1.4em 1.7em;background:linear-gradient(#15283b55,#0c1727);border-inline:1px solid var(--line)}
#envoy #wk :is(small,.wkGrade){font:.9em/1.3 var(--label);letter-spacing:.035em;color:var(--muted);display:block}
#envoy #wk .wkSerial{text-align:right}
#envoy #wk .wkGrade{color:var(--tier);font-size:.96em}
#envoy #wk .wkRender{margin:.85em 0 .75em;display:grid;place-items:center;position:relative;height:clamp(11em,23.3dvh,18em);border:1px solid #3c5061;background:radial-gradient(ellipse at 50% 55%,color-mix(in srgb,var(--tier) 13%,transparent),transparent 70%),repeating-linear-gradient(90deg,#49617922 0 1px,transparent 1px 2em),repeating-linear-gradient(#49617922 0 1px,transparent 1px 2em),#0e1b2a}
#envoy #wk .wkRender small{position:absolute;bottom:.75em;left:.85em;color:var(--tier)}
#envoy #wk .mkGun{width:92%;height:77%;position:static;display:block;image-rendering:pixelated;background:transparent no-repeat center/contain}
#envoy #wk .wkRack{display:grid;grid-template-rows:auto minmax(0,1fr);padding:.9em .7em;background:#060f19a3;overflow:hidden}
#envoy #wk .wkList{overflow:auto;overscroll-behavior:contain}
#envoy #wk .wkRack h3{margin:.15em .15em .7em}
#envoy #wk .wkRack span{color:var(--muted)}
#envoy #wk .wkRack button{width:100%;display:grid;text-align:left;justify-content:stretch;padding:.6em .8em;margin-bottom:.5em;gap:.2em;border-left:3px solid var(--tier)}
#envoy #wk .wkEnamel{display:grid;place-items:center;height:100%;width:100%;grid-template:100% / 100%}
#envoy #wk .wkEnamel .mkGun{grid-area:1/1;object-fit:contain}
#envoy #wk .wkRack .mkGun{height:3.65em;width:100%}
#envoy #wk .wkRack .wkAlias{color:var(--light);display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#envoy #wk .wkRack button{min-width:0;grid-template-columns:minmax(0,1fr)}
#envoy #wk .wkRack b{font:1.28em/1.04 var(--title);text-transform:uppercase}
#envoy #wk .wkSlots{display:grid;grid-template-columns:repeat(3,1fr);gap:.55em}
#envoy #wk .wkSlots button{min-width:0;overflow-wrap:anywhere;border-bottom:1px solid var(--tier);gap:.3em;padding:.52em .38em;justify-content:start;text-align:left}
#envoy #wk .wkSlots small{font-size:.82em}
#envoy #wk .wkSlots b{display:block;font-size:.96em;margin-top:.15em}
#envoy #wk .wkMount{width:35%;height:2.7em;display:grid;place-items:center;color:var(--muted);font:1.15em var(--label)}
#envoy #wk .wkData{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5em 1.6em;margin:1.15em 0}
#envoy #wk .wkData div{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;position:relative;border-bottom:1px solid #304358;padding-bottom:.42em;gap:.22em}
#envoy #wk :is(.wkData span,p,.wkBreak span){color:var(--muted);line-height:1.42}
#envoy #wk .wkData strong{font: .98em var(--reading)}
#envoy #wk .wkDevelopment h3{color:var(--gold)}
#envoy #wk .wkDevelopment>.wkPair{margin:.65em 0 1em;flex-wrap:wrap}
#envoy #wk .wkDevelopment p span{color:var(--ice)}
#envoy #wk .wkDevelopment details{background:#0a1420;margin:.42em 0;border-left:2px solid #66829c}
#envoy #wk summary{cursor:pointer;padding:.65em}
#envoy #wk summary span{float:right;color:var(--ice);font:.9em var(--small)}
#envoy #wk details p{padding:0 .7em .8em}
#envoy #wk .wkXp{background:#060f1a;height:.51em;margin-top:-.45em}
#envoy #wk .wkXp i{display:block;background:var(--gold);height:100%}
#envoy #wk .wkBreak{padding-top:.8em;border-top:1px solid var(--line);font-size:.92em}
#envoy #wk .wkStock{background:#0c1826}
#envoy #wk .wkStock h3{color:var(--ice)}
#envoy #wk .wkPick{margin:.7em 0;min-height:5.6em;padding:.75em;background:#142436;border:1px solid var(--line)}
#envoy #wk .wkPick p{font-size:.93em}
#envoy #wk :is(.wkPick,.wkMobilePick) .wkPair{margin-bottom:.35em;flex-wrap:wrap;gap:.36em}
#envoy #wk .wkCount{display:inline-block;white-space:nowrap;vertical-align:middle;font:.77em/1.25 var(--reading);letter-spacing:0;color:var(--ice)}
#envoy #wk .wkLocked{display:inline-block;margin-right:.64em;color:var(--gold);border:1px solid currentColor;padding:0 .42em}
#envoy #wk p.wkWarning{margin-top:.26em;color:var(--gold)}
#envoy #wk :is(.wkPick,.wkMobilePick) .wkBtns{flex-wrap:wrap;margin-left:auto}
#envoy #wk button:focus-visible{outline:2px solid var(--ice);outline-offset:-2px}
#envoy #wk .wkPick h3{color:var(--text)}
#envoy #wk .wkGrid{display:grid;grid-template-columns:repeat(6,var(--cell));grid-auto-rows:var(--cell);overflow-x:auto;min-width:0;scrollbar-width:thin;justify-content:safe center}
#envoy #wk .wkGrid[data-hold=vessel]{grid-template-columns:repeat(8,var(--cell))}
#envoy #wk .wkGrid button{padding:0;margin:2px;position:relative;height:auto;min-height:0;min-width:0;overflow:hidden;width:auto;background:linear-gradient(150deg,#152637,#0d1926);border:1px solid #2b4256;}
#envoy #wk .wkGrid button[draggable=true]{cursor:grab;background:linear-gradient(135deg,color-mix(in srgb,var(--tier) 20%,#0c1d2d),#142436 78%);border-color:color-mix(in srgb,var(--tier) 36%,#253a4d);border-bottom:1px solid var(--tier)}
#envoy #wk .wkGrid button[aria-pressed=true]{outline:2px solid var(--gold);outline-offset:-1px}
#envoy #wk .wkGrid button>*{pointer-events:none}
#envoy #wk .wkGrid .wkArt{display:grid;position:absolute;inset:2% 2% 10%;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center}
#envoy #wk .wkGrid .wkArt svg{height:100%;width:100%;max-width:100%;max-height:100%;margin:0;display:block}
#envoy #wk .wkGrid button{container-type:inline-size}
#envoy #wk .wkGrid b{position:absolute;bottom:0;right:0;padding:0 .12em;font:min(.92em,28cqw) var(--reading);background:#091523ef}
@container(max-width:32px){
 #envoy #wk .wkGrid b[data-compact]{font-size:0}
 #envoy #wk .wkGrid b[data-compact]::after{content:attr(data-compact);font:min(10px,36cqw)/1.05 var(--reading)}
}
#envoy #wk .wkGrid .cgLock{position:absolute;z-index:3;right:3px;top:6px;width:.75em;height:.6em;background:#ffce79;box-shadow:0 0 0 1px #101923}
#envoy #wk .wkGrid .cgLock:after{position:absolute;content:'';bottom:100%;left:12%;width:76%;height:80%;border:2px solid #ffce79;border-bottom:none;border-radius:1em 1em 0 0;box-sizing:border-box}
#envoy #wk .wkPack{margin:1em 0 .55em}
#envoy #wk .wkPack select{padding:.25em;min-height:2.15em}
#envoy #wk .wkVeil{position:absolute;inset:0;display:grid;place-items:center;background:#050c18cf;z-index:4}
#envoy #wk .wkVeil section{max-height:90dvh;overflow:auto;overscroll-behavior:contain;width:min(92vw,32em);background:#14273a;border:1px solid #667e93;box-shadow:0 1em 3em #0009;padding:1.6em}
#envoy #wk .wkVeil h2{font-size:1.85em;color:var(--gold)}
#envoy #wk .wkVeil p{margin:1em 0;color:var(--text)}
#envoy #wk .wkBtns{justify-content:end;gap:.4em}
#envoy #wk[aria-busy=true]{cursor:wait}
@media(max-width:980px),(max-height:570px){
 #envoy #wk{width:100vw;height:100dvh}
 #envoy #wk .wkMain>*{padding:.7em}
 #envoy #wk .wkMain>main{padding:1em}
 #envoy #wk .wkSlots button{flex-direction:column;align-items:start;padding:.45em}
 #envoy #wk .wkMount{width:100%;height:1.6em}
 #envoy #wk .wkRack button{padding:.4em;font-size:.91em;overflow-wrap:anywhere}
 #envoy #wk .wkRack .mkGun{height:3em}
 #envoy #wk .wkRender{height:10em}
 #envoy #wk header{padding:.5em .9em}
 #envoy #wk .wkSupplies{gap:.6em;font-size:.8em}
 #envoy #wk .wkData{gap:.5em 1em}
}
#envoy #wk :is(.wkNav,.wkMobilePick){display:none}
#envoy #wk .wkIdentity{justify-content:flex-start;gap:.86em;overflow-wrap:anywhere}
#envoy #wk .wkIdentity>div{min-width:0}
#envoy #wk .wkIdentity .wkSerial{flex-shrink:0;max-width:36%}
#envoy #wk .wkDevelopment details p b{color:var(--text)}
#envoy #wk .wkDevelopment details p+p{padding-top:.08em}
#envoy #wk .wkCrest{width:4.15em;height:4.15em;display:flex;align-items:center;justify-content:center}
#envoy #wk .wkCrest :is(svg,img,i){display:block;width:100%;height:100%;object-fit:contain}
#envoy #wk .wkSerial{margin-left:auto}
#envoy #wk .wkRender small{padding:.2em .45em;left:2.5em;right:2.5em;bottom:.55em;width:fit-content;background:#081420d9}
#envoy #wk .wkRender>.gunFrame{--u:2px}
#envoy #wk .wkRack .wkFilter{background:#071421;padding:.48em .08em .7em}
#envoy #wk .wkRack h3{display:flex;justify-content:space-between;align-items:center;margin:.05em .08em .52em}
#envoy #wk .wkRack h3 span{font:.6em var(--small)}
#envoy #wk .wkFilter select{font-size:.95em;width:100%;padding:.3em;min-height:2.25em}
#envoy #wk .wkRack .wkCadence{font-size:.72em;color:var(--tier);letter-spacing:0}
#envoy #wk .wkMountGrade{color:var(--tier);font-size:.82em;margin-top:.22em}
#envoy #wk .wkSlots button:not([title*="·"]) .wkMountGrade{color:var(--muted)}
#envoy #wk .wkSlots b{line-height:1.16}
#envoy #wk .wkData i{display:block;position:absolute;bottom:-1px;left:0;right:0;height:3px;background:#34465a}
#envoy #wk .wkData em{display:block;height:100%;background:linear-gradient(to right,#5796ab,var(--ice))}
#envoy #wk .wkData b{font-weight:600}
#envoy #wk .wkXp>.sfAdvance{height:100%;margin:0;background:#060f1a}
#envoy #wk .wkReady i{background:var(--ice)}
#envoy #wk .wkMiss{margin-top:.3em}
#envoy #wk .wkDevelopment summary{display:flex;align-items:center;gap:.58em;cursor:pointer}
#envoy #wk .wkDevelopment summary svg{height:1.25em;width:1.25em;color:var(--gold)}
#envoy #wk .wkDevelopment summary:after{content:'+';font:1.2em/1 var(--small);color:var(--muted)}
#envoy #wk details[open] summary:after{content:'−'}
#envoy #wk .wkDevelopment summary span{margin-left:auto;color:var(--muted)}
#envoy #wk .wkDevelopment summary .wkActive{color:var(--ice)}
#envoy #wk details[open]{border-color:var(--gold);background:#162637}
#envoy #wk .wkPick{min-height:6.2em}
#envoy #wk .wkGrid .wkMatch{border-color:var(--ice);box-shadow:inset 0 0 0 1px var(--ice)}
#envoy #wk .wkGrid .wkDim:not(:hover):not(:focus){opacity:.45}
#envoy #wk .wkGrid button[aria-pressed=true]{background:#443b29;box-shadow:inset 0 0 0 1px var(--gold)}
#envoy #wk .wkAmount{display:flex;flex-wrap:wrap;align-items:center;gap:.45em;margin-top:.55em;font-size:.9em}
#envoy #wk .wkAmount button{font-family:var(--reading);min-width:3em;min-height:max(32px,2.5em);padding:.2em .42em;white-space:nowrap;flex:auto}
#envoy #wk .wkVeil section{max-height:95dvh;overflow:auto}
#envoy #wk .wkVeil small{margin-top:.5em}
#envoy #wk .wkVeil h2{line-height:1.12}
#envoy #wk .wkStock{scroll-padding-block-start:9em}
#envoy #wk .wkStock .wkPick{position:sticky;top:-.25em;z-index:2;box-shadow:0 -.9em #0c1826,0 .4em #0c1826}
#envoy #wk .wkStock .wkGrid{padding:.16em}
#envoy #wk .wkGrid button:focus-visible{outline:2px solid var(--ice);outline-offset:0}
#envoy #wk .wkGrid button[aria-pressed=true]:focus-visible{box-shadow:inset 0 0 0 2px var(--gold)}
#envoy #wk :is(select,summary):focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
@media(max-width:980px),(max-height:570px){
 #envoy #wk .wkMain{grid-template-columns:16% 47% 37%}
 #envoy #wk .wkRack b{font-size:1.12em}
 #envoy #wk .wkRack h3{font-size:1.14em}
 #envoy #wk .wkRack .wkCadence{line-height:1.3}
 #envoy #wk .wkRender>.gunFrame{--u:1px}
 #envoy #wk .wkSlots button{align-items:center;text-align:center;gap:0}
 #envoy #wk .wkSlots .wkMount{height:2em}
 #envoy #wk .wkPick .wkBtns button{padding:.4em .66em}
 #envoy #wk .wkSupplies{gap:.9em;font-size:.9em}
 #envoy #wk .wkShell{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
}
@media(max-height:505px){
 #envoy #wk .wkStock .wkPick{position:static;box-shadow:none;margin:.25em 0;padding:.55em}
 #envoy #wk .wkStock{scroll-padding-block-start:0}
 #envoy #wk .wkAmount{gap:.26em}
}
@media(min-width:761px) and (max-width:980px){
 #envoy #wk .wkSupplies span{display:grid;text-align:center;gap:.15em}
}
@media(max-width:760px){
 #envoy #wk{font-size:clamp(13px,2.8vw,15px)}
 #envoy #wk .wkShell{grid-template-rows:auto auto 1fr auto}
 #envoy #wk .wkNav{display:grid;grid-template-columns:1fr 1fr;gap:.35em;padding:.45em .65em}
 #envoy #wk .wkNav button{min-height:2.85em;font-weight:600}
 #envoy #wk .wkMain{display:grid;grid-template-columns:1fr;grid-template-rows:auto 1fr;min-height:0}
 #envoy #wk [data-pane=weapon] .wkStock,#envoy #wk [data-pane=storage] :is(.wkRack,main){display:none}
 #envoy #wk [data-pane=storage] .wkMain{grid-template-rows:1fr}
 #envoy #wk .wkRack{display:grid;grid-template-columns:7.8em minmax(0,1fr);grid-template-rows:auto;gap:.45em;align-items:center;padding:.2em .65em .55em}
 #envoy #wk .wkRack .wkFilter{background:none}
 #envoy #wk .wkRack .wkFilter h3{font-size:1.06em}
 #envoy #wk .wkRack .wkFilter select{min-height:3em;font-size:.9em}
 #envoy #wk .wkList{display:flex;gap:.4em;align-items:stretch}
 #envoy #wk .wkRack button{width:8em;flex-shrink:0;margin-bottom:0;gap:.05em}
 #envoy #wk .wkRack button b{font-size:1.04em}
 #envoy #wk .wkRack .mkGun{height:2.55em}
 #envoy #wk .wkRack .wkCadence{font-size:.65em}
 #envoy #wk header{flex-wrap:wrap;gap:.22em}
 #envoy #wk header h1{font-size:1.55em}
 #envoy #wk .wkCrest{width:3.1em;height:3.1em}
 #envoy #wk .wkIdentity{gap:.56em}
 #envoy #wk .wkIdentity small{font-size:.68em}
 #envoy #wk .wkIdentity h2{font-size:clamp(1.65em,7vw,2.3em)}
 #envoy #wk .wkSupplies{order:3;width:100%;font-size:.78em;flex-wrap:wrap;gap:.25em}
 #envoy #wk .wkMain>main{padding:.65em}
 #envoy #wk .wkMain .wkStock{padding:.8em}
 #envoy #wk .wkRender{height:10em}
 #envoy #wk .wkShell footer{padding:.6em .83em;font-size:.85em}
 #envoy #wk .wkMobilePick{display:block;background:#142436;padding:.7em;border:1px solid #405570;margin-bottom:.7em}
 #envoy #wk .wkMobilePick .wkAmount{margin-top:.35em}
 #envoy #wk .wkStock .wkPick{min-height:5.5em}
 #envoy #wk .wkData div{font-size:.93em}
 #envoy #wk .wkData{row-gap:.65em}
 #envoy #wk .wkVeil section{width:94vw;padding:1.2em}
}
@media(max-height:505px) and (max-width:760px){
 #envoy #wk .wkMain{grid-template-columns:9em 1fr;grid-template-rows:1fr}
 #envoy #wk .wkRack{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);align-items:stretch;gap:.12em}
 #envoy #wk .wkList{display:block}
 #envoy #wk .wkRack .wkFilter{padding:0}
 #envoy #wk .wkRack .wkFilter h3{display:none}
 #envoy #wk .wkRack .wkFilter select{min-height:2.45em}
 #envoy #wk .wkRack button{margin-bottom:.45em}
 #envoy #wk .wkNav{padding:.2em .65em}
 #envoy #wk [data-pane=storage] .wkMain{grid-template-columns:1fr}
 #envoy #wk .wkSupplies{font-size:.72em;width:100%}
 #envoy #wk .wkShell footer{font-size:.8em;padding:.36em .7em}
 #envoy #wk header button{min-height:2em;padding:.3em .7em}
 #envoy #wk header{padding:.14em .5em}
 #envoy #wk .wkNav button{min-height:2.25em}
 #envoy #wk .wkMain .wkStock{padding:.5em .8em}
}
@media(min-width:510px) and (max-height:505px) and (max-width:760px){
 #envoy #wk [data-pane=storage] .wkStock{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:max-content max-content max-content max-content minmax(0,1fr);gap:.1em .8em;align-items:start}
 #envoy #wk .wkStock .wkGrid:not([data-hold=vessel]){grid-column:2;grid-row:4}
 #envoy #wk .wkStock .wkGrid b:not([data-compact]){font-size:min(.72em,28cqw)}
 #envoy #wk .wkStock .wkGrid button{min-width:0;overflow:hidden}
 #envoy #wk .wkStock .wkPick{grid-column:2;grid-row:1/3;font-size:.9em;min-height:max-content}
 #envoy #wk .wkStock .wkGrid[data-hold=vessel]{grid-row:2/6;grid-column:1}
 #envoy #wk .wkStock .wkPack{grid-column:2;grid-row:3;margin:.25em 0}
 #envoy #wk .wkStock h3{font-size:1.12em}
 #envoy #wk .wkStock .wkPack select{max-width:8em}
}
`;
