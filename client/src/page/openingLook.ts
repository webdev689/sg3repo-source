import { PREFS_KEY, readPrefs } from '../platform/preferences.ts';
import { controls } from './pageMotion.ts';
// How the opening looks on the page, as ChatGPT's player for it was built (opening kit v8, `src/player.html`): its
// markup and its style, word for word, but for the standalone copy's Replay and Return, which the game never shows,
// as it takes the title's start, and a style that lays it over the game's canvas.
import { artAt } from '../platform/art.ts';

/** The player's markup, under its `main#shell`. */
export const MARKUP = `<div id="screen">
<video id="front" muted playsinline webkit-playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
<video id="back" muted playsinline webkit-playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
<canvas id="picture" width="384" height="216" role="img" aria-label="Stargrim opening cinematic"></canvas>
<canvas id="glow" width="32" height="18" aria-hidden="true"></canvas>
<button id="start" hidden aria-label="Press start"></button>
</div>
<div id="entry"><i class="rail"></i>
<button id="enter" aria-label="Begin with sound">
<svg aria-hidden="true" viewBox="0 0 20 20"><path d="M1 7H5V6H7V3H9V17H7V15H5V13H1ZM11 6H13V8H15V12H13V14H11V12H13V8H11ZM14 3H16V6H18V7H20V13H18V15H16V17H14V15H16V13H18V7H16V6H14Z"/></svg>
<span id="label">Begin</span></button>
<i class="rail"></i></div>
<nav hidden id="hud" aria-label="Cinematic controls">
<button class="control" id="skip" aria-label="Skip to title" aria-keyshortcuts="Escape">Skip<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M0 1H2V3H4V6H7V7H4V9H2V11H0ZM9 1H11V11H9Z"/></svg></button>
<button class="control" id="pause" title="Pause or play (P)" aria-label="Pause" aria-keyshortcuts="p" aria-pressed="false">
<svg viewBox="0 0 20 20" aria-hidden="true"><path class="pause" d="M4 3h4v14H4ZM12 3h4v14h-4Z"/><path class="play" d="M4 2l14 8-14 8z"/></svg>
</button>
<button class="control" id="mute" title="Mute (M)" aria-label="Mute" aria-keyshortcuts="m" aria-pressed="false">
<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1 7H5V6H7V3H9V17H7V15H5V13H1Z"/><path class="loud" d="M11 6H13V8H15V12H13V14H11V12H13V8H11ZM14 3H16V6H18V7H20V13H18V15H16V17H14V15H16V13H18V7H16V6H14Z"/><path class="silent" d="M12 6H14V8H12ZM18 6H20V8H18ZM14 8H18V12H14ZM12 12H14V14H12ZM18 12H20V14H18Z"/></svg>
</button>
<button hidden class="control" id="full" title="Full screen (F)" aria-label="Full screen" aria-keyshortcuts="f" aria-pressed="false">
<svg viewBox="0 0 20 20" aria-hidden="true"><path class="large" d="M1 1h7v2H3v6H1zm11 0h7v7h-2V3h-5zM1 12h2v6h5v2H1zm16 0h2v7h-7v-2h5z"/><path class="small" d="M6 1h2v7H1V6h5zm6 0h2v6h5v2h-7zM1 12h7v7H6v-5H1zm11 0h7v2h-5v6h-2z"/></svg>
</button></nav>
<section hidden id="review" aria-label="Frame review">
<header><span id="scene"></span><output id="stamp" for="scrub"></output></header>
<input type="range" id="scrub" min="0" max="2279" value="0" step="1" aria-label="Frame" title="Drag to seek or press the left and right arrows to step by one frame">
</section>
<div id="notice" role="status" hidden></div>`;

/** Seconds the title takes to fade once the player starts, its picture by the style and its score by the player. */
export const FADE = 0.62;

/** The player's style, and last, the one rule of the game's own: the player lies over the game's canvas, which waits
 *  beneath it. */
