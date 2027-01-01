import { panelInk } from './panelInk.ts';
import { starfarerStyle } from './starfarerStyle.ts';

/** A counter's plain button, and its row of actions with the teal one: the Unionmaster's as well as the envoys'. */
export const counterButton = `min-height:0;text-transform:none;display:inline-flex;align-items:center;justify-content:center;gap:.68em;position:relative;appearance:none;padding:0;letter-spacing:.03em;
 font:inherit;color:var(--text);cursor:pointer;border:1px solid #53677c;background:#132437;text-shadow:none;border-radius:0;box-shadow:none;touch-action:manipulation`;
export const counterActions = `#envoy .evActions{display:flex;flex-wrap:wrap;align-items:center;gap:.8em;min-height:3.5em;justify-content:space-between}
#envoy .evActions p{font-size:1.04em;color:#a8bdc9}
#envoy .evLoading{font-size:1.25em;line-height:1.4;color:#d0dde3;padding:.77em 0 1.44em}
#envoy .evActions .evWarning{flex:1 1 10em}
#envoy .evActions .evWarning,#envoy .evProblem{color:var(--gold);font-size:1.12em}
#envoy .evActions button,#envoy .cnMastery button,#envoy .evConfirm button,#envoy #evRetry{white-space:nowrap;font:1.12em var(--small);text-transform:uppercase;min-height:3.15em;padding:0 1.3em;letter-spacing:.04em;box-shadow:var(--raised);flex:none}
#envoy button.evPrimary,#envoy .evConfirm button[data-pay]{background:linear-gradient(164deg,#215653,#143c3b);border-color:#62bdb1;color:#a0f8e3}
#envoy .evPrimary span{display:flex;align-items:center;gap:.58em;border-left:1px solid #56958e;padding-left:1em;margin-left:.55em;color:var(--gold)}`;

