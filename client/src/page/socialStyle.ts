import { inspectionStyle } from './inspectionStyle.ts';
import { kit } from '../platform/kitSurface.ts';

// The same glyph, sky, type, title bar and raised controls as Commander.
export const socialStyle = `
#pause .pHerald .pLocation{max-width:24%;overflow:hidden;white-space:nowrap}
#pause #pauseView2:not([hidden]){display:grid}
#pause #pauseView2{grid-template-columns:repeat(3,minmax(0,1fr));gap:1.12em}
@media(max-width:900px) and (max-aspect-ratio:1/1){#pause .pHerald .pLocation{display:none}}
#pause .soColumn{display:flex;flex-direction:column;min-height:0;gap:.7em}
#pause #unionOpen{min-height:max(42px,2.6em)}
#pause .soHeading{display:contents}
#pause .soHeading .pLine{min-height:2em}
#pause .soHeading h3{font-size:1.86em}
#pause .soHeading .pLine>span{font:.91em var(--small);color:var(--muted);text-transform:uppercase;letter-spacing:.035em}
#pause #soCard .sfWing{display:none}
#pause .soList{flex:1;min-height:0;display:flex;flex-direction:column;position:relative;gap:.4em;overflow:auto;overscroll-behavior:contain;padding:.51em;box-shadow:var(--socket);border:1px solid var(--edge);background:var(--grain),linear-gradient(165deg,#102033,#070f1c)}
#pause .soAdd:not([hidden]){display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.4em}
#pause .soAdd input{min-width:0;min-height:max(42px,2.9em);padding:0 .8em;border:1px solid var(--edge);background:#091420;color:var(--text);box-shadow:var(--socket);font:max(16px,1.02em) Space}
#pause .soAdd input::placeholder{font:inherit;color:#8ea4b8}
#pause .soAdd button{min-height:max(42px,2.9em);padding:0 1em;background:var(--plate);border-color:#607b8c;box-shadow:var(--raised);font:1.02em Space;text-transform:none}
#pause .soAdd .soStatus{grid-column:1/-1;margin:0;font:.95em/1.35 Space;color:var(--gold)}
#pause .soAdd .soStatus:empty{display:none}
#pause #pauseTab2[data-waits]:after{content:'';flex:none;width:.5em;height:.5em;margin-left:.2em;transform:rotate(45deg);background:var(--gold);box-shadow:0 0 .45em #ffc56a99}
#pause .soLocation,#pause .soWhere{display:flex;align-items:center;gap:.64em;color:var(--ice);padding:.76em .94em;box-shadow:var(--raised);background:var(--plate);border:1px solid var(--edge)}
#pause .soLocation .pSymbol,#pause .soWhere .pSymbol{height:1.08em;flex:none}
#pause .soLocation b,#pause .soWhere b{font:1.02em Space;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pause .soLocation small,#pause .soWhere span{margin-left:auto;font:.8em var(--small);color:var(--muted);letter-spacing:.055em;white-space:nowrap;text-transform:uppercase}
#pause .soBanner{position:relative;isolation:isolate;display:flex;align-items:center;justify-content:flex-start;flex:none;gap:.34em;overflow:hidden;height:3.7em;text-transform:none;width:100%;padding:0 .9em 0 4.02em;border:1px solid #536477;box-shadow:inset 0 1px #ffffff20,0 .16em .16em #02071399;background:#071121;text-align:left}
#pause .soBanner .pFabric i{height:100%;right:0;mask-image:linear-gradient(90deg,transparent,#000 32%)}
#pause .soBanner .pFabric:before{opacity:.24;mask-image:linear-gradient(90deg,#000 25%,transparent 84%)}
#pause .soBanner .pFabric:after{background:linear-gradient(90deg,#06101d80,#060e1ca8 26%,#050e1e66 52%,transparent 75%);box-shadow:inset 0 1px #ffffff2b,inset 0 -.16em #02071764}
#pause .soBanner .pFabric b{left:.39em;top:9%;height:82%}
#pause .soBanner .soIdentity{flex:0 1 auto;max-width:67%;margin-right:.48em;display:flex;flex-direction:column;gap:.14em;min-width:0;text-shadow:0 .09em .16em #02050c,0 0 .4em #02050c}
#pause .soBanner .soIdentity strong,#pause .soBanner .soIdentity small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#pause .soIdentity strong{font:1.21em/1.2 Space,sans-serif;color:#fffbf2;letter-spacing:.015em}
#pause .soBanner .soIdentity small{font:.8em/1.22 var(--small);letter-spacing:.045em;color:#c8d7e2;text-transform:uppercase}
#pause .soBanner .soPresence{height:.51em;width:.51em;flex:none;transform:rotate(45deg);background:var(--ice);box-shadow:0 0 0 .14em #071723,0 0 .45em #3affa88c}
#pause .soBanner.soOwn{border-color:#d6ad6d}
#pause .soBanner .soMe{background:#181712d9;text-transform:uppercase;color:var(--gold);font:.84em var(--small);padding:.25em .45em;border:1px solid #c79755}
#pause .soBanner.soOffline{filter:grayscale(1);border-color:#495364}
#pause .soOffline .pFabric{opacity:.48}
#pause .soOffline .soIdentity strong,#pause .soOffline .soIdentity small{color:#a7afb9}
#pause .soBanner .soMe{line-height:1.1}
#pause .soBanner.soWaits{border-color:var(--gold)}
#pause .soBanner.soWaits .soIdentity small{color:var(--gold)}
#pause .soList .soWaits .soIdentity{max-width:100%;margin-right:0}
#pause .soOffline .soPresence{background:#101520;border:1px solid #aeb6c1;box-shadow:0 0 0 .14em #0b1523}
#pause .soEmpty,#pause .soDeferred{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:.86em;min-height:11em;min-width:0;padding:1.25em;text-align:center;overflow:hidden;position:relative;margin:auto}
#pause .soEmpty .pSymbol{height:2.5em;color:#6c8498}
#pause .soEmpty p,#pause .soDeferred p{margin:0;max-width:15em;color:#a7bacd;font:1em/1.5 Space}
#pause .soDeferred{width:100%;background:radial-gradient(ellipse at 50% 40%,#25455f40,transparent 65%)}
#pause .soDeferred>div{color:#698498;width:6.45em;aspect-ratio:1;display:grid;place-items:center;position:relative;margin-bottom:1.02em}
#pause .soDeferred .crest{width:74%;height:auto;color:inherit;filter:drop-shadow(0 .2em .2em #020911)}
#pause .soDeferred>div:before,#pause .soDeferred>div:after{position:absolute;content:'';inset:0;border:1px solid #54708888;transform:rotate(45deg)}
#pause .soDeferred>div:after{inset:.37em;border-color:#59789150}
#pause .soDeferred h3{font:1.56em var(--title);color:#bccbd6;letter-spacing:.08em}
#pause #soCard{width:min(94vw,31em);max-height:92dvh;overflow-y:auto}
${inspectionStyle}
#pause #soCard:has(.soShowcase){width:min(94vw,53em);max-height:96dvh}
#pause #soBody:has(.soShowcase){gap:.45em;padding:.48em .6em}
#pause #soBody:has(.soShowcase) .soHero{min-height:4.8em;padding-left:5.4em}
#pause #soBody:has(.soShowcase) .soWhere{margin-top:-.45em;padding:.42em .85em}
#pause #soBody:has(.soShowcase) .soButtons{order:3}
#pause #soBody:has(.soShowcase) .soButtons button{padding:.56em .9em;min-height:max(40px,2.95em)}
#pause #soBody:has(.soShowcase) .soRecord{display:flex;gap:.35em 1em;flex-wrap:wrap;padding:.55em .85em;align-items:center}
#pause #soBody:has(.soShowcase) .soRecord.soService{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-flow:column;grid-template-rows:auto auto auto;gap:.21em 1.1em}
@media(max-height:530px){
 #pause #soBody:has(.soShowcase) .soHero{min-height:4.35em}
 #pause #soBody:has(.soShowcase) .soStage{height:33dvh}
}
#pause .soBoard,#pause .soComposer,#pause .soNotice,#pause .soRecord{display:grid;grid-template-columns:minmax(0,1fr);gap:.38em}
#pause .soBoard{gap:.72em}
#pause .soBoard button{display:block;min-width:0;min-height:max(44px,3em);background:var(--plate);box-shadow:var(--raised);border:1px solid #607b8c;font:1.05em Space;text-transform:none;overflow-wrap:anywhere}
#pause .soBoard button[data-notice=post],#pause .soNotice button[data-notice]{color:var(--ice);border-color:#417f82}
#pause .soBoard button[data-player]{color:var(--gold)}
#pause .soBoard button:is(:hover,:focus-visible){border-color:var(--gold)}
#pause .soBoard p{font:1em/1.36 Space;color:var(--muted);margin:.15em .4em}
#pause .soNotice,#pause .soRecord{padding:.68em;box-shadow:var(--socket);border:1px solid var(--edge);background:#091420}
#pause .soNotice small,#pause .soRecord span{font:.96em/1.35 var(--reading);color:var(--text)}
#pause .soRecord b,#pause .soBoard strong{font:1.05em/1.25 Space;color:var(--gold)}
#pause #soTitle .pSymbol{height:.88em;color:var(--gold)}
#pause #soBody{padding:.8em;display:flex;flex-direction:column;gap:.68em;background:var(--grain),linear-gradient(115deg,#1d2f40,#0b1726)}
#pause .soBanner.soHero{min-height:6.75em;height:auto;padding:.42em .85em .42em 6.4em;border-color:#8295a5}
#pause .soBanner.soHero .pFabric i{height:min(100%,18cqw);top:50%;transform:translateY(-50%);mask-image:linear-gradient(90deg,transparent 20%,#000 54%),linear-gradient(0deg,transparent,#000 10% 90%,transparent);mask-composite:intersect}
#pause .soHero .soPresence{order:-1;margin-right:.39em}
#pause .soHero .soIdentity strong{font-size:1.64em;overflow-wrap:anywhere;white-space:normal;line-height:1.15;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
#pause .soHero .soIdentity :is(sg-pilot,sg-call){display:inline;white-space:normal}
#pause .soHero .soIdentity sg-pilot>svg{display:inline-block;margin-left:.13em;vertical-align:.5em}
#pause .soHero .soIdentity small{font-size:.96em;color:var(--gold)}
#pause .soBanner.soCompany{--company:${kit.company};border-color:var(--company);filter:none}
#pause .soCompany.soOffline .pFabric{filter:grayscale(1)}
#pause .soCompany .soIdentity strong{color:var(--company)}
#pause .soCompany .soMe{flex:none;color:var(--company);border-color:currentColor;background:#082516e6}
#pause .soCompany:not(.soOffline) .soPresence{background:var(--company)}
#pause .soWhere{margin-top:-.68em;background:#091423;box-shadow:var(--socket);border-top:none}
#pause .soButtons{display:grid;gap:.46em}
#pause .soButtons button{display:flex;align-items:center;gap:.9em;padding:.84em 1.1em;min-height:max(42px,3.6em);background:var(--plate);border-color:#607b8c;box-shadow:var(--raised);justify-content:flex-start}
#pause .soButtons button b{font:1.08em Space;letter-spacing:.012em;text-transform:none}
#pause .soButtons button .pSymbol{height:1.26em;color:var(--ice)}
#pause .soButtons [data-profile] svg{width:1.45em;flex:none;color:var(--ice)}
#pause .soButtons [data-profile][aria-expanded=true] i:last-child{transform:rotate(-135deg)}
#pause .soButtons [data-social-action=leave]{color:var(--gold);border-color:#ac754c}
#pause #soBody .soRecord span{overflow-wrap:anywhere}
#pause .soButtons button i:last-child{margin-left:auto;width:.55em;aspect-ratio:1;border:solid var(--ice);border-width:2px 2px 0 0;transform:rotate(45deg)}
#pause .soButtons button:disabled{opacity:1;background:#091420ba;border-color:#35485a;box-shadow:var(--socket);color:#9aaec1}
#pause .soButtons button:disabled .pSymbol{color:#7e94a7}
#pause #soCard .soButtons small{margin-left:auto;letter-spacing:.02em;font:.8em var(--small);color:#bdcedb}
#pause .soMore{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.46em}
#pause .soMore button{min-height:max(42px,2.9em);padding:.4em .6em;background:#091420ba;border-color:#45596b;box-shadow:var(--socket)}
#pause .soMore button b{font:.98em Space;color:#c3d1dd;text-transform:none}
#pause .soMore button:only-child{grid-column:1/-1}
#pause #soBody .soStatus{font:1.05em/1.38 Space;margin:.12em .28em .24em;color:var(--gold)}
@media(hover:hover){
 #pause button.soBanner:hover,#pause .soButtons button:enabled:hover,#pause .soMore button:enabled:hover{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}
}
@media(max-height:555px) and (min-width:601px){
 #pause #pauseView2{gap:.82em}
 #pause .soColumn{gap:.45em}
 #pause .soLocation{padding:.52em .7em}
 #pause .soList{gap:.38em;padding:.38em}
 #pause .soList .soBanner{height:4em;padding-left:4.1em}
 #pause #soBody{padding:.54em;gap:.46em}
 #pause .soWhere{margin-top:-.46em;padding:.46em .85em}
 #pause .soButtons button{min-height:3.1em;padding:.55em .94em}
 #pause .soBanner.soHero{min-height:5.4em;padding-left:5.6em}
}
@media(min-width:740px) and (min-aspect-ratio:4/5) and (max-aspect-ratio:1/1){
 #pause #pauseView2{font-size:.81em;gap:.76em}
}
@media(max-width:600px),(max-aspect-ratio:4/5),(max-width:739px) and (max-aspect-ratio:1/1){
 #pause #pauseView2{grid-template-columns:minmax(0,1fr);grid-template-rows:repeat(3,max-content);align-content:start;gap:1.18em;overflow-y:auto}
 #pause .soList{flex:none;overflow:visible}
 #pause .soColumn{gap:.48em;min-height:max-content}
 #pause .soHeading h3{font-size:1.65em}
 #pause .soLocation{padding:.6em .87em}
 #pause .soList .soBanner{height:4.25em;padding-left:4.5em}
 #pause .soList .soBanner .pFabric i{height:100%;right:0;mask-image:linear-gradient(90deg,transparent,#000 34%)}
 #pause .soList .soBanner .pFabric:before{display:block;opacity:.22}
 #pause .soDeferred{min-height:12em;gap:.54em}
 #pause .soDeferred>div{width:4.3em;margin-bottom:.55em}
 #pause .soButtons button{gap:.64em;padding:.85em .76em}
}
@media(max-width:375px){
 #pause #soCard .soButtons button{gap:.48em}
 #pause #soCard .soButtons small{font-size:.76em}
 #pause #soCard .soButtons button b{font-size:.99em}
}
`;
