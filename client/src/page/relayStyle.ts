import { relayColors } from '../platform/relay.ts';
import { surfaceInk } from './starfarerSurface.ts';

export const relayStyle = `
#panel.view-paused.solRelay{
 padding: max(6px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));
 background:radial-gradient(ellipse closest-side,#040a15a6 40%,transparent 140%);isolation:isolate;
}
#panel.solRelay:before{content:"";position:absolute;z-index:-1;inset:50% 12% 0;
 background:radial-gradient(ellipse at 50% 100%,#adfffbab 0, #66eed543 2%,transparent 48%),repeating-conic-gradient(from -58deg at 50% 100%,#4aead92b 0deg,transparent .35deg 6deg);
 clip-path:polygon(0 0,100% 0,50.6% 100%,49.4% 100%);pointer-events:none}
#panel #pause.relay{
 ${surfaceInk}
 font-size:clamp(12px,min(1.24vw,2.14dvh),25px);width:min(88%,68em);height:min(82%,37em);
 color:var(--text);isolation:isolate;box-shadow:0 .5em 5em #061521ad;background:linear-gradient(130deg,#a8ffed,#316565 26%,#3c757e 62%,#acd9d7);
 padding:1px;letter-spacing:0;clip-path:var(--cut);
}
#panel #pause.relay[data-page="-1"]{width:min(84%,58em);height:min(72%,29em)}
#panel #pause.relay:before{inset:1px;background:linear-gradient(110deg,#132a36f7,#08141efc 62%,#0b2230fa)}
#pause.relay .rlKeys [data-watch]{border-color:var(--gold);box-shadow:inset .25em 0 var(--gold)}
#pause.relay .rlTop{height:5.6em;padding:.7em 1.5em;gap:1em;text-align:left;border-bottom:1px solid #427070;background:linear-gradient(100deg,#1b3740,#101f2c)}
#pause.relay .rlTop>svg{height:3.8em;flex:none;color:#f5c07c;filter:drop-shadow(0 0 6px #e9993e50)}
#pause.relay .rlTop>div{flex:auto}
#pause.relay .rlTop small,.relay .rlCommander,.relay .index,.relay .rlMeta{display:block;font:.83em/1.3 var(--reading);text-transform:uppercase;letter-spacing:.12em;color:#97dcd3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pause.relay .rlTop h2{font-size:2.6em;letter-spacing:.028em;padding-right:.2em}
.relay .rlCommander{color:var(--text);max-width:26%}
#pause.relay :is(#rlBack,.rlControl){background:var(--plate);min-height:max(40px,2.8em);padding:.4em 1.15em;color:var(--text);border:1px solid #64838c;box-shadow:var(--raised);text-transform:none}
#pause.relay .rlControl[aria-pressed=true]{background:#164746;border-color:#86f3dc;color:#d3fff3}
#pause .rlBody{position:relative;flex:1;min-height:0;display:flex;padding:1.14em;overflow:hidden}
.relay .rlKeys{width:100%;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:.85em}
#pause .rlKeys button{--tint:#81ead7;overflow:hidden;background:
 repeating-linear-gradient(0deg,#c2fff905 0 1px,transparent 1px 4px),
 radial-gradient(ellipse at 8% 50%,color-mix(in srgb,var(--tint) 12%, transparent),transparent 67%),
 linear-gradient(110deg,#0c222f,#101d2a);
 text-align:left;text-transform:none;align-items:center;justify-content:flex-start;gap:1.25em;padding:0 1.28em;
 border:1px solid #425f6b;box-shadow:inset 0 1px #b3fdff14;cursor:pointer}
#pause .rlKeys button:is(:hover,:focus-visible),#panel[data-pad] #pause .rlKeys button:focus{border-color:var(--tint);outline-color:var(--tint);outline-offset:-2px;box-shadow:inset 0 0 3em color-mix(in srgb,var(--tint) 12%,transparent)}
#pause .rlKeys button:before{content:'';position:absolute;left:0;top:25%;height:50%;width:.21em;background:var(--tint)}
#pause .rlKeys button:after{content:'';position:absolute;right:.8em;bottom:.85em;width:1.6em;height:.3em;background:repeating-linear-gradient(115deg,var(--tint) 0 .26em,transparent .26em .46em);opacity:.55}
#pause .rlKeys .seal{color:var(--tint);flex:none;width:24%;filter:drop-shadow(0 .14em .32em #030c11)}
#pause .rlKeys svg{width:100%;display:block}
#pause .rlKeys b{font:2em/1.08 var(--title);letter-spacing:.01em;text-transform:uppercase}
#pause .rlKeys small{display:block;margin-top:.35em;font:.95em/1.35 var(--label);color:#b9d1d8}
#pause .rlKeys .index{position:absolute;right:.9em;top:.75em;color:var(--tint)}
.relay .rlBase{display:flex;justify-content:center;gap:.26em;height:.45em;flex:none}
.relay .rlBase i{background:#649494;height:1px;width:1.66em}
.relay .rlBase i:nth-child(2){width:6em;background:#85ffde;box-shadow:0 0 .4em #67ecdf}
#pause.relay #pauseView2{width:100%;grid-template-columns:1.2fr .9fr 1fr;gap:.8em}
#pause.relay #pauseView2 [data-group=union]{order:-1}
#pause.relay .rlReader{display:grid;min-height:0;width:100%;grid-template-columns:minmax(0,36%) minmax(0,1fr);gap:1em}
#pause .rlList{display:flex;flex-direction:column;gap:.45em;overflow:auto;padding:.12em}
#pause .rlList button{flex:none;align-items:flex-start;flex-direction:column;text-transform:none;text-align:left;min-height:44px;gap:.45em;border:1px solid #496471;background:#122837;padding:.84em 1em;width:100%;overflow-wrap:anywhere}
#pause .rlList button[aria-pressed=true]{background:#184847;border-color:#84e5d1}
#pause .rlList small{color:#afcdd7;font:.85em var(--reading);text-transform:uppercase}
#pause .rlList button[data-new] small{color:#ffcb7f}
#pause .rlDetails{overflow:auto;min-height:0;flex:1;box-shadow:var(--socket);background:#06152099;padding:1.65em 2em;overflow-wrap:anywhere;text-align:left}
#pause .rlDetails h3{font-size:2em;color:var(--text);margin:.52em 0}
#pause .rlDetails p{white-space:pre-wrap;line-height:1.58;color:#c9dde3}
#pause .rlDetails .rlMeta{color:var(--gold);white-space:normal}
#pause .rlDetails small{display:block;color:var(--muted);font:.9em/1.54 var(--label);margin-top:1.25em}
#pause .rlEmpty{margin:auto;text-align:center;max-width:34em}
#pause .rlEmpty svg{height:5em;color:var(--ice)}
#pause .rlEmpty h3{font-size:2.15em;margin:.3em 0}
#pause .rlBook{display:flex;flex-direction:column;flex:1;min-height:0;gap:.8em}
#pause .rlBook .rlDetails{text-align:center;align-content:safe center}
#pause .rlBook .rlDetails h3{font-size:2.6em;color:#ffdbab}
#pause .rlRibbon{display:flex;gap:.6em;justify-content:center;align-items:center}
#pause .rlRibbon>*{flex:1}
#pause .rlRibbon span{font:1em var(--reading);text-align:center;flex:.6}
#pause .rlRibbon button{white-space:nowrap}
#pause .rlBook [data-honor]{box-shadow:inset 0 0 3em #efb96644}
#panel.solRelay:has([inert]){background:none}
#envoy[data-relay]{inset:7% max(7%,env(safe-area-inset-right)) 9% max(7%,env(safe-area-inset-left));max-width:72em;margin:auto;display:block;border:1px solid #7cdad0;box-shadow:0 .4em 3em #03081180}
#envoy[data-relay] .evDesk{height:100%;font-size:clamp(10px,min(1.68cqw,1.96cqh),28px);border:0;padding:0}
#envoy[data-relay] .evInner{width:100%;padding:0 4% 1em}
#envoy[data-relay] .evBanner{padding:.8em 4%;margin:0 -4%}
#envoy[data-relay] #evExit{position:static;margin-left:auto;min-height:max(40px,2.8em);white-space:nowrap}
#envoy[data-relay] .evFlag{width:4.5em}
#envoy[data-relay] .evOffice h2{font-size:2.3em}
@media(max-height:545px),(max-width:815px){
 #panel #pause.relay,#panel #pause.relay[data-page="-1"]{width:93%;height:92%}
 #pause.relay .rlTop{height:4.4em;padding:.35em 1em}
 #pause.relay .rlTop h2{font-size:2em}
 #pause.relay .rlTop>svg{height:3em}
 #pause .rlKeys b{font-size:1.65em}
 #pause .rlKeys button{padding:.8em;gap:.74em}
 #pause .rlKeys .index,#pause .rlKeys button:after{display:none}
 #pause .rlBody{padding:.55em}
 #pause .rlKeys,#pause .rlBook{gap:.45em}
 #pause .rlDetails{padding:1em}
 #pause.relay #pauseView2{grid-template-columns:1fr 1fr;grid-template-rows:100%;overflow:auto}
 #pause.relay #pauseView2 [data-group=union]{grid-row:1 / span 2;max-height:100%}
 #pause.relay #pauseView2 [data-group=game]{grid-column:2;grid-row:2;min-height:12em}
 #pause.relay .rlControl{padding:.35em .5em}
 #envoy[data-relay]{inset:4% 5%}
}
@media(max-height:360px),(max-width:660px){
 #pause .rlKeys small,.relay .rlCommander{display:none}
 #pause .rlKeys .seal{width:21%}
 #pause .rlKeys button{padding:.45em}
 #pause .rlKeys b{font-size:1.44em}
}
/* The light from each physical key continues through the open panel. */
${relayColors.map((tone, i) => `#pause.relay[data-page="${i}"],#pause.relay .rlKeys button[data-key="${i}"]{--tint:${tone}}`).join('\n')}
#pause.relay .rlTop>div{min-width:0}
#pause.relay .rlTop h2{white-space:nowrap}
#pause.relay .rlTop #rlBack{flex:none}
#pause.relay:not([data-page="-1"]) .rlTop{
 background:repeating-linear-gradient(122deg,#ffffff04 0 1px,transparent 1px 9px),linear-gradient(100deg,color-mix(in srgb,var(--tint) 17%,#0a1622),#101f2c 69%);
 border-color:color-mix(in srgb,var(--tint) 55%,#0a1526)}
#pause.relay:not([data-page="-1"]) .rlTop :is(svg,small){color:var(--tint);filter:none}
#panel #pause.relay[data-page="-1"]{width:min(87%,61em);height:min(76%,31em)}
#pause.relay .rlKeys{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
#pause.relay .rlKeys button{
 border-color:color-mix(in srgb,var(--tint) 37%,#132736);
 background:radial-gradient(ellipse at 11% 46%,color-mix(in srgb,var(--tint) 21%,transparent),transparent 64%),
 var(--etch,linear-gradient(transparent,transparent)),linear-gradient(115deg,color-mix(in srgb,var(--tint) 8%,#091623),#0a1725);
 padding:0 1.28em 0 .8em;gap:.85em;isolation:isolate}
#pause.relay .rlKeys button[data-key="0"]{--etch:repeating-linear-gradient(90deg,#76ffd008 0 1px,transparent 1px 1.8em),repeating-linear-gradient(0deg,#76ffd008 0 1px,transparent 1px 1.8em)}
#pause.relay .rlKeys button[data-key="1"]{--etch:repeating-linear-gradient(60deg,#c399ff09 0 1px,transparent 1px 1.7em),repeating-linear-gradient(-60deg,#c399ff09 0 1px,transparent 1px 1.7em)}
#pause.relay .rlKeys button[data-key="2"]{--etch:repeating-radial-gradient(circle at 17% 51%,transparent 0 1.85em,#edb4530c 1.85em calc(1.85em + 1px))}
#pause.relay .rlKeys button[data-key="3"]{--etch:repeating-linear-gradient(0deg,#9ce7ff08 0 1px,transparent 1px .48em)}
#pause.relay .rlKeys .seal{width:27%;position:relative;padding:.44em;filter:drop-shadow(0 0 .65em color-mix(in srgb,var(--tint) 21%,transparent))}
#pause.relay .rlKeys .legend{display:block;width:64%;min-width:0}
#pause.relay .rlKeys b{display:block;line-height:1.1;white-space:nowrap}
#pause.relay .rlKeys small{font-size:.91em;line-height:1.22;color:#c6d4dc}
#pause.relay .rlKeys .index{font:1em var(--reading);opacity:.85;right:.72em;top:.55em}
#pause.relay .rlKeys .rlStat{display:block;color:var(--tint);margin-top:.68em;letter-spacing:.065em;text-transform:uppercase;font:.83em/1.24 var(--reading)}
#pause.relay .rlKeys #rlCount[data-new]{color:#ffcf7c}
#pause.relay .rlKeys #rlCount[data-new]:before{content:'';display:inline-block;width:.57em;height:.57em;background:currentColor;vertical-align:.08em;transform:rotate(45deg);margin:0 .62em 0 .13em}
#pause.relay .rlKeys button:is(:hover,:focus-visible),#panel[data-pad] #pause.relay .rlKeys button:focus{border-color:var(--tint);outline:2px solid var(--tint);outline-offset:-2px;
 box-shadow:inset 0 0 3.5em color-mix(in srgb,var(--tint) 17%,transparent)}
#pause.relay .rlKeys button:is(:hover,:focus-visible) .seal{color:#fff}
#pause.relay .rlKeys button:before{height:69%;top:15%;width:.23em}
#pause.relay .rlBase i:nth-child(2){background:var(--tint,#85ffde);box-shadow:0 0 .55em var(--tint,#85ffde)}
#pause.relay [data-group=union] .soList{background:radial-gradient(ellipse at 20% 0,#173940,transparent 55%),#091826;border-color:#548c82}
#pause.relay [data-group=union] .soHeading h3{color:var(--tint)}
#pause.relay [data-notice=post]:enabled{border-color:#69c8b3;background:#12433e;color:#bdf8e3}
#pause.relay #pauseView2{grid-template-columns:minmax(0,1.16fr) minmax(0,.9fr) minmax(0,1fr)}
#pause.relay .soList{overscroll-behavior:contain}
#pause.relay .soList:focus-visible,#pause.relay .rlDetails:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
#pause.relay .rlBook .rlDetails{background:radial-gradient(ellipse at center,#3d302690 0,transparent 74%),linear-gradient(110deg,#0a151f,#191f23 58%,#0b151d);border:1px solid #8b7150a8}
#pause .rlMonument{color:#f7c179;margin:0 auto .8em;width:5em}
#pause .rlMonument svg{display:block}
#pause .rlLedger{width:5em;height:1.7em;border-inline:.24em solid #ffc17d;background:repeating-linear-gradient(0deg,#efbd7c 0 1px,transparent 1px .56em);margin:0 auto 1em}
#pause .rlTrack{display:flex;width:63%;margin:0 auto 1.5em;gap:.2em}
#pause .rlTrack i{height:.33em;background:#76634d}
#pause .rlTrack i[data-elapsed=true]{background:#ffd389;box-shadow:0 0 .6em #ffb1516b}
#pause.relay .rlBook .rlDetails .rlMeta{letter-spacing:.17em}
#pause.relay .rlBook .rlEmpty svg{color:var(--tint);opacity:.84}
#pause.relay .rlBook .rlDetails[data-honor]{box-shadow:inset 0 0 5.2em #efb96648;border-color:#f1ca90}
#pause.relay .rlBook .rlControl[aria-pressed=true],#pause.relay .rlBook #rlPlay:enabled{color:#ffdead;border-color:#d29a5c;background:#423322}
#pause.relay .rlBook .rlControl:disabled{opacity:.52}
#pause .rlMail{width:100%;display:flex;flex-direction:column;gap:.7em;min-height:0}
#pause .rlFilters{display:flex;gap:.55em}
#pause .rlFilters .rlControl{gap:.85em;justify-content:space-between}
#pause .rlFilters .rlControl span{font:.93em var(--reading)}
#pause .rlFilters button[aria-pressed=true]{color:#d6edff;background:#163957;border-color:var(--tint)}
#pause .rlMail .rlReader{flex:1;grid-template-rows:minmax(0,1fr)}
#pause .rlMail .rlList button{border-left:.23em solid var(--mailInk);gap:.5em;min-height:4.6em;height:auto}
#pause .rlMail [data-kind=conquest]{--mailInk:var(--tint)}
#pause .rlMail [data-kind=delivery]{--mailInk:#d3adff}
#pause .rlMail .rlList button[aria-pressed=true]{background:#1b374e;border-color:var(--mailInk)}
#pause .rlMail .rlList button small{display:flex;align-items:center;width:100%;gap:.6em;color:var(--mailInk)}
#pause .rlNew{background:#ffca79;color:#242322;padding:.1em .24em}
#pause .rlMail time{font:.96em var(--reading);color:#bbcddc;margin-left:auto}
#pause .rlMail .rlDetails{background:linear-gradient(130deg,#102637,#0a1723 70%);border:1px solid #31526b;align-content:safe center}
#pause .rlMail .rlDetails[data-kind]{align-content:start}
#pause .rlMail .rlDetails h3{margin-bottom:.24em}
#pause .rlMail .rlDetails p{margin-top:1em}
#pause .rlMail .rlDispatch{display:flex;flex-wrap:wrap;gap:.5em;text-transform:uppercase;color:var(--mailInk);font:.93em var(--reading);border-bottom:1px solid #416079;padding-bottom:.87em}
#pause .rlMail .rlEmpty svg{color:var(--tint);height:4.6em}
#envoy[data-relay][data-market=atelier]{border-color:#b59bd9;--trim:#ad8ed0}
#envoy[data-relay][data-market=atelier] .evBanner{background:repeating-linear-gradient(52deg,#dda9ff09 0 1px,transparent 1px 1.36em),linear-gradient(95deg,#382b4b,#111d2c 74%);border-color:#a48ec5}
#envoy[data-relay][data-market=atelier] .evLabel{color:${relayColors[1]}}
#envoy[data-relay][data-market=atelier] .mkTile{background:radial-gradient(ellipse at 50% 80%,#53456b,#151d2c 83%)}
#envoy[data-relay][data-market=atelier] .mkBay{background:var(--grain),radial-gradient(ellipse at 50% 85%,#72549873,transparent 72%),linear-gradient(145deg,#0b1420,#222538)}
#envoy[data-relay][data-market=atelier] .mkBay[data-kind=outfit]:after{border-color:#dbb7ff;box-shadow:0 0 .9em #ce9ce8;background:#c49de147}
@media(max-height:545px),(max-width:815px){
 #panel #pause.relay[data-page="-1"]{width:min(92%,61em);height:89%}
 #pause.relay .rlKeys button{padding:0 .77em 0 .45em;gap:.57em}
 #pause.relay .rlKeys .seal{padding:.28em;width:25%}
 #pause.relay .rlKeys .legend{width:70%}
 #pause.relay .rlKeys small{display:none}
 #pause.relay .rlKeys [data-watch] small{display:block;font-size:.9em}
 #pause.relay .rlKeys .rlStat{font-size:.94em}
 #pause.relay .rlMail{gap:.36em}
 #pause.relay .rlDetails h3{font-size:1.7em}
 #pause.relay .rlBook .rlDetails h3{margin:.29em 0}
 #pause.relay .rlDetails small{margin-top:.45em}
 #pause.relay .rlMonument,#pause.relay .rlLedger{display:none}
 #pause.relay .rlTrack{margin:.1em auto .65em}
 #pause .rlEmpty svg{height:3.3em}
 #pause.relay #pauseView2{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:max-content max-content;overflow:auto;align-content:start}
 #pause.relay #pauseView2 [data-group]{min-height:max-content;max-height:none;grid-column:2}
 #pause.relay #pauseView2 [data-group=union]{grid-row:1/span 2;grid-column:1}
 #pause.relay #pauseView2 .soList{flex:none;overflow:visible}
 #pause .rlMail .rlList button small time{display:none}
 #pause .rlMail .rlList button{padding:.58em .65em}
 #pause .rlMail .rlDetails{padding:.85em 1em}
 #pause .rlMail .rlDetails p{margin-top:.58em}
 #pause .rlMail .rlDetails .rlEmpty svg{height:3em}
 #pause.relay .rlFilters .rlControl{padding:.32em .75em;min-height:3em}
}
@media(max-height:365px),(max-width:630px){
 #pause.relay .rlKeys .rlStat{font-size:.78em}
 #pause.relay .rlKeys .legend b{font-size:1.35em}
 #pause .rlMail .rlList button{min-height:4.3em}
 #pause.relay .rlBook{gap:.32em}
 #pause.relay .rlBook .rlControl{min-height:2.8em}
 #pause.relay .rlRibbon{gap:.28em}
}

/* Focus and the current selection remain distinguishable with a pad or keyboard. */
#panel #pause.relay .rlFilters .rlControl[aria-pressed=true]{background:#143459;color:#d1efff;border-color:var(--tint);box-shadow:inset 0 -3px var(--tint)}
#panel #pause.relay .rlBook .rlControl[aria-pressed=true]{background:#473729;color:#ffdeb4;border-color:var(--tint);box-shadow:inset 0 -3px var(--tint)}
#panel #pause.relay .rlControl:focus-visible{outline:2px solid #f3f5f7;outline-offset:-4px}
#panel #pause.relay .rlBook #rlPlay:enabled{color:#ffdead;border-color:#d29a5c;background:#423322}
#panel #pause.relay .rlMail .rlList button{min-width:0;align-items:stretch}
#panel #pause.relay .rlMail .rlList button b{max-width:100%;white-space:normal}
#panel #pause.relay .rlTop>svg{width:4.4em}
#panel #pause.relay[data-page="-1"] .rlTop>svg{width:3.8em}
@media(max-height:585px) and (min-aspect-ratio:4/3){
 #envoy[data-relay][data-market=atelier] .evDesk{--hero:clamp(7em,32cqh,14em);--stock:clamp(5.4em,21.8cqh,9.3em)}
 #envoy[data-relay][data-market=atelier] .evBanner{padding-block:.35em}
 #envoy[data-relay][data-market=atelier] .evOffice h2{font-size:2em}
 #envoy[data-relay][data-market=atelier] .evFlag{width:3.6em}
 #envoy[data-relay][data-market=atelier] #evBoard:has(.mkProduct){display:grid;grid-template-columns:minmax(0,45fr) minmax(0,55fr);grid-template-rows:auto auto 1fr auto;column-gap:1em;padding-top:.7em}
 #envoy[data-relay] .evManifest{grid-area:1/1;align-self:start;padding-block:0 .45em}
 #envoy[data-relay][data-market=atelier] .evRail{grid-area:2/1;padding:.6em 0}
 #envoy[data-relay] .evRail h3{font-size:1.43em}
 #envoy[data-relay] .evRail>div{font-size:.94em}
 #envoy[data-relay] .mkStrip{grid-area:3/1/5/2;grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:max-content;align-content:start;margin-bottom:0}
 #envoy[data-relay] .mkProduct{grid-area:1/2/4/3;align-self:stretch;display:flex;flex-direction:column}
 #envoy[data-relay] .mkLine{padding:.45em .7em}
 #envoy[data-relay] .mkLine h3{font-size:1.65em}
 #envoy[data-relay] .mkFacts{font-size:.94em;padding:.47em .55em}
 #envoy[data-relay] .mkBay{flex:1 0 var(--hero)}
 #envoy[data-relay] .evActions{grid-area:4/2;margin:0;padding:.55em 0 0}
 #envoy[data-relay][data-market=atelier] .evActions button{min-height:max(40px,3.6em)}
}
`;
