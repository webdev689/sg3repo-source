// How The Hollow Orbit's menus look, as ChatGPT built them (`src/style.css` and the menus' part of `src/shell.html`):
// the stage's markup and its style, word for word. Its three faces and the weapon icons come from the art, in place
// of the copies the reference wrote into its style. The stage holds the game's canvas, which draws ChatGPT's `#screen`
// and `#bridge` and takes the player's input, and ChatGPT's `#overlay` over it, which the browser stacks and smooths as
// it did ChatGPT's, so the game never copies it. On a screen wider than tall the stage fills it in place of ChatGPT's
// 16∶9 box, its menus sized as that box sized them.
import { artAt } from '../platform/art.ts';

/** The stage's markup, beside the game's canvas in its `main#stage`. The covering line shows until the game is
 *  played. */
export const MARKUP = `<canvas id="overlay" aria-hidden="true"></canvas>
<div id="panel" hidden></div>
<nav id="practice" aria-label="Practice">
<button id="drillJump" aria-keyshortcuts="B" hidden>Throw drill <span id="drillKey" aria-hidden="true">B</span></button>
<button id="vaultJump" aria-keyshortcuts="V" hidden>Vault encounter <span id="vaultKey" aria-hidden="true">V</span></button>
</nav>
<aside id="skip"  hidden><button id="cut" aria-keyshortcuts="Enter Space">Skip scene <span aria-hidden="true">››</span></button></aside>
<div id="announce" class="sr" role="status" aria-live="polite" aria-atomic="true"></div>
<div id="loading" role="status">ACQUIRING SIGNAL</div>`;

