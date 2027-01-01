import { kit } from '../platform/kitSurface.ts';
import { surfaceInk } from './starfarerSurface.ts';

export const chatStyle = `
#chatOpen,#chatCard{
 ${surfaceInk}
 box-sizing:border-box;color:${kit.text};font:clamp(14px,1.18vw,18px)/1.35 Space;
 border:1px solid;border-color:var(--edge);box-shadow:var(--raised);padding:0;background:var(--plate)
}
#chatOpen{
 --unit:min(.130208333vw,.23148148dvh);
 position:absolute;z-index:2;display:flex;align-items:center;
 left:calc(env(safe-area-inset-left) + max(13px,13*var(--unit)));
 top:max(var(--below,0px),env(safe-area-inset-top) + max(64px,64*var(--unit)));
 font:13px DM;min-height:36px;gap:.5em;padding:0 .65em;text-transform:uppercase;cursor:pointer
}
#chatOpen[hidden],#chatOpen:has(+dialog[open]),#chatCard [hidden]{display:none!important}
/* The three squad rows end at 152 on the field grid. Keep the stick's full radius free below. */
#chatOpen[data-here=mission]{
 left:calc(env(safe-area-inset-left) + 119*var(--unit));
 top:calc(env(safe-area-inset-top) + 163*var(--unit))
}
#chatOpen kbd{font:12px DM;color:${kit.gold};border:1px solid #be934d99;padding:.12em .3em}
#chatCard{
 --gap:max(8px,env(safe-area-inset-left));--room:min(26em,calc(var(--visible,100dvh) - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 16px));
 position:fixed;top:auto;right:auto;left:var(--gap);bottom:max(env(safe-area-inset-bottom),var(--lift,8px));
 margin:0;width:min(33em,calc(100vw - var(--gap) - max(8px,env(safe-area-inset-right))));
 max-width:none;max-height:none;height:var(--room);background:#09121ef7;
 box-shadow:var(--raised),0 10px 56px #000a;overflow:hidden;container-type:size
}
#chatCard[open]{display:flex;flex-direction:column}
#chatCard::backdrop{background:#02091345}
#chatCard *{box-sizing:border-box}
#chatCard button{
 display:flex;align-items:center;justify-content:center;min-height:2.35em;padding:.3em .75em;cursor:pointer;
 text-transform:uppercase;letter-spacing:.04em;font:.85em DM;box-shadow:var(--raised);border:1px solid;
 background:var(--plate);border-color:var(--edge);color:${kit.text}
}
#chatCard :is(input,button):focus-visible,#chatOpen:focus-visible{outline:2px solid ${kit.ice};outline-offset:-2px}
#chatCard button:disabled,#chatCard button[aria-disabled=true]{opacity:.51;cursor:default}
#chatCard :enabled:hover,#chatOpen:hover{filter:brightness(1.14)}
#chatCard .sfTop,#chatCard nav,#chatCard form,#chatCard footer,#chatTools{
 display:flex;align-items:center;gap:.5em;padding:.52em .75em;flex:none
}
#chatCard .sfTop{background:var(--grain),var(--plate);border-bottom:1px solid ${kit.line};padding-block:.37em}
#chatCard h2{display:flex;align-items:center;gap:.4em;font:1.45em/1 Barlow;margin:0;letter-spacing:.04em;text-transform:uppercase}
#chatCard .sfWing{display:flex;align-items:center;justify-content:center;flex:1;gap:.5em;color:#69879d}
#chatCard .sfWing:before,#chatCard .sfWing:after{content:'';height:1px;flex:1;background:var(--rail)}
#chatCard .sfWing svg{width:2em;height:1.5em}
#chatOpen svg,#chatCard h2 svg{width:1.2em;height:1.2em;color:${kit.ice}}
#chatCard nav{gap:0;background:#0e1c2a;border-bottom:1px solid ${kit.line};padding:0}
#chatCard nav button{flex:1;min-height:2.95em;white-space:nowrap;gap:.3em;box-shadow:none;background:transparent;border:0;border-right:1px solid #263a4d}
#chatCard nav [aria-pressed=true]{background:linear-gradient(${kit.tab.join(',')});color:${kit.tabText};box-shadow:inset 0 -2px ${kit.underline}}
#chatLog{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#668093 #0c1823;padding:.52em .72em;box-shadow:var(--socket);touch-action:pan-y}
#chatLog p{display:flex;align-items:baseline;gap:.55em;font:inherit;color:inherit;margin:0;padding:.32em .1em;line-height:1.38;overflow-wrap:anywhere}
#chatLog p+p{border-top:1px solid #44627c32}
#chatLog p>span{min-width:0;unicode-bidi:isolate}
#chatLog time,#chatCard output{font:.76em DM;color:${kit.muted};flex:none}
#chatLog button,#chatLog strong{
 display:inline;box-shadow:none;padding:.03em .16em 0 0;background:none;font:inherit;color:${kit.gold};min-height:0;
 border:0;letter-spacing:0;text-transform:none;text-decoration:underline;text-underline-offset:.25em;text-decoration-color:#c39650a1
}
#chatLog strong{color:${kit.ice};text-decoration:none}
#chatLog .chatEmpty{display:flex;align-items:center;justify-content:center;min-height:100%;text-align:center;color:${kit.muted}}
#chatCard form{padding-top:.35em}
#chatCard #chatLine{
 flex:1;min-width:0;font:max(16px,1em) Space;padding:.4em .55em;height:2.42em;color:${kit.text};
 border:1px solid ${kit.line};border-radius:0;background:#040d16;box-shadow:var(--socket);user-select:text
}
#chatCard #chatLine::placeholder{font:inherit;color:${kit.muted}}
#chatCard #chatSend{height:2.85em;background:linear-gradient(${kit.action.join(',')});color:${kit.actionText};border-color:${kit.actionEdge.join(' ')}}
#chatCard footer{color:#bad0df;justify-content:space-between;border-top:1px solid ${kit.line};padding-block:.32em;font:.86em/1.2 Space;min-height:2.5em}
#chatCard #chatMuted{font:.94em DM;text-transform:none;flex:none}
#chatCard #chatTools{background:#122339;gap:.42em;flex-wrap:wrap;max-height:44%;overflow:auto}
#chatTools span{flex:1;overflow-wrap:anywhere}
#chatCard [data-danger]{color:#ffb394}
@media(pointer:coarse){#chatOpen kbd{display:none}#chatOpen{min-height:42px}#chatCard button{min-height:38px}#chatLog button{min-height:26px}}
@container (max-height: 255px){
 #chatCard .sfTop{display:none}#chatCard #chatSmallClose{display:flex}
 #chatCard nav button,#chatCard button{min-height:28px}
 #chatCard footer{min-height:1.7em;font-size:12px;padding-block:.1em}
 #chatCard form,#chatCard #chatTools{padding-block:.15em}
 #chatLog{padding-block:.12em}
}
@container (min-height: 256px){#chatCard #chatSmallClose{display:none}}
@container (min-height: 256px) and (max-height: 336px){
 #chatCard:has(#chatTools[data-radio]) .sfTop{display:none}
 #chatCard:has(#chatTools[data-radio]) #chatSmallClose{display:flex}
}
@container (max-width: 370px){#chatCard output{display:none}#chatCard nav button{font-size:11px;padding-inline:3px}}
`;
