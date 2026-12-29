// How The Hollow Orbit's menus look, as ChatGPT built them (`src/style.css` and the menus' part of `src/shell.html`):
// its stage and shared type roles. Its three faces and the weapon icons come from the art, in place
// of the copies the reference wrote into its style. The stage holds the game's canvas, which draws ChatGPT's `#screen`
// and `#bridge` and takes the player's input, and ChatGPT's `#overlay` over it, which the browser stacks and smooths as
// it did ChatGPT's, so the game never copies it. On a screen wider than tall the stage fills it in place of ChatGPT's
// 16∶9 box, its menus sized as that box sized them.
import { TAB_COUNT } from './menuKeys.ts';
import { turnPages } from './pageMotion.ts';
import type { MenuSaid } from '../platform/messages.ts';
import type { Menus } from './menu.ts';
import { SKIP, covering } from './menuText.ts';
import { welcomeStyle } from './welcome.ts';
import { cargoStyle } from './cargoStyle.ts';
import { foundryStyle } from './foundryStyle.ts';
import { commanderScreenStyle } from './commanderScreenStyle.ts';
import { operationsStyle } from './operationsStyle.ts';
import { outcomeStyle } from './outcomeStyle.ts';
import { typeInk } from './panelInk.ts';
import { pauseStyle } from './pauseStyle.ts';
import { artAt } from '../platform/art.ts';

/** The stage's markup, beside the game's canvas in its `main#stage`. The covering line shows until the game is
 *  played. */
export const MARKUP = `<canvas id="overlay" aria-hidden="true"></canvas>
<canvas id="foreground" width="1" height="1" aria-hidden="true"></canvas>
<div id="panel" hidden></div>
<nav id="practice" aria-label="Practice">
<button id="drillJump" aria-keyshortcuts="B" hidden>Throw drill <span id="drillKey" aria-hidden="true">B</span></button>
<button id="vaultJump" aria-keyshortcuts="V" hidden>Vault encounter <span id="vaultKey" aria-hidden="true">V</span></button>
</nav>
<aside id="skip"  hidden><button id="cut" aria-keyshortcuts="Enter Space">Skip scene <span aria-hidden="true">››</span></button></aside>
<div id="announce" class="sr" role="status" aria-live="polite" aria-atomic="true"></div>
<div id="loading" role="status">ACQUIRING SIGNAL</div>`;