export const envoyStyle = `
#envoy{
 ${panelInk}
 display:grid;grid-template-columns:47% 53%;grid-template-rows:100%;position:absolute;inset:0;isolation:isolate;z-index:9;overflow:hidden;container-type:size;
 text-align:left;font:clamp(10px,min(1.31vw,1.85dvh),32px)/1.25 Space,sans-serif;letter-spacing:0;
 color:var(--text);background:linear-gradient(90deg,#0309121c,transparent 26%,#050e1b3d 45%,#030915b0);
 touch-action:manipulation;user-select:none;-webkit-user-select:none;cursor:default;pointer-events:auto;
}
#envoy,#envoy *{box-sizing:border-box}
#envoy *{min-width:0;scrollbar-width:thin;scrollbar-color:#526c84 var(--hard)}
#envoy :is(button,b,strong,h1,h2,h3,p){margin:0;font-weight:400;font-style:normal}
#envoy p{font-size:1em}
#envoy :is(h1,h2,h3){font-family:var(--title);text-transform:uppercase;line-height:1;letter-spacing:.025em}
#envoy button{${counterButton}}
#envoy button:disabled{cursor:default;opacity:.52}
#envoy button:enabled:hover{border-color:var(--gold);filter:brightness(1.12)}
#envoy button:enabled:active{filter:brightness(1.25)}
#envoy button:focus-visible{outline:2px solid #fff1bd;outline-offset:3px}
#envoy button svg,#envoy .evPlace svg,#envoy .evRail svg,#envoy #evAccess svg{width:1.34em;height:1.34em;flex:none}
#envoy :is(img,canvas,svg image){image-rendering:pixelated;pointer-events:none}
#envoy canvas{display:block;position:static;inset:auto}
#envoy .evScene,#envoy .evDesk{font-size:clamp(8.7px,min(1.33cqw,1.8cqh),32px);position:relative}
#envoy .evScene{background:linear-gradient(#040a1699,transparent 17%,transparent 46%,#03091451 57%,#050b15df 78%,#060c16f5 100%)}
#envoy .evPlace,#envoy .evLabel,#envoy .evDetail small,#envoy .evTraits small,#envoy #evAccess{
 font:1em/1.3 var(--label);letter-spacing:.04em;display:flex;align-items:center;gap:.72em;color:var(--light)}
#envoy .evPlace{position:absolute;top:max(2.3em,env(safe-area-inset-top));left:max(8%,env(safe-area-inset-left));color:#fff8eb;text-shadow:0 2px 4px black;font-size:1.06em}
#envoy .evPlace svg{color:var(--light)}
#envoy .evPlace i{height:.75em;width:1px;transform:skew(-28deg);background:#f1f0da99}
#envoy .evSpeaker{position:absolute;left:max(8%,env(safe-area-inset-left));right:8%;bottom:max(8%,env(safe-area-inset-bottom));text-shadow:0 2px 3px #040813}
#envoy .evSpeaker .evLabel{font-size:1.13em;gap:1em;letter-spacing:.2em}
#envoy .evSpeaker .evLabel i{width:2.7em;height:.29em;background:var(--light);box-shadow:0 0 1.4em var(--trim);transform:skew(-25deg)}
#envoy .evSpeaker h1{font-size:4.95em;margin:.12em 0 .22em;letter-spacing:.02em}
#envoy #evTalk{display:flex;width:100%;min-height:max(44px,3.8em);justify-content:space-between;text-align:left;font:1.3em/1.35 Space,sans-serif;letter-spacing:0;color:var(--text);
 padding:.7em .8em;background:linear-gradient(105deg,#0e1c2bfa,#08101bf5 72%,#101f2ee8);border:1px solid var(--line);
 --corner:.42em;clip-path:var(--cut);overflow-wrap:anywhere}
#envoy #evTalk:before{content:'';position:absolute;left:.48em;top:0;width:2.2em;height:.13em;background:var(--light)}
#envoy #evTalk:focus-visible{outline-offset:-3px}
#envoy[data-large-captions] #evTalk>span:first-child{font-size:1.18em}
#envoy #evTalk .evTurn{flex:none;display:flex;align-items:center;gap:.4em;border-left:1px solid var(--line);padding:.4em 0 .4em .85em;
 color:var(--ice);font:.8em var(--small)}
#envoy #evTalk svg{width:1em;height:1em}
#envoy #evExit{position:absolute;left:max(3.76%,env(safe-area-inset-left));top:calc(max(2.3em,env(safe-area-inset-top)) + 2.4em);min-height:2.7em;padding:0 1.12em;background:#07101bce;border-color:#bcd2e57a;font:1.03em var(--small);letter-spacing:.1em;text-transform:uppercase}
#envoy #evExit svg{width:1.05em}
#envoy .evDesk{
 border-left:1px solid #a9bec961;box-shadow:-1.4em 0 4em #0209135c;
 background:radial-gradient(ellipse at 88% -8%,color-mix(in srgb,var(--trim) 36%,transparent),transparent 51%),linear-gradient(153deg,#0c1926fa,#08121df2 78%,#0e1f2af7);
 padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) 0;
 display:flex;overflow:auto;overscroll-behavior:contain}
#envoy .evInner{flex:none;width:min(100%,59em);margin:auto;padding:.95em 6.4% 1em}
#envoy .evBanner{position:relative;isolation:isolate;display:flex;align-items:center;gap:1.5em;padding:1em 7.35%;margin:0 -7.35%;border-block:1px solid #8da3b348;
 overflow:hidden;background:repeating-linear-gradient(110deg,#ffffff04 0 1px,transparent 1px 5px),linear-gradient(110deg,color-mix(in srgb,var(--trim) 65%,#040b13) -20%,#1a27334d)}
#envoy .evBanner:before,#envoy .evBanner:after{content:'';position:absolute;left:0;top:0;bottom:0;width:.29em;background:var(--light);box-shadow:0 0 1em var(--trim)}
#envoy .evBanner:after{inset:auto 0 0 auto;width:25%;height:.4em;box-shadow:none;background:repeating-linear-gradient(118deg,transparent 0 .33em,var(--light) .34em .58em);opacity:.65}
#envoy .evFlag{width:6.35em;flex:none;aspect-ratio:1;filter:drop-shadow(0 .25em .34em #02050eb5)}
#envoy .evFlag svg,#envoy .evGhost svg{width:100%;height:100%;display:block}
#envoy .evGhost{position:absolute;right:-2%;top:50%;width:36%;transform:translateY(-50%);opacity:.095;z-index:-1;filter:grayscale(1) brightness(1.7)}
#envoy .evOffice h2{font-size:3.1em;white-space:nowrap;margin:.12em 0}
#envoy .evOffice .evLabel{letter-spacing:.18em}
#envoy #evAccess{color:#e8e8e3;letter-spacing:.08em;font-size:.99em;gap:.3em}
#envoy #evAccess svg{color:var(--ice)}
#envoy .evManifest{display:flex;flex-wrap:wrap;align-items:center;gap:.46em .92em;padding:.74em 0;color:var(--muted);font:1.04em var(--label);letter-spacing:.02em}
#envoy .evManifest b{color:var(--text);font:1.14em var(--reading);letter-spacing:0}
#envoy .evManifest>div{display:flex;align-items:stretch;gap:.26em;width:21%;height:.84em}
#envoy .evManifest i{background:#233748;border:1px solid #4a6174;flex:1;transform:skew(-16deg)}
#envoy #evMember{gap:.46em;padding:0 .65em;min-height:2.7em;flex:none;color:var(--ice);border-color:#638997;text-transform:uppercase}
#envoy .evManifest:has(#evMember){padding-block:.26em}
#envoy .evManifest i.filled{background:var(--ice);border-color:var(--ice)}
#envoy .evFunds{display:flex;align-items:center;gap:.4em;margin-left:auto;white-space:nowrap;flex:none}
#envoy .evFunds svg{width:1.46em;height:1.46em}
#envoy .evFunds b{color:var(--gold)}
#envoy .evRail{display:flex;gap:1.2em;align-items:center;padding:.64em 0 .95em}
#envoy .evRail h3{font-size:1.72em;letter-spacing:.065em}
#envoy .evRail i{height:1px;flex:1;background:#476073}
#envoy .evRail div{color:var(--muted);display:flex;align-items:center;gap:.6em;font:1.03em var(--small);text-transform:uppercase}
#envoy .evRail time{color:var(--ice)}
#envoy .evCandidates .evRail{gap:.6em;flex-wrap:wrap;padding:.22em 0 .75em}
#envoy #evRefresh{font:1em var(--small);min-height:2.6em;padding:0 .88em;color:var(--ice)}
#envoy .evIssue{display:grid;gap:.25em;margin-top:.9em;padding-left:.7em;border-left:2px solid var(--light);color:var(--muted)}
#envoy .evIssue>div{display:flex;gap:.2em .92em;flex-wrap:wrap}
#envoy .evIssue span{overflow-wrap:anywhere}
#envoy .evConfirm .evIssue{margin-bottom:1.25em}
#envoy .evStrip{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.72em}
#envoy .evTile{position:relative;display:flex;flex-direction:column;gap:0;isolation:isolate;background:linear-gradient(#253846,#0f1c29);box-shadow:var(--raised);padding:.11em;border:1px solid #4c6378;min-height:0}
#envoy .evTile canvas{width:100%;height:auto;aspect-ratio:61/60}
#envoy .evTile b{display:block;max-width:100%;padding:.25em .2em .37em;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:1.12em/1.1 var(--title);text-transform:uppercase;letter-spacing:.045em}
#envoy .evTile[aria-pressed=true]{background:var(--gold);border-color:#ffd493;color:#111927;box-shadow:0 0 0 2px #070e17,0 0 0 3px #ffd493,0 .3em 1.6em #ffb7412e;outline:none}
#envoy .evPinMark{position:absolute;top:2px;right:2px;background:#08101ced;color:var(--gold);padding:.14em}
#envoy .evPinMark svg{display:block}
#envoy .evFile{margin:.94em 0 .8em;border-block:1px solid #536679;box-shadow:0 1px #0b141f,0 -1px #0b141f;padding:.88em 0 .91em}
#envoy .evName{display:flex;gap:1em;align-items:center}
#envoy .evName h3{font-size:2.42em;color:var(--gold);overflow-wrap:anywhere;letter-spacing:.025em}
#envoy .evName strong{font:1.28em Space,sans-serif;border-left:1px solid #4c6378;padding-left:.85em;overflow-wrap:anywhere}
#envoy .evName #sfOpen{margin-left:auto;font:1em var(--small);text-transform:uppercase;min-height:2.68em;padding:0 1em;letter-spacing:.08em}
#envoy .evQuote{color:#c8d5db;font-size:1.14em;line-height:1.3;margin:.5em 0 .95em}
#envoy .evDetail{display:grid;grid-template-columns:1.17fr 1fr 1fr 1fr;gap:.83em}
#envoy .evDetail small,#envoy .evTraits small{font-size:.9em;color:#93abbf;letter-spacing:.08em}
#envoy .evDetail b,#envoy .evTraits b{display:block;font-size:1.12em;overflow-wrap:anywhere;margin-top:.2em}
#envoy .evTraits{display:grid;grid-template-columns:1fr 1fr;gap:.6em;margin-top:.85em}
#envoy .evTraits>div{display:flex;align-items:center;gap:.94em;padding:.63em 1em;background:linear-gradient(100deg,#293e52ab,#1b2b3b75);border:1px solid #38506482;box-shadow:inset 0 1px #a2d4ee0a}
#envoy #sfCard .evIssue{margin:.65em 0 1em}
#envoy #sfCard .evIssue b{color:var(--text)}
#envoy #sfCard .sfTraits>h3:not(:first-child){margin-top:.5em}
#envoy #sfCard .sfTraits:has(.evIssue) ul{flex:none}
#envoy .evConfirm .evBalance{color:var(--ice);margin-top:.7em}
#envoy .evTraits svg{width:1.74em;height:1.74em;flex:none;color:var(--light)}
${counterActions}
#envoy #evPin[aria-pressed=true]{color:var(--gold);border-color:var(--gold)}
#envoy .evConfirm{margin:auto;position:fixed;inset:0;width:min(90vw,31em);border:1px solid #7e96a9;color:var(--text);background:var(--plate);box-shadow:var(--raised);padding:1.6em;font:clamp(14px,2.1dvh,30px)/1.48 Space,sans-serif}
#envoy .evConfirm h3{font-size:2.1em;margin:.4em 0}
#envoy .evConfirm p{color:#d1dce3}
#envoy .evChoices{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.6em;margin-top:1.45em}
#envoy .evChoices button{font-size:.91em}
#envoy .evConfirm::backdrop{background:#040b14b8;backdrop-filter:blur(4px)}
#envoy #evNotice:not(:empty){position:absolute;left:max(3.76%,env(safe-area-inset-left));top:max(.95em,env(safe-area-inset-top));max-width:41%;background:#07131ff5;color:var(--ice);font:1.04em var(--small);padding:.68em 1.12em;box-shadow:0 .22em 1em #0008;border-left:2px solid var(--ice);pointer-events:none}
#envoy:has(#evNotice:not(:empty)) .evPlace{visibility:hidden}
#envoy dialog>#evNotice:not(:empty){position:fixed;left:50%;right:auto;top:auto;bottom:max(1.2em,env(safe-area-inset-bottom));transform:translateX(-50%);width:max-content;max-width:90vw;z-index:3}
${starfarerStyle.replaceAll('#pause', '#envoy')}
#envoy[data-steady] :is(#sfCard,#sfItemCard,#sfGunCard)[open],#envoy[data-steady] :is(#sfCard,#sfItemCard,#sfGunCard)[open]::backdrop,
#envoy[data-steady] :is(#sfCard,#sfItemCard,#sfGunCard)[open] .sfPaper:before,#envoy[data-steady] :is(#sfCard,#sfItemCard,#sfGunCard)[open] .sfTraits li{animation:none}
@media (aspect-ratio < 1/1) {
 #envoy{grid-template-columns:100%;grid-template-rows:26% 74%}
 #envoy .evDesk,#envoy .evScene{font-size:clamp(9px,min(2.55cqw,1.24cqh),24px)}
 #envoy .evDesk{border:0;padding:0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
 #envoy .evInner{margin-top:0;padding-block:0 .9em}
 #envoy .evFile{padding-block:1.12em;margin-block:1.45em}
 #envoy .evTraits{margin-top:1.4em}
 #envoy .evScene{background:linear-gradient(#07132285,transparent 25%,transparent 40%,#030914aa 67%,#050b15fa)}
 #envoy .evPlace{top:max(1.6em,env(safe-area-inset-top));left:auto;right:4%;font-size:.9em}
 #envoy .evSpeaker{bottom:5%;left:5.5%;right:5.5%}
 #envoy .evSpeaker .evLabel{font-size:1em}
 #envoy .evSpeaker h1{font-size:3.1em}
 #envoy #evTalk{padding-block:.45em;min-height:max(44px,3.2em);font-size:1.17em}
 #envoy #evExit{top:max(.8em,env(safe-area-inset-top));left:4%}
 #envoy #evNotice:not(:empty){left:auto;right:4%;top:max(.8em,env(safe-area-inset-top));max-width:66%;z-index:3}
 #envoy .evOffice h2{font-size:min(6.9cqw,3em)}
 #envoy .evConfirm{width:min(94vw,31em);padding:1.08em;font-size:clamp(14px,4.15vw,20px)}
 #envoy .evConfirm h3{font-size:1.8em;overflow-wrap:anywhere}
 #envoy .evChoices{gap:.5em;margin-top:1.05em}
 #envoy .evChoices button{padding:0 .72em;font-size:.92em;flex:1 1 auto;min-height:44px}
 #envoy .evActions button,#envoy .evName #sfOpen,#envoy #evRefresh{min-height:34px}
 #envoy .evName #sfOpen{flex:none}
 #envoy .evFile .evIssue{font-size:1.16em}
 #envoy .evActions .evWarning{order:-1;flex-basis:100%}
}
@container (min-aspect-ratio:2/1) {
 #envoy .evTile canvas{max-height:6em;object-fit:contain}
 #envoy .evInner{padding-block:.6em}
}
@container ((max-height:475px) and (aspect-ratio >= 1/1)) or ((aspect-ratio < 1/1) and (max-height:700px)) {
 #envoy .evBanner{padding-block:.6em;gap:1.1em}
 #envoy .evFlag{width:5em}
 #envoy .evOffice .evLabel,#envoy .evTraits small{display:none}
 #envoy .evOffice h2{font-size:min(4.05cqw,2.67em)}
 #envoy .evInner{padding-block:0 .48em}
 #envoy .evManifest{padding:.56em 0}
 #envoy .evRail{padding:.27em 0 .7em}
 #envoy .evFile{margin:.9em 0 .7em;padding:.6em 0 .75em}
 #envoy .evTraits{margin-top:.8em;gap:.37em}
 #envoy .evTraits>div{padding:.46em .72em}
 #envoy .evTraits b{margin:0}
 #envoy .evQuote{margin:.34em 0 .68em}
 #envoy .evActions button{padding:0 1em}
}
@container (max-height:425px) and (aspect-ratio >= 1/1) {
 #envoy .evCandidates .evTile canvas{max-height:4.4em;object-fit:contain}
 #envoy .evFile .evIssue{margin-top:.6em;gap:.16em}
 #envoy .evFile{margin-top:.75em}
}
@container (max-width:680px) {
 #envoy .evCandidates .evRail h3{font-size:1.3em;letter-spacing:.025em}
}
@container (max-height:385px) and (aspect-ratio >= 1/1) {
 #envoy .evFile .evQuote{display:none}
}
@container (max-height:350px) and (aspect-ratio >= 1/1) {
 #envoy .evFile .evDetail{display:none}
 #envoy .evCandidates .evTile canvas{max-height:3.6em}
}
@container ((max-height:365px) and (aspect-ratio >= 1/1)) or ((aspect-ratio < 1/1) and (max-height:590px)) {
 #envoy .evTile canvas{max-height:4.3em;object-fit:contain}
 #envoy .evQuote,#envoy .evManifest>div{display:none}
 #envoy .evFile{padding-block:.43em;margin-bottom:.4em}
 #envoy .evName{margin-bottom:.42em;gap:.64em}
 #envoy .evName h3{font-size:1.89em}
 #envoy .evDetail,#envoy .evManifest{gap:.48em}
 #envoy .evInner{padding-inline:4%}
 #envoy .evBanner{margin-inline:-4.36%;padding:.12em 4.36%}
 #envoy .evSpeaker .evLabel{display:none}
 #envoy #evTalk{min-height:44px;padding-block:.5em;font-size:1.13em;line-height:1.19}
 #envoy .evSpeaker h1{font-size:2.8em}
 #envoy .evActions button{padding:0 .73em}
 #envoy .evPlace{letter-spacing:.06em}
}
@container (aspect-ratio < 1/1) and (max-height:700px) {
 #envoy .evOffice h2{font-size:2.4em}
 #envoy .evSpeaker .evLabel{display:none}
}
`;
