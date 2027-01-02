import { kit } from '../platform/kitSurface.ts';
import { UI_ENTER } from '../platform/uiMotion.ts';
import { panelInk } from './panelInk.ts';
import { surfaceInk } from './starfarerSurface.ts';

// A compact field credential. The broad rail, stamped edge, portrait socket and XP tracks use the pause kit.
export const promotionStyle = `
.prCard{
 ${panelInk}${surfaceInk}
 --accent:var(--gold);--xp:#ffce81;--unfilled:#394f63;
 font:clamp(12px,min(1.13vw,1.94dvh),23px)/1.2 var(--label);width:min(37em,calc(96vw - 2 * max(env(safe-area-inset-left),env(safe-area-inset-right))));
 color:var(--text);text-align:left;position:relative;isolation:isolate;letter-spacing:0;
 filter:drop-shadow(0 .45em .7em #010611aa);background:var(--hard);
 border:1px solid;border-color:var(--edge);box-shadow:var(--raised);
}
.prCard[data-kind=ready]{--accent:var(--ice)}
.prCard *{min-width:0;font-weight:400}
.prCard:before,.prCard:after{position:absolute;content:'';background:var(--accent);z-index:3}
.prCard:before{height:.18em;top:-1px;left:-1px;width:32%;clip-path:polygon(0 0,100% 0,calc(100% - .22em) 100%,0 100%)}
.prCard:after{top:0;bottom:0;left:-1px;width:.22em}
.prCard .prHead{display:flex;flex-wrap:wrap;align-items:center;gap:.2em .72em;padding:.67em 1.12em .59em 1.35em;
 font:.93em/1.1 var(--label);text-transform:uppercase;letter-spacing:.12em;color:var(--accent);
 background:var(--grain),linear-gradient(112deg,color-mix(in srgb,var(--accent) 12%,#131d28),#101c2a 58%,#152435);
 border-bottom:1px solid #050d16;text-shadow:0 1px #000}
.prHead i{display:block;width:1.08em;height:.84em;transform:skewX(-20deg);background:repeating-linear-gradient(90deg,currentColor 0 .21em,transparent .21em .42em)}
.prHead:after{content:'';flex:1;height:1px;background:var(--rail);box-shadow:0 1px #020813}
.prHead b{order:1;flex:none;margin-left:auto;max-width:100%;overflow-wrap:anywhere;font:1.14em var(--reading);letter-spacing:.02em}
.prBody{display:grid;grid-template-columns:6.35em minmax(0,1fr);gap:1em;align-items:center;padding:.86em 1.09em .92em 1.18em;
 background:var(--grain),var(--plate);box-shadow:inset 0 1px #b5d6ed33,inset 0 -1px #030913aa}
.prBadge{position:relative;display:grid;place-items:center;height:6.35em;overflow:hidden;
 background:var(--rings),radial-gradient(ellipse at 50% 30%,#405365,#0b1824 78%);box-shadow:var(--socket)}
.prBadge svg{width:86%;height:auto;filter:drop-shadow(0 .2em .14em #0208129c)}
.prBadge canvas{width:100%;height:auto;image-rendering:pixelated}
.prCard[data-kind=soldier] .prBadge{box-shadow:none;background:none}
.prBody:has(.prFit){grid-template-columns:8.45em minmax(0,1fr)}
.prBadge:has(.prFit){background:linear-gradient(0deg,${kit.grid} 1px,transparent 1px) 50% 50%/1em 1em,linear-gradient(90deg,${kit.grid} 1px,transparent 1px) 50% 50%/1em 1em,radial-gradient(ellipse,#324a5f,#0d1926)}
.prFit{display:grid;place-items:center;width:91%;height:90%}
.prFit svg{width:58%}
.prCard .mkGun{display:block;width:100%;height:100%;background-position:center;background-size:contain;background-repeat:no-repeat;image-rendering:pixelated;filter:drop-shadow(0 .27em .09em #02070c9c)}
.prDetails{display:grid;gap:.76em}
.prRow{display:flex;flex-wrap:wrap;align-items:center;gap:.18em .55em;overflow-wrap:anywhere}
.prPerson{display:contents}
.prPerson strong{max-width:100%;font:2.1em/1.04 var(--title);letter-spacing:${kit.headingTrack}em;text-transform:uppercase;text-shadow:0 .06em #01060c;padding-right:.1em}
.prPerson div{order:1;flex:0 0 100%;color:var(--muted);font:.93em/1.21 var(--label);text-transform:capitalize}
.prRow[data-wide] .prPerson strong{flex-basis:100%;font-size:1.85em}
.prRow[data-wide] .prPerson div{order:0;flex:1}
.prChange{display:flex;align-items:center;gap:.52em;flex:none;margin-left:auto;white-space:nowrap;text-transform:uppercase;color:var(--muted);font:1.08em var(--reading)}
.prChange i{width:.68em;height:.92em;clip-path:polygon(0 0,38% 0,100% 50%,38% 100%,0 100%,62% 50%);background:var(--accent)}
.prChange strong{color:var(--accent);padding:.18em .42em .22em;letter-spacing:-.035em;font:1.56em/1.06 var(--reading);background:#0b1724;box-shadow:var(--socket);text-shadow:0 0 .8em #ffb04d42}
.prCard[data-kind=soldier] .prChange{font:1.12em var(--title);letter-spacing:.04em}
.prCard[data-kind=soldier] .prChange strong{font:1.46em/1.06 var(--title);letter-spacing:.01em}
.prCard[data-kind=ready] .prChange span{font:.83em var(--label)}
.prCard .sfXP{display:grid;gap:.39em}
.prCard .sfXP>div:first-child{display:flex;align-items:baseline;gap:.5em;flex-wrap:wrap;row-gap:.1em}
.prCard .sfXP small{font:.77em var(--label);color:var(--muted);text-transform:uppercase;letter-spacing:.047em}
.prCard .sfXP b{font:.95em var(--reading);color:var(--gold)}
.prCard .sfXP span{margin-left:auto;font:.92em var(--label)}
.prCard .ccXP span{font:.88em var(--reading)}
.prCard :is(.sfProgress,.sfAdvance){display:flex;position:relative;height:.53em;gap:.18em;transform:skewX(-13deg);margin-inline:.1em;
 background:#07111d;box-shadow:0 0 0 .11em #07101a,0 .1em 0 .11em #d1f0ff36}
.prCard .sfProgress i{flex:1;background:linear-gradient(#293c4d,#41566a)}
.prCard .sfProgress i.filled,.prCard .sfAdvance i{background:linear-gradient(#ffe5ab,#ffba60 60%,#f7a74c);box-shadow:inset 0 1px #fff4d4}
.prCard .sfProgress .partial{background:linear-gradient(90deg,var(--xp) var(--partial),var(--unfilled) var(--partial))}
.prCard .sfAdvance{background:var(--unfilled)}
.prCard .sfAdvance:after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - .16em),#09121d calc(10% - .16em) 10%)}
.prUnlock{display:flex;align-items:center;gap:.56em;padding:.5em 1.15em .54em;color:var(--ice);
 background:linear-gradient(110deg,#133539,#0c1c2a 84%);border-top:1px solid #79ead636;font:.97em var(--label);overflow-wrap:anywhere}
.prUnlock svg{width:1.16em;flex:none}
@media(max-height:500px),(max-width:680px){
 .prCard{font-size:clamp(11px,1.95vw,13px);width:min(36em,90vw,calc(98vw - 2 * max(env(safe-area-inset-left),env(safe-area-inset-right))))}
 .prBody{padding:.6em .85em .72em 1em;gap:.8em;grid-template-columns:5.5em minmax(0,1fr)}
 .prBadge{height:5.5em}
 .prBody:has(.prFit){grid-template-columns:7.2em minmax(0,1fr)}
 .prCard .prHead{padding-block:.42em}
 .prPerson strong{font-size:1.83em}
 .prDetails{gap:.5em}
 .prChange{font-size:1em}
 .prUnlock{padding-block:.34em}
 .prCard .sfXP small{display:none}
}
@media(max-width:420px){
 .prBody,.prBody:has(.prFit){grid-template-columns:5.4em minmax(0,1fr)}
 .prChange{font-size:.9em;gap:.35em}
 .prCard[data-kind=soldier] .prChange{font-size:.95em}
 .prCard .prHead{letter-spacing:.07em}
 .prPerson strong{font-size:1.58em}
 .prRow[data-wide] .prPerson strong{font-size:1.35em}
}
/* Incoming calls sit under the walking compass. The live region never takes aim or a button press. */
.playerNotice{
 --space:calc(var(--news-end) - var(--news-start));
}
.playerNotice .prCard{
 position:relative;left:clamp(calc(var(--news-start) - 50vw + 50%),0px,calc(var(--news-end) - 50vw - 50%));
 width:min(29em,var(--space));font-size:clamp(12px,min(1.09vw,1.93dvh),22px);
 --accent:var(--gold)
}
.playerNotice .prCard:is([data-kind=social],[data-kind=union],[data-kind=ready]){--accent:var(--ice)}
.playerNotice .prHead{padding:.51em .96em .48em 1.12em;letter-spacing:.09em}
.playerNotice .prHead b{font:.95em var(--label);letter-spacing:.075em;color:var(--text)}
.playerNotice .prHead b[aria-hidden]{font:1.24em/1 var(--reading);color:var(--accent)}
.playerNotice .prBody{padding:.56em .88em .61em 1em;grid-template-columns:4.25em minmax(0,1fr);gap:.82em}
.playerNotice .prBadge{height:4.25em;color:var(--accent);background:var(--rings),var(--grain),radial-gradient(ellipse,#253f53,#091522)}
.playerNotice .prBadge .pSymbol{height:60%;image-rendering:pixelated;filter:drop-shadow(0 .15em .09em #020812)}
.playerNotice .prBadge .uhBadge{width:86%}
.playerNotice .prBadge:after{content:'';position:absolute;inset:.25em;border:1px solid var(--accent);opacity:.63;
 clip-path:polygon(0 0,21% 0,21% 21%,79% 21%,79% 0,100% 0,100% 21%,79% 21%,79% 79%,100% 79%,100% 100%,79% 100%,79% 79%,21% 79%,21% 100%,0 100%,0 79%,21% 79%,21% 21%,0 21%)}
.playerNotice .prPerson strong{font-size:1.87em}
.playerNotice .prRow[data-wide] strong{font-size:1.53em}
.playerNotice .prPerson div{font-size:1em;text-transform:none}
.playerNotice .prUnlock{padding:.39em 1em .43em}
@media(max-height:500px),(max-width:680px){
 .playerNotice .prCard{font-size:clamp(11px,1.64vw,12px);width:min(26em,var(--space))}
 .playerNotice .prBody{grid-template-columns:3.25em minmax(0,1fr);gap:.68em;padding:.37em .68em .43em .8em}
 .playerNotice .prBadge{height:3.25em}
 .playerNotice .prHead,.playerNotice .prUnlock{padding:.32em .82em .36em}
 .playerNotice .prPerson strong{font-size:1.55em}
 .playerNotice .prRow[data-wide] strong{font-size:1.35em}
}
@keyframes prDrain{from{transform:scaleX(1)}to{transform:scaleX(0)}}
@media(prefers-reduced-motion:no-preference){
 body:not([data-steady],[data-reduced-motion]) .prCard:before{width:100%;transform-origin:left center;
 background:linear-gradient(90deg,var(--accent) 96%,var(--text));animation:prDrain var(--pr-duration) linear var(--pr-delay) both;
 animation-play-state:var(--pr-play,running)}
 body:not([data-steady],[data-reduced-motion]) .prChange strong{animation:prStamp ${UI_ENTER}s ease-out}
 body:not([data-steady],[data-reduced-motion]) .prUnlock{animation:prReveal ${UI_ENTER}s ease-out ${UI_ENTER}s backwards}
}
@keyframes prStamp{from{transform:scale(1.12);color:var(--text)}}
@keyframes prReveal{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
`;
