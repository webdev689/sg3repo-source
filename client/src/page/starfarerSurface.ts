import { kit } from '../platform/kitSurface.ts';
// Shared finishes for the field kit and the credential. Leave the pixel art and its palettes untouched.
export const starfarerSurface = `
#pause {
 --plate:linear-gradient(114deg,#c5dfef0d 0 14%,transparent 31%),linear-gradient(167deg,${kit.plate[0]},${kit.plate[1]} 53%,${kit.plate[2]});
 --edge:${kit.edge.join(' ')};
 --raised:inset 0 1px ${kit.gleam},inset 1px 0 #a9c7e010,inset 0 -2px #03091388,0 1px 0 #000a,0 .35em .52em -.2em #010611b5;
 --socket:inset 0 0 0 1px #060d17,inset 0 .18em .43em #01050a99,0 1px #abc6dc42;
 --teeth:repeating-linear-gradient(115deg,currentColor 0 .23em,transparent .23em .44em);
 --rings:radial-gradient(circle closest-side,transparent 0 66%,#b6dbf22e 66.25% 66.7%,transparent 67% 86%,#a5cce32e 86.3% 86.8%,transparent 87% 90%,#a8d1eb2b 90.25% 90.7%,transparent 91%);
 --rail:linear-gradient(90deg,${kit.rail[0]},${kit.rail[1]} 55%,${kit.rail[2]});
 --grain:repeating-linear-gradient(0deg,${kit.grain} 0 1px,transparent 1px 3px)
}
#pause:is(:has(#pauseView3),.fo,.cmScreen):before{background:radial-gradient(ellipse at 12% 0,#213344,transparent 60%),linear-gradient(135deg,#0c1825,#07101b 70%,#122335)}
#pause:is(:has(#pauseView3),.fo,.cmScreen) header{background:var(--grain),linear-gradient(115deg,${kit.header[0]},${kit.header[1]} 45%,${kit.header[2]});box-shadow:inset 0 1px #c6e6ff44}
#pause:is(:has(#pauseView3),.fo) nav{background:linear-gradient(${kit.nav[0]},${kit.nav[1]});border-color:#030811;box-shadow:0 1px #415466,0 .25em .6em #0106118c}
#pause:is(:has(#pauseView3),.fo) :is(.pTab[aria-current],.pTab[aria-selected=true]){
 background:linear-gradient(109deg,#ffc98217,transparent 74%),linear-gradient(${kit.tab[0]},${kit.tab[1]});
 color:${kit.tabText};text-shadow:0 2px 1px #100a04;box-shadow:inset 0 1px #bd915764,inset 0 -3px ${kit.underline},inset 0 -.15em .54em #eca3441e
}
#pause :is(#pauseView0,#pauseView1){background:repeating-linear-gradient(127deg,transparent 0 4px,#abc9e405 4px 5px)}
#pause :is(#pauseView0,#pauseView1,.foBody) .pLine h3{display:flex;align-items:center;gap:.4em;text-shadow:0 2px 1px #020a13}
#pause :is(#pauseView0,#pauseView1,.foBody) .pLine h3:before{
 content:'';height:.68em;width:.14em;background:linear-gradient(${kit.slash[0]},${kit.slash[1]});transform:skewX(-11deg);margin-left:.08em
}
#pause :is(#pauseView0,#pauseView1,.foBody) .pLine>i,#pause .sfTraits>h3:after{background:var(--rail);box-shadow:0 1px #020d18}
#pause .sfProfile,#pause .ccProfile,#pause .ccPlate,#pause .ccLatest,#pause .ccReport,#pause .sfWeapon,#pause .sfItem,#pause #pauseView0 :is(.pEquip,.pSlot):not(.pEmpty,[aria-pressed=true],span){
 border:1px solid;border-color:var(--edge);box-shadow:var(--raised);background:var(--plate)
}
#pause .sfProfile{background:linear-gradient(118deg,#192c3f,#0e1a29)}
#pause .sfHero{background:var(--plate);box-shadow:inset 0 1px #aac9e52e}
#pause :is(.sfPhoto,.sfMini){filter:drop-shadow(0 .14em .12em #0007)}
#pause .sfHero .pTrack{box-shadow:0 0 0 .12em #06101b,0 .12em .02em .12em #bcdffa35}
#pause .sfHero .pTrack b{background:linear-gradient(var(--fill) 47%,#020c1f17 50%),var(--fill)}
#pause .sfHero .sfProgress{background:#09121d;box-shadow:0 0 0 .11em #07101a,0 .1em 0 .11em #d1f0ff36}
#pause .sfHero .sfProgress i{background:linear-gradient(#293c4d,#41566a)}
#pause .sfHero .sfProgress i.filled{background:linear-gradient(#ffe5ab,#ffba60 60%,#f7a74c);box-shadow:inset 0 1px #fff4d4,0 0 .64em #faae4d33}
#pause :is(.sfProfile,.ccProfile) .pDock{border-color:#070d14 #587384 #526a7f}
#pause :is(.sfProfile,.ccProfile) .pDock:after{
 content:'';position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 .33em .65em #020815aa,inset 0 -.48em 1.25em #040a15b3;
 background:radial-gradient(ellipse 75% 79% at 50% 38%,transparent 52%,#060d18a8)
}
#pause .sfPennant{
 position:absolute;top:0;left:1.06em;width:3.06em;padding:.39em .32em .85em;z-index:1;
 background:linear-gradient(90deg,#273c50,#101e31 22%,#162639 76%,#33465b);
 clip-path:polygon(0 0,100% 0,100% 80%,50% 100%,0 80%);box-shadow:inset 0 .2em .34em #02081599
}
#pause .sfPennant svg{display:block;width:100%;filter:drop-shadow(0 2px 1px #0009)}
#pause .sfOrigin{background:var(--plate)}
#pause .sfCondition{background:linear-gradient(100deg,#153034,#0b1724 78%);box-shadow:inset 0 2px 4px #02071075;border-color:#070f19}
#pause .sfCondition.damaged{background:linear-gradient(100deg,#412a2c,#0c1824 80%)}
#pause :is(#sfOpen,#sfGunOpen,#ccOpen,#ccLogOpen,.foAction),#pause :is(#sfClose,#sfGunClose,#sfItemClose,#ccClose,#ccLogClose,#pTagsClose,#soClose,#foClose,#cmBack,#cmRetry,#cmDelete){box-shadow:var(--raised);border-color:var(--edge);background:var(--plate)}
#pause :is(#sfOpen,#sfGunOpen,#ccOpen,#ccLogOpen,.foAction){
 border-color:${kit.actionEdge.join(' ')};background:linear-gradient(116deg,#32827833,transparent 80%),linear-gradient(${kit.action[0]},${kit.action[1]});
 color:${kit.actionText};text-shadow:0 1px 1px #021016
}
#pause :is(#sfOpen,#sfGunOpen,#ccOpen,#ccLogOpen,.foAction):active,#pause :is(#sfClose,#sfGunClose,#sfItemClose,#ccClose,#ccLogClose,#pTagsClose,#soClose,#foClose,#cmBack,#cmRetry,#cmDelete):active{box-shadow:var(--socket);transform:translateY(1px)}
#pause #pauseView0 .pGrid span.pSlot{background:#091422;box-shadow:var(--socket)}
#pause #pauseView0 .pInspect{background:linear-gradient(108deg,${kit.socket[0]},${kit.socket[1]});box-shadow:var(--socket)}
#pause #pauseView0 .pWeapon:not(.pEmpty,[aria-pressed=true]){
 background:var(--rings),radial-gradient(ellipse at 50% 42%,#53708380,transparent 74%),var(--grain),var(--plate)
}

#pause #pauseView0 .pWeapon .pGun{filter:brightness(1.12) drop-shadow(0 1px #a5c5cf55) drop-shadow(.13em .24em .16em #020612bd)}
#pause #pauseView0 :is(.pTool,.pSlot) :is(.pLoot svg,.pObject,.pFrag){filter:drop-shadow(0 .16em .1em #0009)}
#pause #pauseView0 :is(.pEquip,.pSlot)[aria-pressed=true]{
 border-color:var(--gold);box-shadow:inset 0 0 0 1px #ffc266,var(--raised),0 0 .58em #f8bc551f;
 background:var(--grain),linear-gradient(109deg,${kit.slot[0]},${kit.slot[1]})
}
#pause #pauseView0 .pWeapon[aria-pressed=true]{
 background:var(--rings),radial-gradient(ellipse at 45% 50%,#806849,#463b33 64%,#2c2726)
}
#pause #pauseView0 .pWeapon:not(.pEmpty) .pGunName strong{text-shadow:0 2px #050b1180}
#pause #pauseView0 .pTool b{padding:.12em .23em;background:#091624ad;color:var(--gold)}

/* The illuminated bay sits behind the weapon and its four live readouts. */
#pause :is(.sfWeapon,.foBay){
 --grid:${kit.grid};
 background:linear-gradient(90deg,#06111dcc,transparent 18% 82%,#06111db5),
  linear-gradient(#04102299,transparent 29% 62%,#07121ecc 83%),
  repeating-linear-gradient(0deg,var(--grid) 0 1px,transparent 1px 1.48em),
  repeating-linear-gradient(90deg,var(--grid) 0 1px,transparent 1px 1.48em),
  linear-gradient(115deg,transparent 14%,#b7d9ff0a 14.2%,#c7eaff03 34%,transparent 34.2% 36%,#addefd07 36.2%,transparent 43%),
  radial-gradient(ellipse at 49% 38%,${kit.rack[0]},${kit.rack[1]} 46%,${kit.rack[2]} 81%);
 box-shadow:inset 0 0 0 .18em #030c16bb,inset 0 0 1.2em #020a14,0 .18em .48em #0009
}
#pause .sfWeapon h2{text-shadow:0 .07em .1em #040c16;z-index:1}
#pause .sfRack{position:relative;min-height:0}
#pause .sfRack:before{
 content:'';position:absolute;inset:-22% 0 0;pointer-events:none;
 background:var(--rings);
 mask:linear-gradient(90deg,transparent 32%,#000 48% 52%,transparent 68%),linear-gradient(transparent 16%,#000 39% 69%,transparent 87%)
}
#pause .sfRack:after{
 content:'';position:absolute;inset:15% 3% 21%;opacity:.62;pointer-events:none;
 background:repeating-linear-gradient(0deg,#b4d0de 0 1px,transparent 1px .61em) 0 center/.3em 100%,
 repeating-linear-gradient(0deg,#b4d0de 0 1px,transparent 1px .61em) right center/.3em 100%,
 linear-gradient(#deedfb,#deedfb) left center/.74em 2px,linear-gradient(#deedfb,#deedfb) right center/.74em 2px;
 background-repeat:no-repeat
}
#pause .sfNumbers{position:relative;box-shadow:0 -.22em .5em #02091278,inset 0 1px #c2def31c,inset 0 -2px #06121fd6}
#pause .sfSocket{
 width:3.28em;aspect-ratio:1;flex:none;display:grid;place-items:center;box-shadow:var(--socket);
 background:linear-gradient(135deg,#091523,#162438);border-radius:.2em
}
#pause .sfItem strong{background:#091624bd;padding:.12em .24em;border-radius:.14em}
#pause .sfItem.sfVacant{background:repeating-linear-gradient(125deg,#8fb5d807 0 1px,transparent 1px 6px),linear-gradient(#111f2e,#0c1824);border-color:#263846;box-shadow:var(--socket);color:var(--muted)}
#pause .sfVacant .sfSocket{opacity:.58;filter:grayscale(.7)}

#pause .sfNumbers:before{
 content:'';position:absolute;left:36%;right:36%;top:-.26em;height:.24em;
 background:linear-gradient(90deg,transparent,#b9deed88 18% 82%,transparent);
 clip-path:polygon(0 100%,.26em 0,calc(100% - .26em) 0,100% 100%)
}
/* Inset service credential and the facing page of field notes. */
#pause .sfWing{display:flex;align-items:center;justify-content:center;width:27%;gap:.72em;position:absolute;left:50%;transform:translateX(-50%);color:#afc3d3}
#pause .sfWing .crest{width:2em;flex:none;filter:drop-shadow(0 .14em .04em #020e19)}
#pause .sfWing:before,#pause .sfWing:after{content:'';height:1px;background:linear-gradient(90deg,transparent,#7891a4);box-shadow:0 1px #0003;flex:1}
#pause .sfWing:after{transform:scaleX(-1)}
#pause :is(#sfTitle,#sfGunTitle,#sfItemTitle,#ccTitle,#ccLogTitle,#pTagsTitle,#soTitle,#foTitle){text-shadow:0 2px 2px #0008}
#pause .sfSpread{box-shadow:inset 0 .21em .5em #02080ed9,inset 0 -1px #617789}
#pause .sfPaper{
 color:#142835;
 background:linear-gradient(112deg,transparent 0 18%,#fffef563 18.3%,#fffffd14 36%,transparent 36.3% 38%,#ffffff58 38.3%,transparent 48%),
  repeating-linear-gradient(60deg,#768f9309 0 1px,transparent 1px 4px),
  linear-gradient(151deg,#f0e9d0,#d9ded3 54%,#f5ead0 100%);
 border-radius:.28em;
 box-shadow:inset 0 0 0 1px #fffde6,inset 0 -.19em #acae9f,0 .17em 0 1px #0a1019,0 .3em .45em #0107139e
}
#pause .sfPaper:before{
 content:'';position:absolute;inset:.08em auto .18em .28em;width:.55em;
 background:repeating-linear-gradient(115deg,transparent 0 .33em,#effde739 .34em .5em),linear-gradient(168deg,#243647,#184b50 26%,#eec077 37%,#446775 41%,#243647 73%,#597881 74%,#213344 86%);
 border-inline:1px solid #33526655
}
#pause .sfPaper:after{
 content:'';position:absolute;inset:0;pointer-events:none;z-index:-1;
 background:repeating-radial-gradient(ellipse at 113% 99%,transparent 0 4px,#4868631a 4.5px 5.4px,transparent 6px 8px);
 mask:linear-gradient(156deg,transparent 13%,#000 29%,transparent 43% 70%,#000);
}
#pause .sfSeal{border-color:#243947;box-shadow:0 1px #fff9}
#pause .sfSeal svg{background:linear-gradient(125deg,#374c60,#101d2c);box-shadow:inset 0 1px #7098a5}
#pause .sfSeal strong{letter-spacing:.04em}
#pause .sfSerial{padding:.21em .42em;border:1px solid #31445273;border-radius:.15em;box-shadow:inset 0 1px #324d5314;background:#e0e6d87d}
#pause .sfIdentity{position:relative;isolation:isolate}
#pause .sfWatermark{position:absolute;width:44%;right:-5%;z-index:-1;opacity:.16;filter:grayscale(1);mix-blend-mode:multiply;pointer-events:none}
#pause .sfWatermark svg{display:block;width:100%}
#pause .sfPhoto{padding:.18em;background:#eff0dd;border:1px solid #6a786f;box-shadow:0 .14em .21em #202c353d}
#pause .sfName h2{font-size:3.22em;letter-spacing:.018em;text-shadow:0 1px #fff9}
#pause .sfName small{font-weight:500}
#pause .sfSeal strong,#pause .sfSerial{overflow-wrap:anywhere}
#pause .sfPaper .sfProgress i{box-shadow:inset 0 1px 2px #293e4855,0 1px #fff9}
#pause .sfPaper .sfProgress .filled{background:linear-gradient(#236f6c,#124e51)}
#pause .sfInfo>div{border-top-color:#17415147}
#pause .sfStats{padding-bottom:.3em;background:linear-gradient(#304c5912,#17334700)}
#pause .sfStats b{font-size:1.91em;line-height:1.05}
#pause .sfMedical{border-color:#34444c}
#pause .sfMedHead h3{color:#773e33}
#pause .sfTraits{
 box-shadow:inset 0 1px #8296a9,inset 0 -2px #07111e,0 0 0 1px #060e19,0 1px 0 1px #475765;
 background:radial-gradient(ellipse at -10% 5%,#57788a36,transparent 68%),var(--grain),linear-gradient(137deg,#1c3043,#132438 56%,#0c1a2a)
}
#pause .sfTraits h3{letter-spacing:.03em;text-shadow:0 2px #04101c}
#pause .sfTraits li+li{border-color:#0b1828;box-shadow:inset 0 1px #99bed023}
#pause .sfTraits li i{
 position:relative;isolation:isolate;
 --corner:.42em;clip-path:var(--cut);
 background:linear-gradient(145deg,#b0f7ee,#5d9d9c 38%,#203a45 79%,#65b4b3)
}
#pause .sfTraits li i:before{
 content:'';position:absolute;inset:1px;z-index:-1;clip-path:var(--cut);
 background:linear-gradient(120deg,#43867f5c,transparent 58%),linear-gradient(#13313a,#1c4950);
 box-shadow:inset 0 .25em .29em #031219a8,inset 0 -.14em #86fff51f
}
#pause .sfTraits li svg{width:73%;filter:drop-shadow(0 1px 1px #080d18)}
#pause .sfTrait b{font-size:1.26em;text-shadow:0 1px 2px #051220}
#pause .sfTraits p{color:#c4d4df}
#pause .sfAdditional{
 border-top:1px solid #050d19;background:linear-gradient(115deg,#050e1d85,#16263a55);
 margin-inline:-.57em;padding-inline:.6em;box-shadow:var(--socket);padding-bottom:.66em
}
#pause .sfAdditional h3{font-size:1.32em}
#pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#pTagsCard,#soCard) .sfAdditional h3 small{color:#f9d997}
#pause .sfAdditional>section+section{border-color:#050d19;box-shadow:inset 1px 0 #89aec13b}
@media (max-width:560px),(max-aspect-ratio:4/5){
 #pause .sfWing{display:none}
 #pause .sfName h2{font-size:2.9em}
 #pause .sfTrait b{font-size:1.14em}
 #pause .sfSpread{padding-bottom:.68em}
 #pause .sfItem strong{font-size:1.02em}
 #pause .sfPennant{width:3.1em}
}
@media(max-height:460px) and (min-width:561px){
 #pause .sfSpread{padding:.45em;gap:.45em}
 #pause .sfTreatment{margin:.42em 0}
 #pause .sfStats{padding-bottom:0}
 #pause .sfStats b{font-size:1.68em}
 #pause .sfAdditional{padding-bottom:.48em}
 #pause .sfName h2{font-size:2.72em}
 #pause .sfTraits li i{width:2.45em}
 #pause :is(#sfClose,#sfGunClose,#sfItemClose,#ccClose,#ccLogClose,#pTagsClose,#soClose,#foClose,#cmBack,#cmRetry,#cmDelete){min-height:2.8em}
}
@media(max-height:379px) and (min-width:561px){
 #pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#pTagsCard,#soCard){max-height:96dvh}
 #pause .sfInfo>div{min-height:1.98em;padding:.24em 0}
 #pause .sfPaper{gap:.4em;padding-block:.56em}
 #pause .sfTraits{padding-block:.58em .42em}
 #pause .sfTraits li{padding:.4em 0}
 #pause .sfTreatment{margin:.28em 0}
 #pause .sfPaper:has(.sfTreatment){gap:.36em;padding-block:.47em}
}
@media(hover:hover){
 #pause #pauseView0 :is(.pEquip,.pSlot):not(.pEmpty,[aria-pressed=true],span):hover{border-color:#84cfc9;box-shadow:var(--raised),0 0 .48em #58c0bd33}
 #pause .sfProfile:has(:is(.pHead,.pDock,:is(#sfOpen,#sfGunOpen,#ccOpen,#ccLogOpen,.foAction)):hover) :is(#sfOpen,#sfGunOpen,#ccOpen,#ccLogOpen,.foAction){
  color:#c5fff1;border-color:#98f9e2;background:linear-gradient(#296765,#1b484a);
  box-shadow:var(--raised),0 0 .8em #6ff7d622
 }
 #pause :is(#sfClose,#sfGunClose,#sfItemClose,#ccClose,#ccLogClose,#pTagsClose,#soClose,#foClose,#cmBack,#cmRetry,#cmDelete):hover{background:linear-gradient(#48677e,#243b53)}
}
@media(prefers-reduced-motion:no-preference){
 #pause :is(:is(#sfOpen,#sfGunOpen,#ccOpen,#ccLogOpen,.foAction),:is(#sfClose,#sfGunClose,#sfItemClose,#ccClose,#ccLogClose,#pTagsClose,#soClose,#foClose,#cmBack,#cmRetry,#cmDelete),.pTab,.pEquip,button.pSlot){transition:filter .13s ease,border-color .13s ease,box-shadow .13s ease}
 #pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#pTagsCard,#soCard)[open]{animation:sfUnfold .24s cubic-bezier(.14,.75,.24,1)}
 #pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#pTagsCard,#soCard)[open]::backdrop{animation:sfDim .2s ease}
 #pause :is(#sfCard,#ccCard)[open] .sfPaper:before{animation:sfFoil .58s ease-out}
 #pause #sfCard[open] .sfTraits li{animation:sfRead .24s ease-out backwards}
 #pause #sfCard[open] .sfTraits li:nth-child(2){animation-delay:.025s}
 #pause #sfCard[open] .sfTraits li:nth-child(3){animation-delay:.05s}
 #pause #sfCard[open] .sfTraits li:nth-child(4){animation-delay:.075s}
 #pause .sfRack img{animation:sfRead .23s ease-out}
}
@keyframes sfFoil{from{background-position:0 0,0 100%;background-size:auto,100% 190%}to{background-position:0 0,0 0;background-size:auto,100% 100%}}
@keyframes sfUnfold{from{opacity:.25;transform:translate(-1.5em,.56em) scale(.966)}}
@keyframes sfDim{from{opacity:0}}
@keyframes sfRead{from{opacity:.15;transform:translateX(-.68em)}}
`;