export const STYLE = `:root{--ink:#070a11;--shell:#fff1d3;--steel:#b1bfcd;--ember:#e5b371}
*{box-sizing:border-box}
html,body,main{width:100%;height:100%;margin:0;background:var(--ink);color:var(--shell);overflow:hidden}
body{font:14px DM,monospace;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
main{position:relative;display:flex;align-items:center;justify-content:center;isolation:isolate}
button{border:0;color:inherit;background:none;padding:0;margin:0;cursor:pointer;font:inherit;outline-offset:5px;touch-action:manipulation}
button:focus-visible{outline:2px solid var(--ember)}
button:disabled{cursor:default}
[hidden]{display:none!important}
svg{display:block;fill:currentColor;shape-rendering:crispEdges;flex-shrink:0}
#screen{position:absolute;top:0;right:0;bottom:0;left:0;overflow:hidden;display:flex;justify-content:center;align-items:center;background:var(--ink);opacity:0}
#screen.on{opacity:1}#screen.exit{opacity:0;transition:opacity ${FADE}s ease-in-out}
#picture{display:block;width:min(max(100vw,177.777778vh),209.150327vh,111.111111vw);height:min(max(56.25vw,100vh),117.647059vh,62.5vw);position:relative;z-index:1;flex:none;background:var(--ink)}
video{position:absolute;z-index:0;width:1px;height:1px;left:50%;top:50%;pointer-events:none}
#glow{position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;object-fit:cover;z-index:0;opacity:.62}
@supports(height:100dvh){#picture{width:min(max(100vw,177.777778dvh),209.150327dvh,111.111111vw);height:min(max(56.25vw,100dvh),117.647059dvh,62.5vw)}}
#start{position:absolute;z-index:2;top:0;right:0;bottom:0;left:0;width:100%;height:100%;cursor:pointer;outline-offset:-9px}
#start:focus-visible{outline-color:transparent}
#entry,#notice{position:relative;z-index:3;text-align:center}
#entry{display:flex;align-items:center;justify-content:center}
#enter{display:flex;position:relative;align-items:center;justify-content:center;padding:20px 27px 21px}
#label{font:italic 700 28px/1 Barlow,sans-serif;letter-spacing:.18em;text-transform:uppercase;padding-left:.13em}
#enter svg{width:20px;height:20px;margin-right:13px;color:var(--ember)}
#enter:hover,#enter:focus-visible{color:white}
#enter:disabled{opacity:.7}
.rail{height:1px;width:9vw;min-width:24px;max-width:124px;position:relative;background:#574533;pointer-events:none}
.rail::before,.rail::after{content:'';position:absolute}
.rail::before{height:1px;width:30%;right:0;top:0;background:#c39158}
.rail::after{width:6px;height:6px;right:-3px;top:-3px;background:var(--ember);transform:rotate(45deg)}
.rail:last-child{transform:scaleX(-1)}
.control{font:14px DM,monospace;letter-spacing:.05em;min-height:46px;text-transform:uppercase;color:var(--steel)}
.control:hover,.control:focus-visible{color:#fff}
#hud{position:absolute;top:14px;right:16px;top:max(14px,env(safe-area-inset-top));right:max(16px,env(safe-area-inset-right));display:flex;align-items:center;z-index:4;opacity:0;pointer-events:none;transition:opacity .23s}
#hud.open,#hud:focus-within{opacity:1;pointer-events:auto}
.control{display:flex;align-items:center;justify-content:center;padding:0 14px;background:rgba(7,10,17,.79);font-size:12px;min-width:46px;outline-offset:-3px}
.control+.control{margin-left:3px}.control svg{width:18px;height:18px}
#skip svg{margin-left:9px;width:12px;height:12px}
#mute[aria-pressed=false] .silent,#mute[aria-pressed=true] .loud{display:none}
#pause[aria-pressed=false] .play,#pause[aria-pressed=true] .pause,#full[aria-pressed=false] .small,#full[aria-pressed=true] .large{display:none}
#hud.paused{opacity:1;pointer-events:auto}
@media(max-width:360px){.control{min-width:38px;padding:0 10px}}
#notice{font:14px/1.6 DM,monospace;color:var(--steel);max-width:34em;padding:1.5em}
.inactive,.inactive #start{cursor:none}
@media(max-width:500px){#label{font-size:24px}#enter{padding:20px}}
@media(prefers-reduced-motion:reduce){#hud{transition-duration:.1s}}
#review{position:absolute;z-index:5;left:50%;transform:translateX(-50%);bottom:12px;bottom:max(12px,env(safe-area-inset-bottom));width:min(680px,90vw);padding:8px 15px 4px;background:rgba(7,10,17,.94);border-top:1px solid #594730;box-sizing:border-box}
#review header{display:flex;align-items:baseline;justify-content:space-between;gap:10px;letter-spacing:.09em;text-transform:uppercase}
#scene{color:var(--shell);font:italic 700 16px Barlow,sans-serif}
#stamp{color:var(--ember);font:12px DM,monospace}
#scrub{display:block;width:100%;height:27px;margin:0;accent-color:var(--ember);cursor:ew-resize;outline-offset:2px}
#scrub:focus-visible{outline:1px solid var(--ember)}
@media(max-width:480px){#scene{font-size:13px}#stamp{font-size:11px}#review{width:94vw}}
@media(min-aspect-ratio:13/10) and (min-width:568px){
 #review{bottom:auto;top:14px;top:max(14px,env(safe-area-inset-top));left:16px;left:max(16px,env(safe-area-inset-left));transform:none;width:min(580px,calc(100vw - 284px));height:46px;padding:4px 14px 2px;background:rgba(7,10,17,.88)}
 #review header{height:18px}
 #scrub{height:20px}
}
@media(min-aspect-ratio:13/10) and (max-width:567px){
 #review{bottom:auto;top:65px;padding:2px 10px;display:flex;align-items:center;gap:10px}
 #scene{display:none}
 #stamp{white-space:nowrap;font-size:11px}
 #scrub{min-width:0}
}
${controls('#shell :is(#entry,#review,#skip,#notice,#full)')}
#shell #hud[hidden]{opacity:0;pointer-events:none;interactivity:inert;transition:opacity .13s,display .13s allow-discrete}
#shell :is(#entry,#review,#skip,#notice,#full)[hidden]{pointer-events:none}
body[data-steady] #shell :is(#entry,#review,#skip,#notice,#full,#hud){transition:none}
@media(prefers-reduced-motion:reduce){#shell #hud{transition:none}}
#shell{position:fixed;top:0;right:0;bottom:0;left:0;z-index:1}`;

/** The player's two faces, Barlow Condensed's bold italic and DM Mono, by the names its style gives them. */
export function faces(): FontFace[] {
  return [
    new FontFace('Barlow', `url(${artAt('fonts/barlow')}) format("woff2")`, {
      style: 'italic',
      weight: '700',
      display: 'swap',
    }),
    new FontFace('DM', `url(${artAt('fonts/dm-mono')}) format("woff2")`, {
      style: 'normal',
      weight: '400',
      display: 'swap',
    }),
  ];
}

export function openingMotion(page: Document) {
  // A device preference affects only the controls, never the film's clock.
  try {
    page.body.toggleAttribute(
      'data-steady',
      readPrefs(page.defaultView?.localStorage.getItem(PREFS_KEY) ?? null, false).steady,
    );
  } catch {
    // The OS preference still applies in a browser that refuses storage.
  }
}
