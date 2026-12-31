// The exchange is a third host for the real cargo grid. Its columns use the vessel's coordinates.
export const exchangeStyle = `
#envoy #evTrade{margin-left:auto;min-height:max(36px,3.2em);color:var(--ice);border-color:#63b8ae;background:linear-gradient(150deg,#204e50,#112b31);font:1.03em var(--label);padding:.45em .8em}
#envoy .evBanner:has(#evTrade){gap:1em}
#envoy .evBanner:has(#evTrade) .evOffice h2{font-size:min(2.62em,3.3cqw)}
#envoy .evBanner:has(#evTrade) .evFlag{width:5.1em}
@container (min-height:550px) and (aspect-ratio >= 1/1){
 #envoy .evInner:has(#evTrade){padding-block:.55em}
 #envoy .evInner:has(#evTrade) .evBanner{padding-block:.72em}
 #envoy .evInner:has(#evTrade) .evFile{margin-block:.84em}
}
@container (max-width:1030px){
 #envoy .evBanner:has(#evTrade){gap:.6em}
 #envoy #evTrade{max-width:10.5em;font-size:1em}
}
@container (max-height:475px) and (aspect-ratio >= 1/1){
 #envoy .evInner:has(#evTrade) .evTraits{grid-template-columns:repeat(3,minmax(0,1fr))}
 #envoy .evInner:has(#evTrade) .evTraits>div{gap:.42em;padding:.45em .34em}
 #envoy .evInner:has(#evTrade) .evTraits b{font-size:1em}
 #envoy .evInner:has(#evTrade) .evBanner{padding-block:.15em}
 #envoy .evInner:has(#evTrade) .evFile{padding-block:.37em}
 #envoy .evInner:has(#evTrade) .evManifest{padding-block:.36em}
}
@container (max-width:800px) and (aspect-ratio >= 1/1){
 #envoy .evBanner:has(#evTrade) .evFlag{width:4em}
 #envoy .evBanner:has(#evTrade) .evOffice h2{font-size:2.9cqw}
 #envoy #evTrade{padding:.3em;max-width:8em}
 #envoy #evTrade svg{display:none}
}
@container (aspect-ratio < 1/1){
 #envoy .evBanner:has(#evTrade) .evOffice h2{font-size:min(2.5em,5.2cqw)}
}
#envoy .fxDesk{grid-area:1/1/-1/-1;position:relative;display:grid;grid-template-rows:auto minmax(0,1fr);min-height:0;--hero:10em;
 font:clamp(11px,min(1.08cqw,1.78cqh),28px)/1.35 var(--label);padding:max(2.5cqh,env(safe-area-inset-top)) max(3cqw,env(safe-area-inset-right)) max(2.8cqh,env(safe-area-inset-bottom)) max(3cqw,env(safe-area-inset-left));
 background:radial-gradient(ellipse at 5% -20%,color-mix(in srgb,var(--trim) 47%,transparent),transparent 52%),linear-gradient(115deg,#101c29f7,#070f19fa 70%),#040912}
#envoy .fxHeader,#envoy .fxDesk nav,#envoy .fxRail,#envoy .fxHold .cgRail,#envoy .fxLevel div,#envoy .fxDesk nav>span{display:flex;align-items:center;gap:1em}
#envoy .fxHeader{padding-bottom:1em;border-bottom:1px solid #92c4de42}
#envoy .fxHeader .fxCrest{width:4.6em;height:4.6em;flex:none}
#envoy .fxHeader h1{font-size:3.1em}
#envoy .fxDesk small{color:var(--muted);font:.97em var(--label)}
#envoy .fxHeader small{text-transform:uppercase;color:var(--light);letter-spacing:.13em}
#envoy .fxHeader #evAccess{margin-left:auto;display:flex;gap:2.7em;letter-spacing:0}
#envoy .fxHeader #evExit{position:static;min-height:max(34px,2.95em);margin-left:1.2em}
#envoy .fxLevel{width:18em}
#envoy .fxLevel div{justify-content:space-between;text-transform:uppercase;color:var(--light)}
#envoy .fxLevel b,#envoy .fxHold .cgRail small,#envoy .fxTasks b{font:1em var(--reading)}
#envoy .fxLevel i,#envoy .fxHold .cgCapacity{display:block;background:#2c3d4e;margin-top:.48em;height:.38em}
#envoy .fxLevel u,#envoy .fxHold .cgCapacity i{display:block;background:var(--light);height:100%}
#envoy .fxDesk #evBoard{min-height:0;display:grid;grid-template-rows:auto minmax(0,1fr);gap:1em}
#envoy .fxDesk nav{padding-top:1em;gap:.5em}
#envoy #evTrade:has(.fxNext){display:grid;gap:.15em;border-color:var(--gold);background:linear-gradient(105deg,#503b29,#222536)}
#envoy #evTrade:has(.fxNext) svg{display:none}
#envoy .fxNext,#envoy .fxWatch b{color:var(--gold);text-transform:uppercase;letter-spacing:.07em}
#envoy .fxDesk #evBoard:has(.fxWatch){grid-template-rows:auto auto minmax(0,1fr)}
#envoy .fxWatch{margin:0;padding:.38em .85em;border-left:.18em solid var(--gold);background:var(--plate);color:var(--text);font:1em/1.3 var(--label)}
#envoy .fxWatch b{padding-right:.7em}
#envoy .fxDesk nav button{padding:.5em 1.65em;font:1.08em var(--label);min-height:max(34px,2.85em);background:#132131}
#envoy .fxDesk nav button[aria-pressed=true],#envoy .fxTypes button[aria-pressed=true]{border-color:var(--gold);color:var(--gold);background:linear-gradient(105deg,#503b29,#2d2930);box-shadow:inset 0 -.19em var(--gold)}
#envoy .fxDesk nav button b{padding:.05em .42em;background:#84e4ce;color:#071c23;font:.95em var(--reading)}
#envoy .fxDesk nav>span{margin-left:auto;color:var(--muted);gap:.6em}
#envoy .fxDesk nav svg{width:1.3em;height:1.3em}
#envoy .fxDesk time{font:1.14em var(--reading);color:var(--text)}
#envoy .fxTrade,#envoy .fxTasks{display:grid;min-height:0;grid-template-columns:1.18fr .92fr 1fr;gap:1em}
#envoy .fxTrade>section,#envoy .fxTasks>section{min-height:0;background:linear-gradient(130deg,#152637,#0c1623 72%);border:1px solid #3b5064;box-shadow:var(--raised);padding:1.05em;display:flex;flex-direction:column;gap:.85em}
#envoy .fxTrade h2,#envoy .fxHold .cgRail strong{font:1.92em/1 var(--title);text-transform:uppercase;letter-spacing:.035em}
#envoy .fxRail,#envoy .fxHold .cgRail{justify-content:space-between}
#envoy .fxRail small{color:var(--light)}
#envoy .fxTypes{display:flex;flex-wrap:wrap;gap:.28em}
#envoy .fxTypes button{flex:1 0 auto;font:.97em var(--label);min-height:max(30px,2.45em);background:#0b1623;padding:.12em .46em}
#envoy .fxGrid,#envoy .fxRead,#envoy .fxHold .cgScroll,#envoy .fxTasks>section{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#638799 #08111c}
#envoy .fxGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:8.6em;gap:.45em;padding:.2em}
#envoy .fxGrid .fxTile{display:grid;font:inherit;grid-template-columns:100%;grid-template-rows:minmax(0,1fr) auto auto;gap:.08em;padding:.38em .3em;position:relative;overflow:hidden;background:radial-gradient(ellipse at 50% 43%,color-mix(in srgb,var(--grade) 15%,#1b2b39),#0b1420 83%);border-color:color-mix(in srgb,var(--grade) 50%,#162434);border-bottom:2px solid var(--grade)}
#envoy .fxGrid .fxTile[data-wide]{grid-column:span 2}
@container (min-width:550px){
 #envoy .fxGrid[data-section-name=Melee]{grid-template-columns:repeat(4,minmax(0,1fr))}
}
#envoy .fxGrid .fxTile:has(>b){grid-template-rows:minmax(0,1fr) auto auto auto}
#envoy .fxTile>b{font:.88em/1 var(--label);color:var(--grade)}
#envoy .fxTile i{min-height:0;width:100%;height:100%;display:grid;grid-template:minmax(0,1fr)/100%;place-items:center}
#envoy .fxTile strong{font:1.16em/1.15 var(--title);text-transform:uppercase;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#envoy .fxTile small{color:var(--grade);font:.9em var(--reading)}
#envoy .fxTile[data-state]:not([data-state="−20%"]) i{opacity:.6}
#envoy .fxTile[data-state="−20%"]:after{color:var(--ice)}
#envoy .fxTile[data-state]:after{content:attr(data-state);position:absolute;top:0;right:0;font:.91em var(--reading);color:var(--gold);background:#08101bea;padding:.17em .42em}
#envoy .fxTile[aria-pressed=true],#envoy .fxTile:focus-visible{outline:2px solid var(--gold);outline-offset:-2px;background:linear-gradient(145deg,#503d2e,#222536)}
#envoy .fxRead{flex:1;padding:0 .1em}
#envoy .fxFocus .mkProduct{margin:.12em 0 .7em}
#envoy .fxFocus .mkLine{padding:.75em}
#envoy .fxFocus .mkLine h3{font-size:2em;margin:.14em 0}
#envoy .fxFocus .mkFacts{padding:.8em;grid-template-columns:repeat(auto-fit,minmax(min(100%,6.65em),1fr))}
#envoy .fxFocus .mkFacts>div+div{padding-left:.48em}
#envoy .fxFocus .mkFacts small{overflow-wrap:anywhere}
#envoy .fxFocus .mkFacts b{font-size:.98em}
#envoy .fxFocus .evActions{gap:.5em;border-top:1px solid var(--line);padding-top:.7em}
#envoy .fxFocus .evActions button{font-size:1em;flex:1;padding-inline:.45em}
#envoy .fxFocus .evActions .mkOwned{font-size:1em;line-height:1.25;flex:1.2}
#envoy .fxFocus .evActions button{white-space:normal;line-height:1.18;overflow-wrap:anywhere}
#envoy .fxFocus .evActions .evPrimary span{margin-left:0;padding-left:.55em}
#envoy .fxDesk p{font:1em/1.44 var(--label);color:#bfd0da;margin:.36em 0}
#envoy .fxHold .cgBay{display:grid;min-height:0;grid-template-rows:auto auto minmax(0,1fr)}
#envoy .fxHold .cgScroll{margin-top:.8em;container-type:inline-size}
#envoy .fxHold .cgGrid{--cell:max(30px,calc(100cqw / var(--cols)))}
#envoy .fxHold .cgGrid .cgSlot{cursor:pointer}
#envoy .fxHold .cgGrid .cgSlot[data-kept]{opacity:.7;cursor:help}
#envoy .fxHold .cgGrid .cgSlot[aria-pressed=true]{outline:2px solid var(--gold);outline-offset:-2px;background:linear-gradient(120deg,#543d28,#1a2130)}
#envoy .fxHold .cgGrid .cgSlot:focus-visible{outline:2px solid var(--ice);outline-offset:-2px}
#envoy .fxFocus .sfNumbers .sfReading{grid-template-columns:1fr;gap:.18em}
#envoy .fxFocus .sfNumbers .sfReading small{letter-spacing:.01em}
#envoy .fxFocus .sfNumbers .sfReading b{font-size:1em}
#envoy .fxFocus .sfNumbers .sfReading i{margin-top:.18em}
#envoy .fxTrade>section,#envoy .fxTasks>section,#envoy .fxDesk,#envoy .fxDesk #evBoard{min-width:0}
#envoy .fxFocus .evActions button{min-width:0;white-space:normal;overflow-wrap:anywhere}
#envoy .fxTrade .fxFocus .evActions .evPrimary{flex-wrap:wrap}
#envoy .fxDesk .mkOwned{flex:1;min-width:0}
#envoy .fxHold .cgSlot[data-needed]:before{content:'◆';position:absolute;z-index:3;left:0;top:0;padding:0 .2em;font:1em/1.16 var(--label);color:var(--gold);background:#0d1520}
#envoy .fxDesk p.fxWarning{color:var(--gold)}
#envoy .fxRead p{overflow-wrap:anywhere}
#envoy .fxDesk .fxRead:focus-visible{outline:1px solid var(--ice);outline-offset:-1px}
#envoy .fxHold .cgGrid .cgSlot[data-kept][aria-pressed=true]{opacity:1}
#envoy .fxFocus .evActions [data-visit]{color:var(--ice);border-color:#61bbb0;background:#193d42}
#envoy .fxQuantity{display:grid;grid-template-columns:1fr 1fr 2.3fr 1fr 1fr;gap:.25em;align-items:center;text-align:center;font:1em var(--reading)}
#envoy .fxQuantity button{min-height:max(31px,2.5em)}
#envoy .fxHold p{margin-top:auto;font-size:.95em}
#envoy .fxTasks{grid-template-columns:1.6fr 1fr}
#envoy .fxTasks.fxRewards{grid-template-columns:1fr 1.3fr}
#envoy .fxTasks>section{display:block;padding:1.7em}
#envoy .fxTasks h2{font-size:2.2em;display:flex;align-items:center;gap:.8em}
#envoy .fxTasks h2 b{font:.65em var(--reading);color:var(--gold)}
#envoy .fxJob,#envoy .fxStep,#envoy .fxRewards [data-recipient]{display:grid;grid-template-columns:5em 1fr auto auto;gap:1.15em;align-items:center;margin:1em 0 0;padding:1.4em .9em;border:1px solid var(--line);background:#0a1421}
#envoy .fxJobIcon{width:100%}
#envoy .fxJob b,#envoy .fxStep b,#envoy .fxRewards button span{color:var(--gold)}
#envoy .fxJob h3,#envoy .fxRewards button strong{font:1.65em/1.12 var(--title);display:block;text-transform:uppercase;letter-spacing:.04em}
#envoy .fxJob button,#envoy .fxRewards [data-unseal]{font:1.04em var(--label);min-height:max(34px,3em);padding:.5em 1.2em;color:var(--ice);border-color:#62bdb1;background:#154244}
#envoy .fxStep{grid-template-columns:auto 1fr 3em 1.32em;padding:.67em 1em;width:100%;text-align:left;gap:.8em}
#envoy .fxStep i svg{display:block;width:100%;height:2.65em}
#envoy .fxStep>svg{color:var(--light)}
#envoy .fxStep[data-next]{border-color:#ab9162;background:linear-gradient(110deg,#382e24,#101d28)}
#envoy .fxStep[data-earned] b{color:var(--ice)}
#envoy .fxJob[data-complete]{border-color:#376767;background:linear-gradient(110deg,#153135,#0d1a24)}
#envoy .fxJob[data-complete] :is(button,b){opacity:1;color:var(--ice);border:0;background:none}
#envoy .fxJob[data-ready]{border-left:3px solid var(--ice)}
#envoy .fxJobIcon svg{width:100%;display:block}
#envoy .fxTasks h2 svg{width:1.35em;height:1.35em;flex:none}
#envoy .fxTasks.fxRewards h2{gap:.45em}
#envoy .fxRewards .fxService{width:11em;text-align:right}
#envoy .fxRewards .fxService .sfAdvance{margin:.32em 0;height:.42em}
#envoy .fxRewards .fxService small{font-size:.87em}
#envoy .fxRewards button span small{color:var(--ice);font-size:.88em}
#envoy .fxRewards [data-recipient]:disabled{opacity:.79}
#envoy .fxRewards [data-recipient]:enabled span{line-height:1.45}
#envoy .fxRewards [data-recipient] strong{overflow-wrap:anywhere}
#envoy .fxTasks :is([data-recipient],.fxStep):focus-visible{outline-offset:-2px}
#envoy .fxStep[data-earned]{border-left:3px solid var(--ice)}
#envoy .fxStep small,#envoy .fxRewards small{display:block;margin-top:.29em}
#envoy .fxContents{display:grid;grid-template-columns:33% 1fr;gap:1em;align-items:center;margin:1.6em 0}
#envoy .fxContents ul,#envoy .fxTerms ul{padding:0;list-style:none}
#envoy .fxContents li,#envoy .fxTerms li{display:grid;grid-template-columns:2.7em auto 2em;align-items:center;gap:.65em;border-bottom:1px solid var(--line);padding:.45em 0}
#envoy .fxTerms li svg,#envoy .fxContents li svg{height:2.6em;width:2.6em}
#envoy .fxRewards canvas{height:3.8em;width:auto}
#envoy .fxRewards [data-recipient]{width:100%;grid-template-columns:4em 1fr auto 6em;text-align:left}
#envoy .fxRewards [data-recipient] span{text-align:right}
#envoy[data-market]:has(.fxDesk) #evNotice:not(:empty){top:.9em;bottom:auto;left:50%;right:auto;transform:translateX(-50%);z-index:6;max-width:min(62%,49em);width:max-content;box-shadow:0 0 1em #020710}
@container (max-height:540px) or (max-width:900px){
 #envoy .fxDesk{padding-block:max(6px,env(safe-area-inset-top)) max(6px,env(safe-area-inset-bottom));padding-inline:max(8px,env(safe-area-inset-left)) max(8px,env(safe-area-inset-right));--hero:7em}
 #envoy .fxHeader{gap:.65em;padding-bottom:.35em}
 #envoy .fxHeader .fxCrest{width:3.1em;height:3.1em}
 #envoy .fxHeader h1{font-size:2em}
 #envoy .fxHeader #evAccess{gap:.95em}
 #envoy .fxHeader #evExit{margin-left:0;padding-inline:.65em}
 #envoy .fxHeader small{letter-spacing:.02em;font-size:.85em}
 #envoy .fxLevel{width:15em}
 #envoy .fxDesk nav{padding-top:.36em}
 #envoy .fxDesk nav button{padding-inline:.85em}
 #envoy .fxTrade,#envoy .fxTasks,#envoy .fxDesk #evBoard{gap:.48em}
 #envoy .fxTrade>section,#envoy .fxTasks>section{padding:.56em;gap:.43em}
 #envoy .fxTypes button{font-size:.9em;padding-inline:.25em}
 #envoy .fxGrid{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:7.1em}
 #envoy .fxFocus .evActions button{padding:0 .4em;font:1em var(--label)}
 #envoy .fxTrade h2,#envoy .fxHold .cgRail strong{font-size:1.53em}
 #envoy .fxJob{grid-template-columns:4em 1fr auto;gap:.4em .7em;padding:.4em .65em;margin-top:.52em}
 #envoy .fxJob button{grid-column:2/4}
 #envoy .fxStep{margin-top:.4em;padding:.36em .55em}
 #envoy .fxStep i svg{height:2.12em}
 #envoy .fxRewards [data-recipient]{gap:.6em;padding:.88em .62em}
 #envoy .fxRewards .fxService{width:10em}
 #envoy .fxRewards .fxContents{margin:.5em 0}
 #envoy .fxContents li{padding:.25em 0}
 #envoy .fxTasks h2{font-size:1.8em}
}
@container (max-width:680px){
 #envoy .fxFocus .evActions{gap:.29em;padding-top:.34em}
 #envoy .fxFocus .evActions button{padding-inline:.1em;font-size:.95em}
 #envoy .fxFocus #sfOpen svg{display:none}
 #envoy .fxFocus .mkFacts{grid-template-columns:1fr 1fr}
 #envoy .fxFocus .sfNumbers{grid-template-columns:1fr}
 #envoy .fxFocus .sfNumbers .sfAmmo{grid-area:2/1;display:flex;justify-content:space-around}
 #envoy .fxFocus .mkLine h3{font-size:1.48em}
 #envoy .fxFocus .mkLine{padding:.45em}
 #envoy .fxHeader .evFunds{white-space:nowrap}
 #envoy .fxDesk nav{gap:.32em}
 #envoy .fxFocus .fxRail{gap:.16em .38em;flex-wrap:wrap}
 #envoy .fxFocus .fxRail small{white-space:nowrap}
 #envoy .fxGrid{grid-auto-rows:7em}
 #envoy .fxQuantity button{padding:0}
 #envoy .fxHold .cgGrid{--cell:max(25px,calc(100cqw / var(--cols)))}
 #envoy .fxTrade .fxStock .fxRail small{font-size:.87em}
 #envoy .fxHeader small,#envoy .fxHeader .evFunds span,#envoy .fxDesk nav>span>span{display:none}
 #envoy .fxHeader h1{font-size:1.65em}
 #envoy .fxLevel{width:13.5em}
 #envoy .fxGrid{grid-template-columns:repeat(2,minmax(0,1fr))}
 #envoy .fxDesk nav button{font-size:.98em;padding-inline:.53em}
 #envoy .fxHold .cgRail{align-items:start;flex-direction:column;gap:.2em}
 #envoy .fxTasks{grid-template-columns:1.3fr 1fr}
 #envoy .fxContents{grid-template-columns:1fr}
 #envoy .fxStep{grid-template-columns:auto 1fr 2.2em 1em;gap:.45em}
 #envoy .fxStep small{font-size:.86em}
 #envoy .fxContents>svg{display:none}
 #envoy .fxRewards canvas{display:none}
 #envoy .fxRewards [data-recipient]{grid-template-columns:1fr auto;gap:.2em;padding:.4em}
 #envoy .fxRewards [data-recipient] span{grid-column:1/3}
 #envoy .fxRewards [data-recipient] span small{display:inline;margin-left:.6em}
 #envoy .fxRewards .fxService{width:9.25em}
}
@container (max-height:400px) and (min-width:561px) {
 #envoy .fxDesk{--hero:5.65em}
 #envoy .fxFocus:has(.fxQuantity){--hero:3.7em}
 #envoy .fxFocus .mkLine{padding:.35em .5em}
 #envoy .fxFocus .mkLine small{margin-top:.08em}
 #envoy .fxFocus .mkFacts{padding:.42em}
}
@container (max-width:720px) {
 #envoy .fxFocus .evActions .evPrimary{display:flex;flex-direction:column;gap:.14em}
 #envoy .fxFocus .evActions .evPrimary span{border-left:0;padding-left:0;gap:.32em}
 #envoy .fxFocus .evActions .mkOwned{font-size:.94em;text-align:center}
 #envoy .fxQuantity{grid-template-columns:1.1fr 1fr 1.95fr 1fr 1.1fr}
}
@container (max-width:560px) or (aspect-ratio < 4/5) {
 #envoy .fxDesk{padding:1em .6em;--hero:7em}
 #envoy .fxHeader{display:grid;grid-template-columns:auto 1fr auto}
 #envoy .fxHeader #evAccess{grid-column:1/4;grid-row:2;margin:0;justify-content:space-between}
 #envoy .fxLevel{width:61%}
 #envoy .fxDesk nav{flex-wrap:wrap}
 #envoy .fxDesk nav button{padding-inline:.35em;flex:auto}
 #envoy .fxDesk nav>span{font-size:.9em}
 #envoy .fxTrade{grid-template-columns:1fr 1fr;grid-template-rows:minmax(0,1fr) minmax(0,.76fr)}
 #envoy .fxHold{grid-column:2;grid-row:1}
 #envoy .fxHold p{display:none}
 #envoy .fxTrade .fxFocus{grid-column:1/-1;display:grid;grid-template-columns:1fr minmax(9em,34%);grid-template-rows:auto minmax(0,1fr) auto}
 #envoy .fxFocus .fxRail{grid-column:1/-1}
 #envoy .fxFocus .fxRead{grid-row:2/4;grid-column:1}
 #envoy .fxFocus .evActions{flex-direction:column;grid-column:2;grid-row:2;justify-content:center;align-self:center}
 #envoy .fxFocus .evActions button{flex:none;width:100%}
 #envoy .fxFocus .evActions .mkOwned{flex:none}
 #envoy .fxQuantity{grid-column:2;grid-row:3;grid-template-columns:repeat(4,1fr)}
 #envoy .fxQuantity output{grid-row:1;grid-column:1/-1}
 #envoy .fxTasks,#envoy .fxTasks.fxRewards{grid-template-columns:1fr;grid-template-rows:1.18fr 1fr}
 #envoy .fxGrid{grid-template-columns:repeat(2,minmax(0,1fr))}
 #envoy .fxTypes button{min-height:26px}
 #envoy .fxStock .fxRail small{display:none}
 #envoy .fxDesk nav>span{margin:.2em auto}
}
`;