/** ChatGPT's style, but for its faces, which `faces` brings, and its portrait's pixels, which `showEven` sizes. */
const CHATGPT = `:root{${typeInk}--ice:#95d8d7;--sand:#ecba75;--fg:#f2efdf;--dim:#b8c3ca;--line:#324453;--gold:#ffd493;--rail:#162533;color-scheme:dark}
*{box-sizing:border-box}
[hidden]{display:none!important}
body,html{background:#030609;color:var(--fg);margin:0;overflow:hidden;height:100%}
body,html,dialog{user-select:none;-webkit-user-select:none}
body{display:grid;place-items:center;font-family:var(--label)}
#stage{width:min(100vw,177.77778vh);height:min(56.25vw,100vh);container-type:size;position:relative;overflow:hidden;isolation:isolate;background:#050a11}
@supports (height:100dvh){#stage{width:min(100vw,177.77778dvh);height:min(56.25vw,100dvh)}body{height:100dvh}}
#stage>canvas,#loading,#panel{position:absolute;inset:0;width:100%;height:100%}
#screen,#bridge{image-rendering:pixelated}
#overlay{outline:none;touch-action:none}
#panel{display:flex;align-items:center;justify-content:flex-end;font-size:1.39cqw;font-family:var(--label);overscroll-behavior:contain}
#panel.field{background:linear-gradient(90deg,transparent 43%,#030a138a 56.25%)}
#panel.center{justify-content:center;background:#030811b8}
#panel.end{align-items:flex-end;justify-content:flex-start;background:linear-gradient(0deg,#040810fb 0%,#060c14e0 26%,transparent 52%)}
.card{position:relative;isolation:isolate;display:flex;align-items:safe center;width:44.6cqw;max-height:54.8cqw;overflow:auto;scrollbar-width:thin;scrollbar-color:#648189 #152133;outline:none;padding:2.6cqw 3.6cqw;background-color:#0b131ef7;background-image:repeating-linear-gradient(0deg,#ffffff03 0,#ffffff03 .13cqw,transparent .13cqw,transparent .39cqw);border-top:.13cqw solid #405465;border-bottom:.13cqw solid #405465}
.contents{width:100%;position:relative}
.field .card{height:100%;max-height:100%;border:0;padding-block:1.85cqw}
.field .card:before{content:"";position:absolute;left:0;top:0;height:100%;width:.4cqw;background:linear-gradient(to bottom,#49606c 0 5%,var(--ice) 5% 14%,#314553 14% 76%,#68777e 76% 78%,#314553 78% 80%,#68777e 80% 82%,#314553 82%);border-right:.4cqw solid #0b121b;box-shadow:.13cqw 0 #38505f}
.field .card:after{content:"";position:absolute;top:0;left:.94cqw;width:.55cqw;height:100%;opacity:.46;pointer-events:none;background:repeating-linear-gradient(0deg,transparent 0,transparent .55cqw,#587381 .55cqw,#587381 .67cqw)}
.card.wide{width:67.5cqw}
.badge{display:flex;align-items:center;gap:1.03cqw;color:var(--ice);font:1.14cqw/1.25 var(--label);text-transform:uppercase;letter-spacing:.12em;margin-bottom:1.55cqw}
.badge .crest{width:2.7cqw;height:2.1cqw;flex:none;color:var(--ice)}
.badge i{height:.68cqw;border-block:.10cqw solid #3f5462;flex:1}
.badge em{font-style:normal;color:#aec0cc;letter-spacing:.08em}
h1{font:4.78cqw/.98 Barlow;letter-spacing:.012em;text-transform:uppercase;margin:0 0 1cqw}
p,blockquote{font:1.5cqw/1.37 Space;color:var(--dim);margin:.9cqw 0 1.3cqw}
p strong{font-weight:normal;color:var(--gold)}
p.note{font:1.23cqw/1.4 var(--label);letter-spacing:0;margin:1.28cqw 0;color:#b6c4cf}
.row{display:flex;align-items:center;justify-content:space-between;gap:1.15cqw}
.row>*{min-width:0}
.tail{margin-top:1.55cqw}
input,select,button{font:inherit;color:var(--fg);border-radius:0;accent-color:var(--sand);outline-offset:0;touch-action:manipulation}
:is(input,button):focus-visible{outline:.2cqw solid var(--ice);z-index:1}
button{background:#192a39;border:.12cqw solid #486072;padding:.88cqw 1.2cqw;cursor:pointer;text-transform:uppercase;font:1.27cqw var(--label);letter-spacing:.045em;min-height:4.34cqw}
button:hover,button:focus-visible{background-color:#29404c;color:#fff}
button:active{color:var(--gold);background-color:#192733}
button.primary{position:relative;display:flex;align-items:center;justify-content:center;gap:1.7cqw;width:100%;border:0;background-color:var(--sand);color:#111821;font:1.58cqw Space;letter-spacing:.038em;clip-path:polygon(0 0,100% 0,100% calc(100% - .94cqw),calc(100% - .94cqw) 100%,0 100%)}
button.primary:after{content:"";width:.72cqw;height:.72cqw;border-top:.25cqw solid currentColor;border-right:.25cqw solid currentColor;transform:rotate(45deg);margin-right:.15cqw}
button.primary:before{content:"";position:absolute;right:.77cqw;top:.46cqw;height:calc(100% - .92cqw);width:1.95cqw;background:repeating-linear-gradient(-55deg,#20233430 0,#20233430 .3cqw,transparent .3cqw,transparent .64cqw)}
button.primary:is(:hover,:focus-visible){background-color:#ffda9b;box-shadow:inset 0 0 0 .22cqw #ffe6bc;outline:none}
button.primary:active{background-color:#dba464}
button.subtle{color:#c8b5a7;background:transparent;border:0;text-transform:none;min-height:0;padding:.73cqw 0;letter-spacing:0;text-decoration:underline;text-underline-offset:.25cqw}
button.link{border:0;background:none;min-height:2.7cqw;padding:0;color:var(--ice);text-decoration:underline;text-underline-offset:.24cqw;text-transform:none;letter-spacing:0;font:inherit}
button.subtle:hover,button.link:hover{color:var(--gold)}
.row>button:not(.primary){min-width:9.2cqw;flex:none}
.row .primary{flex:1}
.check{display:flex;align-items:center;gap:.55cqw;font:1.36cqw/1.28 Space;color:var(--fg);min-height:3cqw}
.check label,.check input,.preferences label{cursor:pointer}
input[type=checkbox]{appearance:none;-webkit-appearance:none;flex:none;width:1.96cqw;height:1.96cqw;margin:0 .36cqw 0 0;background:#060b13;border:.12cqw solid #617b87}
input[type=checkbox]:checked{background:var(--sand);box-shadow:inset 0 0 0 .32cqw #0a1420;border-color:var(--sand)}
input[type=checkbox]:hover{border-color:var(--sand)}
.fieldhead,.gauge,.issue{display:flex;align-items:center;justify-content:space-between;font:1.18cqw/1.32 var(--label);text-transform:uppercase;letter-spacing:.11em;margin:1.18cqw 0 .46cqw;color:var(--ice)}
.fieldhead span,.gauge output{font-family:var(--reading);letter-spacing:0;color:var(--dim)}
input[type=text],input[type=password]{display:block;width:100%;height:4.23cqw;user-select:text;-webkit-user-select:text;border:.12cqw solid #445666;background:#060d15;padding:.63cqw 1.01cqw;font:1.51cqw var(--label);caret-color:var(--ice)}
input::placeholder{color:#909fae;opacity:1;font:1.37cqw var(--label);letter-spacing:-.02em}
.legal{margin:1cqw 0 0}
.view-account .lead,.view-commission .lead{margin-bottom:2.1cqw}
.view-commission #registry .set{margin-top:1.9cqw}
#registry .choice{grid-template-columns:1fr 4.25cqw 12cqw 4.25cqw}
#registry .chips{grid-area:2/1/3/5;display:grid;grid-template-columns:repeat(4,1fr);margin-bottom:.6cqw}
#registry .at-livery .chips{grid-template-columns:repeat(12,1fr)}
#registry .chips button{min-height:4cqw}
#registry .chips i{width:calc(100% - max(6px,.7cqw));height:3cqw}
#registry .chips button[aria-pressed=true] i{outline:max(2px,.16cqw) solid var(--gold);outline-offset:max(1px,.13cqw)}
#registry .choice output{color:var(--gold)}
#registry #go{margin-top:1.9cqw}
#registry [aria-invalid=true]{border-color:#ffa387}
#brief strong,.badge em{overflow-wrap:anywhere}
.view-account p.note{padding-top:.92cqw;margin-top:1.05cqw;border-top:1px solid var(--line)}
.view-account #signup .note:last-child{margin-bottom:0}
.policy p{font-size:1.55cqw;line-height:1.46;margin-bottom:1.8cqw}
#err{color:#ffa387;font:1.2cqw/1.28 var(--label);margin-top:.53cqw}
#err:empty{display:none}
#portrait{display:flex;align-items:center;margin-bottom:1.25cqw;gap:1.63cqw}
#portrait h1{font:4.18cqw/1.05 Barlow;margin:0 0 .58cqw}
#callsign{font:1.52cqw var(--label);color:#bbd4d8;letter-spacing:.09em}
.idphoto{width:10.66cqw;height:10.66cqw;flex:none;position:relative;border:.12cqw solid #455d6d;box-shadow:inset 0 0 0 .26cqw #0a1520;background-color:#172736;background-image:repeating-linear-gradient(0deg,#283b4b 0,#283b4b .1cqw,transparent .1cqw,transparent 1.25cqw),repeating-linear-gradient(90deg,#283b4b 0,#283b4b .1cqw,transparent .1cqw,transparent 1.25cqw)}
.idphoto:before,.idphoto:after{content:"";position:absolute;width:1.4cqw;height:1.4cqw;top:-.12cqw;left:-.12cqw;border-top:.24cqw solid var(--ice);border-left:.24cqw solid var(--ice)}
.idphoto:after{inset:auto -.12cqw -.12cqw auto;transform:rotate(180deg)}
#face{width:100%;height:100%;display:block}
.set{border-bottom:.12cqw solid var(--line)}
.choice{display:grid;align-items:center;grid-template-columns:1fr 3.94cqw 12.35cqw 3.94cqw;min-height:3.95cqw;border-top:.12cqw solid var(--line)}
.choice>.l,.choice>.r{display:grid;place-items:center;padding:0;margin:0;height:100%;min-height:3.92cqw;line-height:1;background:none;border:0;color:var(--ice)}
.choice>.l:before,.choice>.r:before{content:"";width:.69cqw;height:.69cqw;border-left:.2cqw solid;border-bottom:.2cqw solid;transform:rotate(45deg)}
.choice>.r:before{transform:rotate(225deg)}
.choice output{text-align:center;font:1.52cqw Space}
.choice>span{font:1.28cqw/1.2 var(--label);color:#bdc7d1}
.choice:focus-within,.choice:hover{background-color:#172836}
.choice>.l:is(:hover,:focus-visible),.choice>.r:is(:hover,:focus-visible){color:var(--gold);background-color:#263848}
.chips{display:flex;align-items:center;grid-area:1/2/2/5}
.at-skin,.at-color{grid-template-columns:8.82cqw 12.75cqw 3.41cqw 8.18cqw 3.41cqw;justify-content:space-between}
.at-skin .chips,.at-color .chips {grid-area:1/2/2/3}
.chips button{position:relative;flex:1;display:grid;place-items:center;min-width:0;min-height:3.25cqw;background:none;border:0;padding:0}
.chips i{display:grid;place-items:center;font-style:normal;background:var(--color);width:calc(100% - .33cqw);height:1.68cqw;box-shadow:inset 0 0 0 .1cqw #aab6b838}
.chips button[aria-pressed=true] i{outline:.18cqw solid var(--gold);outline-offset:.14cqw}
.chips button:hover i{outline:.15cqw solid var(--ice)}
.view-history .choice{grid-template-columns:1fr 3.9cqw 17.25cqw 3.9cqw}
.at-origin .chips{grid-area:2/1/3/5;justify-content:space-around;position:relative;margin:.1cqw 0 .65cqw}
.at-origin .chips:before{content:"";position:absolute;top:50%;left:1.25cqw;right:1.25cqw;height:1px;background:#465b6b}
.at-origin .chips button{height:3.82cqw}
.at-origin .chips i{background:var(--color);height:1.74cqw;width:1.74cqw;clip-path:polygon(24% 0,76% 0,76% 12%,88% 12%,88% 24%,100% 24%,100% 76%,88% 76%,88% 88%,76% 88%,76% 100%,24% 100%,24% 88%,12% 88%,12% 76%,0 76%,0 24%,12% 24%,12% 12%,24% 12%);box-shadow:inset -.44cqw -.30cqw #060c125d,inset .2cqw .19cqw #f3f8f542}
.at-origin .chips button:first-child i{font:1.42cqw DM;clip-path:none;box-shadow:none}
.at-origin .chips button:nth-child(2) i{width:1.1cqw;height:1.1cqw}
.at-origin .chips button:nth-child(5) i{width:1.42cqw;height:1.42cqw}
.at-origin .chips button:nth-child(6) i{width:2.27cqw;height:2.27cqw}
.at-origin .chips button:nth-child(7) i{width:2.05cqw;height:2.05cqw}
.at-origin .chips button:nth-child(7):after{content:"";position:absolute;background:#efd69e;width:3.1cqw;height:.21cqw;transform:rotate(-22deg)}
.at-origin .chips button[aria-pressed=true]:before,.at-origin .chips button:hover:before{content:"";position:absolute;width:3.19cqw;height:3.06cqw;border:.14cqw solid var(--gold);background:#1d3140}
.at-origin .chips button:hover:before{border-color:var(--ice)}
.at-origin .chips i{position:relative}
#memory{color:var(--fg);min-height:7.6cqw;margin:1.13cqw 0 .65cqw;border-left:.24cqw solid #73a7ab;padding-left:1.11cqw;font:1.44cqw/1.3 Space;display:flex;align-items:center}
.issue{color:#bccbd1;letter-spacing:.05em;border-block:1px solid var(--line);margin:0;height:3.62cqw}
.issue strong{font:1.57cqw Space;color:var(--gold);letter-spacing:0}
.view-history p.note{margin:.83cqw 0;font-size:1.18cqw}
.view-history .tail{margin-top:.94cqw}
#brief{position:absolute;bottom:3.05cqw;left:3.3cqw;background:linear-gradient(to right,#060d17e8 0 56%,transparent);padding:.83cqw 5cqw .8cqw 1.19cqw;border-left:.3cqw solid var(--sand);max-width:42cqw;text-transform:uppercase;text-shadow:0 .12cqw .16cqw #070b11;pointer-events:none}
#brief strong{font:2.92cqw/1.06 Barlow;letter-spacing:.045em}
#brief div{font-size:1.1cqw;letter-spacing:.13em;color:var(--sand);margin-bottom:.26cqw}
.view-account #brief,.view-create #brief,.view-history #brief{top:2.7cqw;bottom:auto}
.creator #brief{max-width:22cqw;padding-right:1cqw}
.fieldKit{display:flex;align-items:center;justify-content:space-between;color:#c4b899;background:#baa5720d;border-block:1px solid #88775140;padding:.88cqw 1.04cqw;margin-top:1.13cqw;font:1.42cqw Space}
.fieldKit span+span{font:1.14cqw var(--label);letter-spacing:.08em;text-transform:uppercase;color:#cac7b7}
#rotation{position:absolute;left:calc(50% - 20.7cqw);transform:translateX(-50%);bottom:calc(1.3cqw + env(safe-area-inset-bottom));display:grid;grid-template-columns:5.5cqw 8cqw 5.5cqw;background:#08131dee;border:.12cqw solid #486072}
#rotation button{min-height:max(36px,5cqw)}
#rotation output{font:1.28cqw DM;text-transform:uppercase;color:var(--ice)}
.controls{border-collapse:collapse;font:1.27cqw/1.24 var(--label);width:100%;color:var(--dim)}
.controls tr{height:2.53cqw}
.controls th,.controls td{padding:0;text-align:left}
.controls tr th{color:var(--fg);font-weight:normal;font-family:Space}
.controls thead th{color:var(--ice);font-family:var(--label);font-size:1.12cqw;text-transform:uppercase;letter-spacing:.1em}
#erase{color:#ffab92;border-color:#a75f4c;background:#261d22}
#easy{width:100%;margin-top:1.08cqw}
.end .card{background:transparent;border:none;width:51cqw;padding:2.5cqw 3.6cqw}
.end .badge{margin-bottom:.64cqw}
.end .card h1{font-size:4.14cqw;margin-bottom:.55cqw}
.end .card p{font-size:1.33cqw;margin:.38cqw 0 1.01cqw}
.end button.primary{width:24cqw}
#practice{position:absolute;right:2.5cqw;bottom:4.48cqw;display:grid;gap:.58cqw}
#practice button{display:flex;align-items:center;justify-content:space-between;gap:1.34cqw;padding:.63cqw 1.05cqw;font:1.39cqw var(--label);color:#fbd29a;background:#090f17e6;border:1px solid #8e6841;border-left:.26cqw solid #e09a57;cursor:pointer}
#practice span{text-align:center;font:1.23cqw/1.85cqw DM;width:1.85cqw;border:1px solid currentColor;opacity:.84}
#practice button:hover,#practice button:focus-visible{border-color:#ffcf7e;background:#221b19;color:#fff5e0}
#practice #drillJump{color:var(--ice);border-color:#457781;border-left-color:#89d9df}
#practice #drillJump:hover,#practice #drillJump:focus-visible{border-color:#8ae4ee;background:#0b2933;color:#c1fcff}
@media (pointer:coarse){#practice span{display:none}#practice button{min-height:5.6cqw}}
#skip{position:absolute;right:1.65cqw;bottom:1.15cqw}
#skip button{background:#060c14df;color:var(--fg);border:0;border-left:.23cqw solid var(--sand);font-size:1.24cqw;min-height:3.1cqw;padding:.45cqw .94cqw}
#skip button[aria-keyshortcuts="Escape"]{min-height:44px;font-size:max(13px,1.24cqw);padding:0 16px}
#skip button span{margin-left:.38cqw;color:var(--sand)}
#loading{display:flex;align-items:center;justify-content:center;background:#070b11;font:1.36cqw var(--label);color:var(--ice);letter-spacing:.16em;padding:10%;text-align:center}
.sr{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
.pRecovered{padding:.65cqw 1cqw;background:#0a1421e8;border-left:.2cqw solid var(--ice);text-transform:uppercase;font:max(11px,1.18cqw) var(--label);color:var(--ice)}
.pRecovered ul{list-style:none;padding:0;margin:.36cqw 0 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,20em),1fr));gap:.3cqw 1.6cqw;color:var(--fg);text-transform:none}
.pRecovered li{display:flex;align-items:center;flex-wrap:wrap;gap:.48cqw}
.pRecovered svg{height:max(14px,1.5cqw);width:max(14px,1.5cqw)}
.pRecovered strong{font:1em var(--reading);overflow-wrap:anywhere;margin-left:auto;color:var(--sand)}

#panel.end .card{padding-bottom:3.1cqw}
#panel[data-pad] :is(input,button):focus{outline:.22cqw solid var(--ice);z-index:1}
#panel[data-pad] button.primary:focus{outline:none;background-color:#ffdc9e;box-shadow:inset 0 0 0 .22cqw #ffefc4}
#skip button:focus-visible{outline:2px solid var(--gold)}
/* Portrait readers get the full 16:9 scene above an independently scrollable record. */
@media(max-aspect-ratio:4/5){
 #stage:has(#panel:not([hidden])){width:100vw;height:100vh;height:100dvh}
 #stage:has(#panel:not([hidden]))>canvas{height:56.25vw}
 #panel:where(:not(.view-foundry)){container-type:inline-size;top:56.25vw;left:auto;right:0;width:200%;height:auto}
 #panel.center:where(:not(.view-foundry)),#panel.end{justify-content:flex-end;align-items:center;background:#060c14}
 #panel .card{width:50cqw;padding:2.9cqw 4cqw;max-height:100%}
 #panel .card:before,#panel .card:after,#panel #brief{display:none}
 #panel .gauge{margin-top:1.5cqw}
 #panel #clear{font-size:1.55cqw}
 #panel #memory{font-size:1.58cqw}
 #panel .issue{height:4.5cqw}
 #panel .choice>.l:before,#panel .choice>.r:before{width:1cqw;height:1cqw}
 #panel:where(:not(.view-paused,.view-outcome,.view-foundry)) button:not(.primary,.l,.r,[data-pick],.link){font-size:1.48cqw;min-height:5.25cqw}
 #panel.view-account .note{font-size:1.58cqw}
 #panel .controls{font-size:1.41cqw}
 #panel .controls tr{height:2.94cqw}
 #panel .choice>span,#panel .note,#panel:where(:not(.view-paused,.view-outcome,.view-foundry)) .controls thead th,#panel .fieldhead,#panel .badge,#panel .gauge,#panel .issue{font-size:1.4cqw}
 #panel .choice output,#panel:where(:not(.view-foundry)) button.primary,#panel .check,#panel:where(:not(.view-paused,.view-outcome,.view-foundry)) p:not(.note){font-size:1.7cqw}
 #panel .choice>.l,#panel .choice>.r,#panel:where(:not(.view-foundry)) button.primary{min-height:5.3cqw}
 #panel .at-skin,#panel .at-color{grid-template-columns:9cqw 14cqw 4cqw 10cqw 4cqw}
 #panel .at-origin,#panel .at-path{grid-template-columns:1fr 4cqw 19cqw 4cqw}
 #panel input[type=text],#panel input[type=password]{font-size:max(16px,1.75cqw);height:max(34px,5.14cqw)}
 #panel .check{min-height:4.3cqw}
 #panel .check input{width:2.85cqw;height:2.85cqw}
 #panel.end button{width:100%}
}

/* Preserve the camera's 16:9 framing. Tall displays have room for the full record underneath. */
@media (orientation:portrait) {
 #stage:has(#panel.creator:not([hidden])){width:100vw;height:100vh;height:100dvh}
 #stage:has(#panel.creator:not([hidden]))>canvas{height:56.25vw}
 #stage:has(#panel.view-commission:not([hidden]))>canvas{transform-origin:25% center;transform:translateX(25%) scale(2);clip-path:inset(25% 0)}
 #panel.creator{top:56.25vw;width:100vw;height:auto;--u:min(2vw,max(8px,(100dvh - 56.25vw)/62))}
 #panel.creator .card{width:100%;max-height:100%;justify-content:center;padding:2.5cqw 5vw max(2.5cqw,env(safe-area-inset-bottom))}
 #panel.creator .contents{max-width:51cqw}
 #panel.creator #brief{top:-45vw;left:52vw;max-width:46vw;display:block;padding-right:1cqw}
 #panel.creator #brief div{font-size:max(10px,1.24cqw)}
 #panel.creator #brief strong{font-size:clamp(18px,4.4vw,30px)}
 #panel.creator #rotation{top:-18vw;left:52vw;transform:none;bottom:auto;grid-template-columns:12vw 18vw 12vw}
 #panel.creator #rotation output{font-size:clamp(11px,2.4vw,18px)}
 #panel.creator #rotation button{min-height:clamp(38px,10vw,56px)}
}
@media(max-width:620px), (max-height:540px) {
 #panel.creator :is(.badge,.choice>span,.note,.fieldhead,#err,.fieldKit span+span,#callsign){font-size:max(11px,1.45cqw)}
 #panel.creator :is(.choice output,p:not(.note),.fieldKit,#memory){font-size:max(13px,1.75cqw)}
 #panel.creator button:not(.primary){font-size:max(11px,1.5cqw)}
 #panel.creator button.primary{font-size:max(13px,1.8cqw)}
 #panel.creator :is(button,input[type=text]){min-height:38px}
 #panel.creator #hullName{font-size:16px}
 #panel.creator .choice{grid-template-columns:1fr 38px 13cqw 38px}
 #panel.view-history .choice{grid-template-columns:1fr 36px 19cqw 36px}
 #panel.creator :is(.at-color,.at-skin){grid-template-columns:1fr 13cqw 34px 9cqw 34px}
 #panel.creator .chips button{min-height:32px}
 #panel.creator .choice:not(.at-origin) .chips i{min-height:16px}
 #panel.creator .badge{margin-bottom:.85cqw}
 #panel.creator #portrait{margin-bottom:.75cqw}
 #panel.creator #registry .chips i{min-height:26px}
 #panel.creator #registry .choice{grid-template-columns:1fr 38px max(88px,13cqw) 38px}
 #panel.creator #portrait h1{font-size:max(27px,4.18cqw)}
 #panel.creator #callsign{overflow-wrap:anywhere}
}
/* Short records keep all four pattern swatches between the same two arrows. */
@media(orientation:portrait),(max-height:450px){
 #registry:has(#err:not(:empty)) .note{display:none}
}
@media(orientation:landscape) and (max-height:450px),(orientation:portrait) and (max-height:calc(56.25vw + 450px)){
 #panel.creator #registry .at-pattern{grid-template-columns:72px 38px 1fr 38px;min-height:44px}
 #panel.creator #registry .at-pattern>span{grid-area:1/1;align-self:end}
 #panel.creator #registry .at-pattern output{grid-area:2/1;align-self:start;text-align:left}
 #panel.creator #registry .at-pattern .l{grid-area:1/2/3/3}
 #panel.creator #registry .at-pattern .r{grid-area:1/4/3/5}
 #panel.creator #registry .at-pattern .chips{grid-area:1/3/3/4;margin:0}
 #panel.view-commission .lead{margin-bottom:4px}
}
@media(orientation:portrait) and (min-height:760px) and (max-width:620px){
 #panel.creator :is(.badge,.choice>span,.note,.fieldhead,#err,.fieldKit span+span,#callsign){font-size:max(12px,1.65cqw)}
 #panel.creator :is(.choice output,p:not(.note),.fieldKit,#memory){font-size:max(14px,1.95cqw)}
 #panel.creator :is(button,input[type=text]){min-height:44px}
 #panel.creator .badge{margin-bottom:1.75cqw}
 #panel.creator .choice:is(.at-color,.at-skin){grid-template-columns:1fr 44px 13cqw 44px}
 #panel.creator :is(.at-color,.at-skin) .chips{grid-area:2/1/3/5;gap:.42cqw;margin-bottom:.4cqw}
 #panel.creator :is(.at-color,.at-skin) .chips i{height:3.4cqw}
 #panel.creator .chips button{min-height:38px}
 #panel.creator #registry .chips i{min-height:35px}
 #panel.creator #registry .set{margin-top:3.5cqw}
 #panel.creator #registry #go{margin-top:3cqw}
}
@media(orientation:portrait) and (min-height:calc(56.25vw + 590px)) and (max-width:450px){
 #panel.creator #registry .at-livery .chips{grid-template-columns:repeat(6,1fr);row-gap:5px}
}
@media(orientation:portrait) and (max-height:calc(56.25vw + 390px)){
 #panel.view-commission .card{padding-block:5px max(5px,env(safe-area-inset-bottom))}
 #panel.view-commission .badge{display:none}
}
@media(max-width:350px){
 #panel.creator .idphoto{width:8cqw;height:8cqw}
 #panel.creator .card{padding-block:1.3cqw max(1.3cqw,env(safe-area-inset-bottom))}
}
/* Short landing and bridge displays need a full row for the main action. */
@media(orientation:landscape) and (max-height:540px){
 #panel:is(.view-account,.view-defeat,.view-complete) .card{width:min(58vw,420px);padding:1.4cqw 2.7cqw}
 #panel:is(.view-account,.view-defeat,.view-complete) :is(.badge,.fieldhead,p.note,#err,.pRecovered){font-size:11px}
 #panel:is(.view-account,.view-defeat,.view-complete) :is(p:not(.note),.check){font-size:13px}
 #panel:is(.view-account,.view-defeat,.view-complete) button:not(.link){min-height:38px;font-size:12px}
 #panel.view-account input:is([type=text],[type=password]){height:36px;font-size:16px}
 #panel.view-account input::placeholder{font-size:12px}
 #panel.view-account .check{min-height:26px;gap:6px}
 #panel.view-account .check input{width:18px;height:18px}
 #panel.view-account .link{min-height:24px}
 #panel.view-account .note{margin:4px 0 0;padding-top:4px}
 #panel.view-account .note:last-child{border:0;margin:0}
 #panel.view-account .lead,#panel.view-account .badge{margin-bottom:3px}
 #panel.view-account #submitLocal{margin-top:6px}
 #panel.view-account:has(#pass) .card{width:min(68vw,500px)}
 #panel.view-account:has(#pass) #brief{max-width:27vw;padding-right:0}
 #panel.view-account #signup:has(#pass){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:10px}
 #panel.view-account #signup:has(#pass)>*{grid-column:1/3;min-width:0}
 #panel.view-account #signup:has(#pass) .fieldhead{letter-spacing:.04em;flex-wrap:wrap}
 #panel.view-account #signup:has(#pass) .fieldhead:first-child{grid-area:1/1}
 #panel.view-account #signup:has(#pass) #alias{grid-area:2/1}
 #panel.view-account #signup:has(#pass) .fieldhead:has(label[for=pass]){grid-area:1/2}
 #panel.view-account #signup:has(#pass) #pass{grid-area:2/2}
 #panel.view-account #signup:has(#pass) input::placeholder{font-size:11px}
 #panel.view-account:has(#pass) #brief div{font-size:10px}
 #panel.view-complete .pRecovered{overflow-wrap:anywhere}
 #panel.view-complete #finish{margin-top:6px}
 #panel.view-complete button.primary{width:max-content;padding-inline:18px 26px}
 #panel.creator .card{width:min(52vw,max(44.6cqw,360px));padding:1.3cqw 2.7cqw}
 #panel.creator .idphoto{width:8.75cqw;height:8.75cqw}
 #panel.creator #brief{left:max(2cqw,env(safe-area-inset-left));max-width:24vw;padding-right:1cqw}
 #panel.creator #brief div{font-size:10px;letter-spacing:.045em}
 #panel.creator #brief strong{font-size:2.35cqw}
 #panel.creator #rotation{grid-template-columns:40px 65px 40px}
 #panel.creator #rotation output{font-size:11px}
 #panel.creator #rotation button{min-height:34px}
}
@media(orientation:landscape) and (max-height:400px){
 #panel.creator .fieldKit{margin-top:4px;padding-block:2px}
 #panel.creator .tail{margin-top:6px}
 #panel.creator #memory{min-height:0}
 #panel.creator #registry :is(.set,#go){margin-top:6px}
 #panel.creator #registry .note{margin:5px 0 0}
 #panel.view-commission .card{padding-block:5px}
 #panel.view-commission:has(#err:not(:empty)) .badge{display:none}
 #panel.view-commission #err{margin-top:2px}
 #panel.creator .contents:has(#portrait){display:grid;grid-template-columns:auto 1fr;column-gap:9px}
 #panel.creator .contents:has(#portrait)>*{grid-column:1/3}
 #panel.creator .contents:has(#portrait)>.badge{grid-area:1/2/2/3;letter-spacing:.06em;margin-bottom:2px}
 #panel.creator #portrait{display:contents}
 #panel.creator .idphoto{grid-area:1/1/3/2;place-self:center;width:48px;height:48px}
 #panel.creator #portrait div+div{grid-area:2/2/3/3;display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
 #panel.creator #portrait h1{font-size:24px}
 #panel.creator #callsign{letter-spacing:0}
}
@media(orientation:landscape) and (max-height:350px){
 #panel.creator .choice button{min-height:34px}
 #panel.creator .card{padding-block:5px}
 #panel.view-commission .badge{display:none}
 #panel.view-commission .card{width:min(55.5vw,360px);padding-inline:2.35cqw}
 #panel.creator .at-color,#panel.creator .at-skin{grid-template-columns:1fr 76px 32px 55px 32px}
 #panel.creator .at-origin .chips{margin-bottom:1px}
}

.weaponArt{display:block;width:16cqw;height:7cqw;flex:none;background-image:url(${artAt('mission/menus/weapons')});background-size:100% auto;background-position:0 calc(-1 * var(--cel,7cqw) * var(--gun));background-repeat:no-repeat;image-rendering:pixelated}
.idphoto>.crest{width:62%;margin:26% 19%;color:#79969f}
#starterIcon{width:8cqw;--cel:3.5cqw;height:var(--cel);margin-left:auto;margin-right:.74cqw}
`;