/** ChatGPT's style, but for its faces, which `faces` brings. */
const CHATGPT = `:root{--ice:#95d8d7;--sand:#ecba75;--fg:#f2efdf;--dim:#b8c3ca;--line:#324453;--deep:#09111c;--gold:#ffd493;--rail:#162533;--dark:#070d16;color-scheme:dark}
*{box-sizing:border-box}
[hidden]{display:none!important}
body,html{background:#030609;color:var(--fg);margin:0;overflow:hidden;height:100%;user-select:none;-webkit-user-select:none}
body{display:grid;place-items:center;font-family:DM,monospace}
#stage{width:min(100vw,177.77778vh);height:min(56.25vw,100vh);container-type:size;position:relative;overflow:hidden;isolation:isolate;background:#050a11}
@supports (height:100dvh){#stage{width:min(100vw,177.77778dvh);height:min(56.25vw,100dvh)}body{height:100dvh}}
#stage>canvas,#loading,#panel{position:absolute;inset:0;width:100%;height:100%}
#screen,#bridge,canvas.avatar{image-rendering:pixelated}
#overlay{outline:none;touch-action:none}
#panel{display:flex;align-items:center;justify-content:flex-end;font-size:1.39cqw;font-family:DM,monospace;overscroll-behavior:contain}
#panel.field{background:linear-gradient(90deg,transparent 43%,#030a138a 56.25%)}
#panel.center{justify-content:center;background:#030811b8}
#panel.end{align-items:flex-end;justify-content:flex-start;background:linear-gradient(0deg,#040810fb 0%,#060c14e0 26%,transparent 52%)}
.card{position:relative;isolation:isolate;display:flex;align-items:safe center;width:44.6cqw;max-height:54.8cqw;overflow:auto;scrollbar-width:thin;scrollbar-color:#648189 #152133;outline:none;padding:2.6cqw 3.6cqw;background-color:#0b131ef7;background-image:repeating-linear-gradient(0deg,#ffffff03 0,#ffffff03 .13cqw,transparent .13cqw,transparent .39cqw);border-top:.13cqw solid #405465;border-bottom:.13cqw solid #405465}
.contents{width:100%;position:relative}
.field .card{height:100%;max-height:100%;border:0;padding-block:1.85cqw}
.field .card:before{content:"";position:absolute;left:0;top:0;height:100%;width:.4cqw;background:linear-gradient(to bottom,#49606c 0 5%,var(--ice) 5% 14%,#314553 14% 76%,#68777e 76% 78%,#314553 78% 80%,#68777e 80% 82%,#314553 82%);border-right:.4cqw solid #0b121b;box-shadow:.13cqw 0 #38505f}
.field .card:after{content:"";position:absolute;top:0;left:.94cqw;width:.55cqw;height:100%;opacity:.46;pointer-events:none;background:repeating-linear-gradient(0deg,transparent 0,transparent .55cqw,#587381 .55cqw,#587381 .67cqw)}
.card.wide{width:67.5cqw}
.badge{display:flex;align-items:center;gap:1.03cqw;color:var(--ice);font:1.14cqw/1.25 DM;text-transform:uppercase;letter-spacing:.12em;margin-bottom:1.55cqw}
.badge .crest{width:2.7cqw;height:2.1cqw;flex:none;color:var(--ice)}
.badge i{height:.68cqw;border-block:.10cqw solid #3f5462;flex:1}
.badge em{font-style:normal;color:#aec0cc;letter-spacing:.08em}
h1{font:4.78cqw/.98 Barlow;letter-spacing:.012em;text-transform:uppercase;margin:0 0 1cqw}
p,blockquote{font:1.5cqw/1.37 Space;color:var(--dim);margin:.9cqw 0 1.3cqw}
p strong{font-weight:normal;color:var(--gold)}
p.note{font:1.23cqw/1.4 DM;letter-spacing:-.025em;margin:1.28cqw 0;color:#b6c4cf}
.row{display:flex;align-items:center;justify-content:space-between;gap:1.15cqw}
.row>*{min-width:0}
.tail{margin-top:1.55cqw}
input,select,button{font:inherit;color:var(--fg);border-radius:0;accent-color:var(--sand);outline-offset:0;touch-action:manipulation}
:is(input,button):focus-visible{outline:.2cqw solid var(--ice);z-index:1}
button{background:#192a39;border:.12cqw solid #486072;padding:.88cqw 1.2cqw;cursor:pointer;text-transform:uppercase;font:1.27cqw DM;letter-spacing:.045em;min-height:4.34cqw}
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
.fieldhead,.gauge,.issue{display:flex;align-items:center;justify-content:space-between;font:1.18cqw/1.32 DM;text-transform:uppercase;letter-spacing:.11em;margin:1.18cqw 0 .46cqw;color:var(--ice)}
.fieldhead span,.gauge output{letter-spacing:0;color:var(--dim)}
input[type=text],input[type=password]{display:block;width:100%;height:4.23cqw;user-select:text;-webkit-user-select:text;border:.12cqw solid #445666;background:#060d15;padding:.63cqw 1.01cqw;font:1.51cqw DM;caret-color:var(--ice)}
input::placeholder{color:#909fae;opacity:1;font:1.37cqw DM;letter-spacing:-.02em}
.legal{margin:1cqw 0 0}
.view-account .lead{margin-bottom:2.1cqw}
.view-account p.note{padding-top:.92cqw;margin-top:1.05cqw;border-top:1px solid var(--line)}
.policy p{font-size:1.55cqw;line-height:1.46;margin-bottom:1.8cqw}
#err{color:#ffa387;font:1.2cqw/1.28 DM;margin-top:.53cqw}
#err:empty{display:none}
#portrait{display:flex;align-items:center;margin-bottom:1.25cqw;gap:1.63cqw}
#portrait h1{font:4.18cqw/1.05 Barlow;margin:0 0 .58cqw}
#callsign{font:1.52cqw DM;color:#bbd4d8;letter-spacing:.09em}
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
.choice>span{font:1.28cqw/1.2 DM;color:#bdc7d1}
.choice:focus-within,.choice:hover{background-color:#172836}
.choice>.l:is(:hover,:focus-visible),.choice>.r:is(:hover,:focus-visible){color:var(--gold);background-color:#263848}
.chips{display:flex;align-items:center;grid-area:1/2/2/5}
.at-skin,.at-color,.at-outfit{grid-template-columns:8.82cqw 12.75cqw 3.41cqw 8.18cqw 3.41cqw;justify-content:space-between}
.at-skin .chips,.at-color .chips,.at-outfit .chips{grid-area:1/2/2/3}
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
.view-account #brief,.view-create #brief{top:2.7cqw;bottom:auto}
.controls{border-collapse:collapse;font:1.27cqw/1.24 DM;width:100%;color:var(--dim)}
.controls tr{height:2.53cqw}
.controls th,.controls td{padding:0;text-align:left}
.controls tr th{color:var(--fg);font-weight:normal;font-family:Space}
.controls thead th{color:var(--ice);font-family:DM;font-size:1.12cqw;text-transform:uppercase;letter-spacing:.1em}
#erase{color:#ffab92;border-color:#a75f4c;background:#261d22}
#easy{width:100%;margin-top:1.08cqw}
.end .card{background:transparent;border:none;width:51cqw;padding:2.5cqw 3.6cqw}
.end .badge{margin-bottom:.64cqw}
.end .card h1{font-size:4.14cqw;margin-bottom:.55cqw}
.end .card p{font-size:1.33cqw;margin:.38cqw 0 1.01cqw}
.end button.primary{width:24cqw}
#practice{position:absolute;right:2.5cqw;bottom:4.48cqw;display:grid;gap:.58cqw}
#practice button{display:flex;align-items:center;justify-content:space-between;gap:1.34cqw;padding:.63cqw 1.05cqw;font:1.39cqw DM;color:#fbd29a;background:#090f17e6;border:1px solid #8e6841;border-left:.26cqw solid #e09a57;cursor:pointer}
#practice span{text-align:center;font:1.23cqw/1.85cqw DM;width:1.85cqw;border:1px solid currentColor;opacity:.84}
#practice button:hover,#practice button:focus-visible{border-color:#ffcf7e;background:#221b19;color:#fff5e0}
#practice #drillJump{color:var(--ice);border-color:#457781;border-left-color:#89d9df}
#practice #drillJump:hover,#practice #drillJump:focus-visible{border-color:#8ae4ee;background:#0b2933;color:#c1fcff}
@media (pointer:coarse){#practice span{display:none}#practice button{min-height:5.6cqw}}
#skip{position:absolute;right:1.65cqw;bottom:1.15cqw}
#skip button{background:#060c14df;color:var(--fg);border:0;border-left:.23cqw solid var(--sand);font-size:1.24cqw;min-height:3.1cqw;padding:.45cqw .94cqw}
#skip button span{margin-left:.38cqw;color:var(--sand)}
#loading{display:flex;align-items:center;justify-content:center;background:#070b11;font:1.36cqw DM;color:var(--ice);letter-spacing:.16em;padding:10%;text-align:center}
.sr{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
.end .tags{display:flex;gap:.48cqw;align-items:center;font:1.23cqw DM;text-transform:uppercase;color:var(--sand);margin:.86cqw 0}
.end .tags span{margin-right:.64cqw;color:var(--fg)}
.tags b{height:1.19cqw;width:.75cqw;border:.14cqw solid #a9baca;transform:skewX(-14deg)}
.tags b:last-child{margin-right:.6cqw}
.tags .found{background:var(--sand);border-color:var(--sand)}

#panel.end .card{padding-bottom:3.1cqw}
#panel[data-pad] :is(input,button):focus{outline:.22cqw solid var(--ice);z-index:1}
#panel[data-pad] button.primary:focus{outline:none;background-color:#ffdc9e;box-shadow:inset 0 0 0 .22cqw #ffefc4}
#skip button:focus-visible{outline:2px solid var(--gold)}
/* Portrait readers get the full 16:9 scene above an independently scrollable record. */
@media(max-aspect-ratio:4/5){
 #stage:has(#panel:not([hidden])){width:100vw;height:100vh;height:100dvh}
 #stage:has(#panel:not([hidden]))>canvas{height:56.25vw}
 #panel{container-type:inline-size;top:56.25vw;left:auto;right:0;width:200%;height:auto}
 #panel.center,#panel.end{justify-content:flex-end;align-items:center;background:#060c14}
 #panel .card{width:50cqw;padding:2.9cqw 4cqw;max-height:100%}
 #panel .card:before,#panel .card:after,#panel #brief{display:none}
 #panel .gauge{margin-top:1.5cqw}
 #panel #clear{font-size:1.55cqw}
 #panel #memory{font-size:1.58cqw}
 #panel .issue{height:4.5cqw}
 #panel .choice>.l:before,#panel .choice>.r:before{width:1cqw;height:1cqw}
 #panel button:not(.primary,.l,.r,[data-pick],.link){font-size:1.48cqw;min-height:5.25cqw}
 #panel.view-account .note{font-size:1.58cqw}
 #panel .controls{font-size:1.41cqw}
 #panel .controls tr{height:2.94cqw}
 #panel .choice>span,#panel .note,#panel .controls thead th,#panel .fieldhead,#panel .badge,#panel .gauge,#panel .issue{font-size:1.4cqw}
 #panel .choice output,#panel button.primary,#panel .check,#panel p:not(.note){font-size:1.7cqw}
 #panel .choice>.l,#panel .choice>.r,#panel button.primary{min-height:5.3cqw}
 #panel .at-skin,#panel .at-outfit,#panel .at-color{grid-template-columns:9cqw 14cqw 4cqw 10cqw 4cqw}
 #panel .at-origin,#panel .at-path{grid-template-columns:1fr 4cqw 19cqw 4cqw}
 #panel input[type=text],#panel input[type=password]{font-size:max(16px,1.75cqw);height:max(34px,5.14cqw)}
 #panel .check{min-height:4.3cqw}
 #panel .check input{width:2.85cqw;height:2.85cqw}
 #panel.end button{width:100%}
}

/* The field book shares the recruit's portrait and the approved weapon atlas. */
#panel.view-paused{background:radial-gradient(ellipse,#08132280,#040911db)}
.view-paused .card.wide{width:83.5cqw;padding:2.04cqw 2.72cqw 2.26cqw;background-color:#08121cf7;box-shadow:0 2cqw 6cqw #01040b99;border-top-color:#5d7886}
.view-paused .card:before{content:"";position:absolute;top:0;left:0;width:4.35cqw;height:.32cqw;background:var(--sand)}
.view-paused .card:after{content:"";position:absolute;inset:0 0 auto auto;width:9.3cqw;height:.42cqw;background:repeating-linear-gradient(-55deg,#527080 0,#527080 .31cqw,transparent .34cqw,transparent .77cqw)}
.view-paused .badge{margin-bottom:1.36cqw}
.tabs{display:grid;grid-template-columns:1fr 1fr 1.31fr 1fr 1fr;border-top:1px solid #47606e;border-bottom:1px solid #49606c}
.tabs button{padding:.53cqw 0;background-color:#132232;border:0;font:1.48cqw Space;letter-spacing:.046em;color:#c1ced6}
.tabs button:not(:last-child){box-shadow:inset -1px 0 0 #304755}
.tabs span{font:1.17cqw DM;letter-spacing:0;color:var(--ice);margin-left:.32cqw}
.tabs button:hover{background:#1b3244}
.tabs button[aria-selected=true]{background:linear-gradient(0deg,#65492e80,#332d24);color:var(--gold);box-shadow:inset 0 -.32cqw 0 var(--sand)}
.tabs button[aria-selected=true] span{color:inherit}
.tabs button:focus-visible,.view-paused [role=tabpanel]:focus-visible{outline:.18cqw solid var(--ice);outline-offset:-.15cqw}
.fieldbook{display:grid;grid-template-columns:24.6cqw minmax(0,1fr);height:29.8cqw;border-bottom:1px solid var(--line)}
.identity{display:flex;flex-direction:column;justify-content:center;padding-right:2.1cqw;border-right:1px solid var(--line)}
.identity #portrait{gap:1.12cqw;margin:0}
.identity #portrait h1{font-size:2.93cqw;color:var(--fg)}
.identity .idphoto{width:8.64cqw;height:8.64cqw;background-image:repeating-linear-gradient(0deg,#ffffff09 0,#ffffff09 .14cqw,transparent .14cqw,transparent .37cqw),radial-gradient(#2d465a,#122232)}
.identity #callsign{font:1.34cqw/1.17 DM;letter-spacing:.02em;overflow-wrap:anywhere;color:var(--ice)}
.identityFacts{padding:1.06cqw 0 .8cqw;margin-bottom:1.03cqw;border-bottom:1px solid var(--line);font:1.23cqw DM;color:#bacbd0}
.stat{display:grid;grid-template-columns:1fr max-content;align-items:center;gap:.58cqw;font-size:1.09cqw;letter-spacing:.1em;text-transform:uppercase;color:#b9c8ce;margin:.48cqw 0 .64cqw}
.stat b{font:1.4cqw DM;color:var(--fg)}
.stat i{grid-column:1/3;height:.88cqw;--tint:#f47f61;background:repeating-linear-gradient(100deg,transparent 0,transparent calc(10% - .22cqw),#0a121c calc(10% - .22cqw),#0a121c 10%),linear-gradient(90deg,var(--tint) var(--value),#253545 var(--value));transform:skewX(-10deg)}
.stat+.stat i{--tint:#70d5c5}
.pages{position:relative;min-width:0}
.pages>section{position:absolute;inset:1.24cqw -.4cqw 1.24cqw 1.82cqw;padding:.5cqw .58cqw .4cqw .4cqw;overflow:auto;scrollbar-width:thin;scrollbar-color:#5a7384 #121f2d;display:flex;flex-direction:column;justify-content:safe center}
.pages small,.keyhelp small,.ord span{color:var(--ice);text-transform:uppercase;letter-spacing:.095em;font:1.12cqw DM}
.objective h2{font:3.73cqw/1.05 Barlow;letter-spacing:.01em;text-transform:uppercase;margin:.55cqw 0 .95cqw}
.objective p{font:1.47cqw/1.31 Space;color:#cfdae2;min-height:3.83cqw;margin:0}
.liveNote{margin-top:1.1cqw;font:1.25cqw/1.32 DM;letter-spacing:-.018em;color:#d1dae0;padding:.55cqw 0 .55cqw 1.1cqw;border-left:.25cqw solid #688c97}
.liveNote span{color:var(--ice);text-transform:uppercase}
.routeLine{position:relative;display:flex;justify-content:space-between;padding:0;margin:2.13cqw 0 0;list-style:none;isolation:isolate}
.routeLine:before{content:"";position:absolute;top:.48cqw;left:5%;right:5%;height:1px;background:#496275;z-index:-1}
.routeLine li{display:flex;flex-direction:column;align-items:center;gap:.75cqw;font:1.11cqw DM;color:#8da1b1}
.routeLine li:before{content:"";width:.73cqw;height:.73cqw;background:#0c1928;border:.15cqw solid #617788;transform:rotate(45deg);box-shadow:0 0 0 .43cqw var(--deep)}
.routeLine .done{color:var(--ice)}
.routeLine .done:before{border-color:var(--ice);background:var(--ice)}
.routeLine [aria-current]{color:var(--gold)}
.routeLine [aria-current]:before{background:var(--gold);border-color:var(--gold);outline:.15cqw solid var(--sand);outline-offset:.21cqw}
.gunrow,.ord,.local,.footrow{display:flex;align-items:center;gap:1.28cqw}
.gunrow{padding:.5cqw 1.28cqw;min-height:8.45cqw;margin-bottom:.69cqw;border-left:.26cqw solid #49606e;background:linear-gradient(90deg,#172737,#0c1825)}
.gunrow.active{border-color:var(--sand);background:linear-gradient(100deg,#292a26,#18212a)}
.weaponArt{display:block;width:16cqw;height:7cqw;flex:none;background-image:url(${artAt('mission/menus/weapons')});background-size:100% auto;background-position:0 calc(-1 * var(--cel,7cqw) * var(--gun));background-repeat:no-repeat;image-rendering:pixelated}
.gunrow strong{font:2.66cqw Barlow;text-transform:uppercase}
.gunrow small{display:block;margin-top:.22cqw;color:#b8c6d2;letter-spacing:.02em}
.gunrow.active small{color:var(--gold)}
.gunrow.empty{justify-content:space-between;font:1.29cqw DM;text-transform:uppercase;color:#a3b1bf}
.rounds{margin-left:auto;font:2.17cqw DM;text-align:right}
.rounds span{font:1.36cqw DM;color:#b2c3d2}
.ord,.local{justify-content:space-between;border-top:1px solid var(--line);padding-top:.95cqw;margin-top:.75cqw}
.ord strong{color:var(--fg);font:1.55cqw Space}
.record{border-left:.26cqw solid #385365;background:linear-gradient(90deg,#152537,transparent);padding:.75cqw 1cqw}
.record+.record{margin-top:.67cqw}
.record>div{font:1.27cqw DM;letter-spacing:.03em;text-transform:uppercase;color:#bac8d2}
.record b{font-weight:400;color:var(--dim);margin-right:.74cqw}
.record span{float:right;font-size:1.16cqw}
.record.found{border-color:var(--sand)}
.record.found div{color:var(--gold)}
.record.found span{color:var(--ice)}
.record blockquote{color:var(--fg);margin:.55cqw 0 .1cqw;font:1.44cqw/1.28 Space}
.taghint{color:var(--dim);font:1.36cqw/1.3 Space;margin:1.6cqw 1cqw}
.view-paused .controls tr{height:1.96cqw}
.view-paused .controls thead tr{border-bottom:1px solid var(--line)}
.view-paused .controls tbody tr:nth-child(even){background:#17253296}
.view-paused .controls th,.view-paused .controls td{padding-left:.54cqw}
.controlhint{font:1.2cqw/1.35 Space;color:#adc3ce;margin:.89cqw 0 .12cqw .48cqw}
.preferences{display:grid;grid-template-columns:1fr 1fr;gap:3cqw;align-items:center}
.preferences input[type=range]{width:100%;margin:0;height:3.05cqw}
.preferences .gauge{margin:.77cqw 0 .14cqw}
.preferences .check{min-height:4.22cqw}
.local{margin-top:2cqw}
.local span{font:1.22cqw DM;color:#b2c4cb}
#clear{color:#ffb8a1}
.footrow{margin-top:1.53cqw}
.footrow button{min-width:14.25cqw}
.footrow button.primary{width:19.42cqw}
.keyhelp{margin-right:auto;color:var(--dim);font:1.15cqw DM;letter-spacing:.03em;text-transform:uppercase}
.keyhelp small{display:block;color:var(--ice);margin-top:.34cqw;letter-spacing:.04em}
@media(max-aspect-ratio:4/5){
 #panel.view-paused .card{width:50cqw;padding:2.25cqw 1.9cqw 2.5cqw}
 #panel .tabs{grid-template-columns:repeat(6,1fr)}
 #panel .tabs button{grid-column:span 2;font-size:1.4cqw;letter-spacing:.025em}
 #panel .tabs button:nth-child(n+4){border-top:1px solid var(--line);grid-column:span 3}
 .fieldbook{display:block;height:auto}
 .identity{display:grid;grid-template-columns:1.32fr 1fr;column-gap:1.4cqw;align-items:center;padding:1.25cqw 0;border-right:none;border-bottom:1px solid var(--line)}
 .identity #portrait{grid-row:1/3}
 .identityFacts{display:none}
 .identity #callsign{font-size:1.43cqw}
 .stat{margin:.27cqw 0}
 .pages>section{position:static;min-height:29.4cqw;padding:1.19cqw .26cqw}
 .pages small,.keyhelp small,.ord span,.keyhelp,.routeLine li,.controlhint,.record span,.local span{font-size:1.32cqw;letter-spacing:0}
 .record>div,.liveNote{font-size:1.44cqw}
 .record blockquote{font-size:1.63cqw}
 .preferences{gap:1.96cqw}
 .preferences input[type=range]{height:4.1cqw}
 .footrow{display:grid;grid-template-columns:1fr 1fr}
 .footrow button.primary{width:100%}
 .keyhelp{grid-column:1/3;display:flex;align-items:center;gap:1cqw;width:100%;justify-content:space-between}
 .keyhelp small{margin-top:0}
}

.evasion{display:flex;justify-content:space-between;align-items:center;font:1.15cqw DM;letter-spacing:.09em;text-transform:uppercase;color:#b8c8ca;margin-top:.72cqw}
.evasion b{color:var(--ice);font-weight:400}
.supplyBrief{font:1.23cqw/1.28 Space;color:var(--dim);margin:.75cqw 0 .12cqw}
.idphoto>.crest{width:62%;margin:26% 19%;color:#79969f}
#starterIcon{width:8cqw;--cel:3.5cqw;height:var(--cel);margin-left:auto;margin-right:.74cqw}
@media(max-aspect-ratio:4/5){
 .identity #portrait{grid-row:1/4}
 .evasion{margin-top:.38cqw}
 .supplyBrief,.evasion{font-size:1.38cqw}
 #panel.view-paused .badge{letter-spacing:.045em;font-size:1.22cqw}
 #panel.view-paused .badge em{letter-spacing:.03em}
 .pages>section{min-height:28cqw}
}`;

