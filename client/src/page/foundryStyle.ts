import { artAt } from '../platform/art.ts';

// Full-page command record on the same frame, title, alloy, actions and scales as the crew dossier.
export const foundryStyle = `
#panel.view-foundry{inset:0;width:100%;height:100%;justify-content:center;background:linear-gradient(#050d17d1,#07101bf0),url('${artAt('pause/hangar')}') center/cover}
#panel.view-foundry{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
#pause.fo{font-size:clamp(9.5px,min(1.28cqw,2.22cqh),32px);width:min(95%,87em);height:min(94%,46em);max-height:none;--g:1em;--gap:.77em;--film:5.1em}
#pause.fo header{height:3.65em;gap:1em}
#pause.fo header img{width:10.4em}
#pause.fo header .pPaused{font-size:.97em;letter-spacing:.035em;white-space:nowrap}
#pause.fo .pPaused:before{content:none}
#pause .foIdentity{color:var(--ice);text-transform:uppercase;font:1em var(--small);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pause .foIdentity span{color:var(--muted)}
#pause .foBody{display:flex;flex-direction:column;min-height:0;flex:1;gap:var(--gap);padding:var(--gap) var(--g) var(--g)}
#pause .foBody h1{color:var(--text);font:2.5em/1.08 var(--title);margin:0;letter-spacing:.016em}
#pause .foGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));flex:1;min-height:0;gap:var(--gap)}
#pause button.foCard{display:grid;grid-template-rows:minmax(0,1fr) auto 19% auto auto;justify-content:stretch;align-items:stretch;
 position:relative;overflow:hidden;isolation:isolate;border-color:var(--edge);box-shadow:var(--raised);background:var(--plate);color:var(--text)}
#pause button.foCard:is(:hover,:focus-visible),#panel[data-pad] #pause button.foCard:focus{border-color:var(--ice);filter:brightness(1.09)}
#pause .foBanner,#pause .foFlag{display:flex;align-items:center;justify-content:center;flex-direction:column;isolation:isolate;
 position:relative;overflow:hidden;box-shadow:inset 0 .21em var(--trim);background:linear-gradient(135deg,#020a1666,#0a1323cc),var(--trim)}
#pause :is(.foBanner,.foFlag):before{content:'';position:absolute;inset:.2em 0 auto;height:73%;z-index:-1;background:url('${artAt('pause/panoramas')}') var(--sky)/400% 400%;
 image-rendering:pixelated;opacity:.7;mask-image:linear-gradient(#000,transparent)}
#pause :is(.foBanner,.foFlag):after{content:'';position:absolute;inset:0;z-index:-1;
 background:var(--rings),var(--grain),linear-gradient(transparent 55%,#05101ce6);pointer-events:none}
#pause .foOrigin{align-self:center;z-index:1;font:.94em/1.2 var(--small);padding:.22em .64em;background:#07101dbd;letter-spacing:.065em}
#pause .foCrest{display:block;flex:none;aspect-ratio:1;filter:drop-shadow(0 .24em .2em #02070fab)}
#pause .foCrest svg{display:block;width:100%;height:100%;image-rendering:pixelated}
#pause .foBanner .foCrest{height:73%;margin-top:.1em}
#pause .foName{display:grid;justify-items:center;gap:.24em;background:linear-gradient(#091421,#121f2d);padding:.3em 0 .56em}
#pause .foName strong{font:2.42em/.95 var(--title);letter-spacing:.02em}
#pause .foName span{font:.93em/1 Space;letter-spacing:.19em;color:var(--grade)}
#pause .foBay{display:grid;place-items:center;overflow:hidden;background-color:var(--hard)}
#pause .foGun{width:78%;height:88%;display:grid;place-items:center;background:center/contain no-repeat;filter:drop-shadow(0 .42em .18em #050913bb);image-rendering:pixelated}
#pause .foTip{display:flex;flex-direction:column;align-items:center;gap:.33em;padding:.62em .6em}
#pause .foTip b{font:1.44em/1.05 var(--title);color:var(--gold);letter-spacing:.04em}
#pause .foTip>span{min-height:2.44em;font:1.02em/1.22 Space;color:#d2dfe8;text-transform:none;text-wrap:balance}
#pause.fo .foCard .foAction{display:flex;justify-content:center;align-items:center;padding:0 .42em;margin:0 .68em .68em;border-style:solid;border-width:1px;font-size:1.015em}
#pause .foAction svg{width:1.22em;height:1.22em}
#pause.fo footer{flex:none;display:flex;align-items:center;justify-content:space-between;gap:var(--gap);padding:.63em var(--g);border-top:1px solid #4a6176;background:var(--grain),#0a1522;min-height:3.7em}
#pause.fo footer .foBack,#pause .foFilm button{padding:0 1.05em;background:var(--plate);border-color:var(--edge);box-shadow:var(--raised);font:1.03em Space;min-height:2.8em;gap:.6em;white-space:nowrap}
#pause.fo footer .foAction{font-size:1.1em;min-height:2.63em;min-width:13em}
#pause.fo footer .foAction span{font:1.45em/1 Space}
#pause .foWarning,#pause .foWarn{display:flex;align-items:center;gap:.64em;color:var(--gold)}
#pause .foHint{font:1.05em/1.24 Space;color:#c8d6e2}
#pause.fo .sfTop{min-height:4.2em;padding-inline:var(--g);z-index:3;flex:none}
#pause.fo #foTitle{font-size:2.2em}
#pause.fo #foTitle .foCrest{height:1.58em}
#pause.fo #foClose{font-size:1em;min-height:2.63em}
#pause.fo .pTab{font-size:1.52em}
#pause.fo nav{height:auto}
#pause .foBrief{display:grid;grid-template-columns:minmax(0,1.49fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr);flex:1;gap:var(--gap);min-height:0;padding:var(--gap) var(--g)}
#pause .foStage{display:grid;grid-template-rows:minmax(0,1fr) var(--film);gap:.52em;min-height:0}
#pause .foFilm{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;
 background:var(--grain),radial-gradient(ellipse at center,#314b5f,#050d19 86%);border:1px solid #4b6176;box-shadow:var(--socket)}
#pause .foFilm>.foCrest{height:42%;opacity:.18}
#pause .foFilm canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
#pause .foFilm button{position:absolute;bottom:.55em;left:.6em;font-size:.95em;min-height:2.66em;background:#081323e8;border-color:#65849a}
#pause .foFilm [data-fo=sound]{left:auto;right:.6em}
#pause .foFilm [aria-pressed=true]{color:var(--ice);border-color:var(--ice)}
#pause .foFilm button i{height:.85em;width:.64em;border-inline:.2em solid currentColor}
#pause .foFilm [aria-label^=Play] i{height:0;width:0;border:.43em solid transparent;border-right:none;border-left:.68em solid currentColor}
#pause .foRack,#pause .foSwitch{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.4em}
#pause .foSwitch{grid-template-columns:repeat(2,minmax(0,1fr))}
#pause .foRack button,#pause .foSwitch button{border-color:var(--edge);box-shadow:var(--raised);background:var(--plate);font:1em Space;flex-direction:column}
#pause .foRack button span{width:95%;height:61%;background:center/contain no-repeat;image-rendering:pixelated}
#pause .foSwitch button{min-height:2.55em}
#pause :is(.foRack,.foSwitch) button[aria-pressed=true]{border-color:var(--gold);color:var(--gold);background:linear-gradient(130deg,#513c29,#201d1c);box-shadow:inset 0 -.18em var(--gold)}
#pause :is(.foRack,.foSwitch) button[aria-pressed=true]:before{content:'';position:absolute;top:0;left:0;border:.46em solid transparent;border-top-color:var(--gold);border-left-color:var(--gold)}
#pause .foCopy{display:flex;flex-direction:column;justify-content:safe center;gap:1.03em;min-height:0;overflow:auto;overscroll-behavior:contain;padding:1.32em}
#pause .foCopy>*{flex:none}
#pause .foCopy small{font:.93em/1.2 var(--small);letter-spacing:.042em;color:var(--grade);text-transform:uppercase}
#pause .foCopy p{font:1.14em/1.38 Space;color:#d8e3eb}
#pause .foCopy h2{font-size:2.44em;white-space:normal;overflow-wrap:anywhere}
#pause .foKind{display:flex;align-items:center;justify-content:space-between;gap:.5em}
#pause .foKind small{text-align:right}
#pause .foKind h2{color:var(--gold)}
#pause .foReadings .sfMeters{padding:.1em 0;column-gap:1.22em;row-gap:1.05em}
#pause .foReadings .sfReading small{font:.87em/1.12 var(--small);letter-spacing:0;color:var(--muted)}
#pause .foReadings .sfReading b{font:1em var(--small)}
#pause .foCopy .sfIntrinsic h3{font-size:1.63em}
#pause .foCopy .sfIntrinsic p{font-size:1.035em}
#pause .foLore{grid-template-columns:39% minmax(0,1fr)}
#pause .foLore .foCopy{padding:1.85em 2.35em}
#pause .foLore .pLine h3{color:var(--gold);font-size:1.72em}
#pause .foFlag{gap:1.32em;padding:0 1.4em;border:1px solid;border-color:var(--edge)}
#pause .foFlag:before{height:44%;opacity:.88}
#pause .foFlag .foCrest{height:47%}
#pause.fo blockquote{font:1.94em/1.09 var(--title);letter-spacing:.02em;color:var(--gold);text-align:center;text-wrap:balance;text-transform:uppercase;margin:0}
#pause .foContact,#pause .foIssued,#pause .foKeel,#pause .foIssue{display:flex;align-items:center;gap:.8em;box-shadow:var(--socket);background:#091524b3;padding:.84em 1em}
#pause :is(.foContact,.foIssued) strong{font:1.22em Space;margin-left:auto}
#pause :is(.foContact,.foIssued) span{color:var(--muted)}
#pause .foKeel{justify-content:space-between;background:var(--plate);box-shadow:var(--raised);border:1px solid;border-color:var(--edge)}
#pause .foKeel strong{font:2em/1 var(--title);text-transform:uppercase;overflow-wrap:anywhere}
#pause .foKeel small{font:.95em/1.3 var(--small);color:var(--gold);text-transform:uppercase;white-space:nowrap}
#pause .foShip .foCopy{gap:1.25em}
#pause .foShip .foCopy h2{font-size:2.24em}
#pause.fo .foShip blockquote{text-align:left;font-size:1.6em}
#pause .foIssue{gap:1.12em;border-left:.24em solid var(--trim)}
#pause .foIssue canvas{height:6em}
#pause .foIssue b{display:block;font:1.85em/1.05 var(--title);text-transform:uppercase;margin:.18em 0}
#pause .foIssue span{font:1em var(--small);color:var(--muted)}
#pause .foShip .foWarn{color:var(--gold);border-top:1px solid #66809088;padding-top:.82em;overflow-wrap:anywhere}
#pause.foReview footer{flex-direction:row-reverse}
#pause .foUnavailable{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:1em}
#pause.fo[data-reduced-motion] *{transition:none;animation:none}

@media (max-height:450px) and (orientation:landscape),(max-aspect-ratio:1/1){
 #pause.fo{--g:.72em;--gap:.6em;--film:4.65em;width:97%;height:96%}
 #pause.fo .sfTop{min-height:3.65em}
 #pause.fo .pTab{height:2em}
 #pause.fo footer{padding-block:.45em;min-height:3.42em}
 #pause.fo .foCopy{padding:.82em;gap:.7em}
 #pause.fo .foCopy .sfIntrinsic{padding:.68em}
 #pause.fo .foCopy h2{font-size:2.08em}
 #pause.fo .foReadings .sfMeters{row-gap:.64em;column-gap:.93em}
 #pause.fo .foIssue{padding:.55em .8em}
 #pause.fo .foIssue canvas{height:5.25em}
 #pause.fo .foContact,#pause.fo .foIssued{padding:.62em .8em}
}
@media (max-width:760px) and (orientation:landscape),(max-height:360px) and (orientation:landscape){
 #pause.fo{font-size:clamp(8px,min(1.45cqw,2.57cqh),9.5px);--gap:.5em;--film:4.5em}
 #pause.fo .foBrief:not(.foLore){grid-template-columns:minmax(0,1.32fr) minmax(0,1fr)}
 #pause.fo .foCopy{padding:.68em;gap:.52em}
 #pause.fo .foReadings .sfMeters{row-gap:.48em;column-gap:.8em}
 #pause.fo .foCopy h2{font-size:1.85em}
 #pause.fo .foCopy .sfIntrinsic p{line-height:1.22}
 #pause.fo .foIssue canvas{height:4.8em}
 #pause.fo .foTip{padding:.46em .4em}
 #pause.fo .foName strong{font-size:2.16em}
 #pause.fo .sfWing{display:none}
}
@media (max-aspect-ratio:1/1){
 #stage:has(#panel.view-foundry:not([hidden])){width:100vw;height:100vh;height:100dvh}
 #pause.fo{font-size:clamp(9px,min(2.85cqw,1.65cqh),20px);width:min(96%,52em);height:min(97%,78em);--film:4.65em}
 #pause.fo .sfWing,#pause.fo .foIdentity{display:none}
 #pause.fo header{padding-inline:var(--g);justify-content:space-between}
 #pause.fo header img{width:9em}
 #pause.fo .foBody h1{font-size:2.3em}
 #pause.fo .foGrid{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
 #pause.fo .foCard{grid-template-rows:minmax(0,1fr) auto 17% auto auto}
 #pause.fo .foName strong{font-size:2.18em}
 #pause.fo .foName{padding:.2em 0 .44em}
 #pause.fo .foTip{gap:.25em;padding:.52em .46em}
 #pause.fo .foTip span{font-size:1.02em}
 #pause.fo .foCard .foAction{margin:0 .5em .5em}
 #pause.fo .foBrief{grid-template-columns:100%;grid-template-rows:minmax(0,1fr) minmax(0,1fr)}
 #pause.fo .foRange{grid-template-rows:minmax(0,1fr) minmax(0,1.17fr)}
 #pause.fo .foLore{grid-template-rows:minmax(0,.74fr) minmax(0,1fr)}
 #pause.fo .foBanner .foCrest{max-height:70%}
 #pause.fo #foTitle{font-size:1.9em}
 #pause.fo .pTab{font-size:1.4em;height:2.42em}
 #pause.fo #foClose,#pause.fo .foFilm button,#pause.fo .foSwitch button{min-height:3em}
 #pause.fo .foWarning{font:1em/1.22 Space}
 #pause.fo footer .foAction{min-width:12em;min-height:2.92em}
 #pause.fo .foHint{font-size:1em;text-wrap:balance}
 #pause.fo .foCopy{padding:.96em;gap:.82em}
 #pause.fo .foKeel{gap:.52em;padding:.63em}
 #pause.fo .foKeel strong{font-size:1.78em}
}
@media (max-aspect-ratio:1/1) and (min-aspect-ratio:53/100){
 #pause.fo .foCopy{gap:.57em;padding:.72em}
 #pause.fo .foTip{padding:.34em .42em}
 #pause.fo .foCard .foAction{margin-bottom:.42em}
 #pause.fo .foCopy .sfIntrinsic p{line-height:1.26}
 #pause.fo .foCopy h2{font-size:1.9em}
 #pause.fo .foReadings .sfMeters{row-gap:.52em}
}

@media (max-aspect-ratio:52/100){
 #pause.fo .foCopy{padding:1.05em;gap:1.05em}
 #pause.fo .foCopy p{font-size:1.25em}
 #pause.fo .foCopy .sfIntrinsic p{font-size:1.16em}
 #pause.fo .foReadings .sfMeters{font-size:1.1em;row-gap:.95em}
 #pause.fo .foTip>span{font-size:1.115em}
 #pause.fo .foCard .foAction{min-height:3.1em}
 #pause.fo footer .foAction,#pause.fo footer .foBack,#pause.fo .foSwitch button,#pause.fo .foFilm button,#pause.fo #foClose{min-height:3.42em}
 #pause.fo .sfTop{min-height:4.42em}
 #pause.fo .pTab{height:2.78em}
}
`;