/** The stage filling a screen wider than tall with no bars, and what sits by its edges kept inside the safe area,
 *  clear of a notch, rounded corners and a home bar. A screen taller than wide keeps ChatGPT's own 16∶9 stage. The
 *  canvas carries the safe area to the game as its scroll margins, which nothing else uses: the page never scrolls. */
const FILLED = `
#overlay,#foreground{pointer-events:none}
#stage{--u:min(1cqw,1.7777778cqh)}
@media(min-aspect-ratio:1/1){
#stage{width:100vw;height:100vh}
#stage>canvas{scroll-margin:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
@supports (height:100dvh){#stage{height:100dvh}}
#panel{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
#brief{bottom:calc(3.05*var(--u) + env(safe-area-inset-bottom));left:calc(3.3*var(--u) + env(safe-area-inset-left))}
.view-account #brief,.view-create #brief,.view-history #brief{top:calc(2.7*var(--u) + env(safe-area-inset-top))}
#practice{right:calc(2.5*var(--u) + env(safe-area-inset-right));bottom:calc(4.48*var(--u) + env(safe-area-inset-bottom))}
#skip{right:calc(1.65*var(--u) + env(safe-area-inset-right));bottom:calc(1.15*var(--u) + env(safe-area-inset-bottom))}
}`;