/** The stage filling a screen wider than tall with no bars, and what sits by its edges kept inside the safe area,
 *  clear of a notch, rounded corners and a home bar. A screen taller than wide keeps ChatGPT's own 16∶9 stage. The
 *  canvas carries the safe area to the game as its scroll margins, which nothing else uses: the page never scrolls. */
const FILLED = `
#overlay{pointer-events:none}
#stage{--u:min(1cqw,1.7777778cqh)}
@media(min-aspect-ratio:1/1){
#stage{width:100vw;height:100vh}
#stage>canvas{scroll-margin:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
@supports (height:100dvh){#stage{height:100dvh}}
#panel{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
#brief{bottom:calc(3.05*var(--u) + env(safe-area-inset-bottom));left:calc(3.3*var(--u) + env(safe-area-inset-left))}
.view-account #brief,.view-create #brief{top:calc(2.7*var(--u) + env(safe-area-inset-top))}
#practice{right:calc(2.5*var(--u) + env(safe-area-inset-right));bottom:calc(4.48*var(--u) + env(safe-area-inset-bottom))}
#skip{right:calc(1.65*var(--u) + env(safe-area-inset-right));bottom:calc(1.15*var(--u) + env(safe-area-inset-bottom))}
}`;

/**
 * The style: ChatGPT's, each length it measured by its stage's width (`cqw`) measured instead by `--u`, a hundredth
 * of the 16∶9 picture that fits the stage, which was ChatGPT's stage. So where the stage fills the screen the menus
 * keep ChatGPT's sizes, set by its height but never wider than the screen; on a 16∶9 stage `--u` is its `cqw`.
 */
export const STYLE = CHATGPT.replace(/(-?(?:\d+\.?\d*|\.\d+))cqw/g, 'calc($1*var(--u))') + FILLED;