/**
 * The style: ChatGPT's, each length it measured by its stage's width (`cqw`) measured instead by `--u`, a hundredth
 * of the 16∶9 picture that fits the stage, which was ChatGPT's stage. So where the stage fills the screen the menus
 * keep ChatGPT's sizes, set by its height but never wider than the screen; on a 16∶9 stage `--u` is its `cqw`.
 */
export const STYLE =
  CHATGPT.replace(/(-?(?:\d+\.?\d*|\.\d+))cqw/g, 'calc($1*var(--u))') +
  FILLED +
  pauseStyle +
  outcomeStyle +
  commanderScreenStyle +
  operationsStyle +
  foundryStyle +
  welcomeStyle +
  cargoStyle;

/** A fading control must never keep a key, click or touch after the game has dismissed it. */
export function visible(part: HTMLElement, shown: boolean) {
  part.inert = part.hidden = !shown;
}

export function stageControl(menu: Menus, said: Extract<MenuSaid, { kind: 'skip' | 'practice' | 'loading' }>) {
  switch (said.kind) {
    case 'skip':
      if (said.label) {
        const button = menu.part('cut');
        button.innerHTML = SKIP[said.label];
        button.setAttribute('aria-keyshortcuts', said.label === 'cancel' ? 'Escape' : 'Enter Space');
      }
      visible(menu.part('skip'), !!said.label);
      return;
    case 'practice':
      visible(menu.part('drillJump'), said.shown);
      visible(menu.part('vaultJump'), said.shown);
      menu.part('drillKey').textContent = said.pad ? 'X' : 'B';
      menu.part('vaultKey').textContent = said.pad ? 'Y' : 'V';
      return;
    case 'loading': {
      const cover = menu.part('loading');
      visible(cover, !!said.loading);
      if (said.loading) cover.textContent = covering(said.loading);
      return;
    }
  }
}

export function pausePages(menu: Menus, animate: boolean) {
  const pages: HTMLElement[] = [];
  for (let j = menu.firstPauseTab; j < TAB_COUNT; j++) {
    const tab = menu.part('pauseTab' + j);
    tab.setAttribute('aria-selected', String(j === menu.pauseTab));
    tab.tabIndex = j === menu.pauseTab ? 0 : -1;
    pages.push(menu.part('pauseView' + j));
  }
  turnPages(pages, pages[menu.pauseTab - menu.firstPauseTab]!, animate);
}
