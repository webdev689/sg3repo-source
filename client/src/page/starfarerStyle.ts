// Shared by the campaign pause panel and the isolated crew deployment.
import { starfarerSurface } from './starfarerSurface.ts';

export const starfarerStyle = `
#pause .sfProfile :is(.pDock,.pHead){cursor:pointer}
#pause .sfBody{position:absolute;bottom:14%;height:79%;max-width:85%;object-fit:contain;object-position:bottom;filter:drop-shadow(.13em .2em 0 #03091188)}
#pause .sfMini,#pause .sfPhoto{position:relative;display:block;width:4.18em;aspect-ratio:61/60;flex:none;overflow:hidden}
#pause [data-star=portrait]{width:100%;height:100%}
#pause .sfCross{display:block;width:1.14em;aspect-ratio:1;background:currentColor;clip-path:polygon(34% 0,66% 0,66% 34%,100% 34%,100% 66%,66% 66%,66% 100%,34% 100%,34% 66%,0 66%,0 34%,34% 34%)}
#pause .sfOrigin{display:flex;align-items:center;justify-content:space-between;gap:.4em;padding:.78em var(--p)}
#pause :is(.sfOrigin,.sfKit,#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard) small{display:block;text-transform:uppercase;letter-spacing:.085em;font:.85em/1.3 var(--label);color:var(--muted)}
#pause :is(.sfOrigin,.sfItem) b{display:block;font:1.1em/1.22 Space;margin-top:.24em;overflow-wrap:anywhere}
#pause .sfIdIcon{width:1.28em;display:block;flex:none}
#pause :is(#sfOpen,#sfGunOpen,#ccOpen,#ccLogOpen,.foAction){gap:.56em;font:1.1em Space;color:var(--ice);background:#163538;border-color:#4b938f;min-height:2.6em;padding:0 .9em;white-space:nowrap;flex:none;text-transform:uppercase}
#pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard){position:fixed;inset:0;margin:auto;width:min(94vw,66em);height:fit-content;max-width:96vw;max-height:94dvh;color:var(--text);font:clamp(11px,min(1.24vw,2.03dvh),28px)/1.2 Space,sans-serif;text-align:left;letter-spacing:normal;text-transform:none;background:#0a1520;border:1px solid #8095a4;padding:0;overflow:auto;overscroll-behavior:contain;box-shadow:0 0 0 3px #030911,0 .32em #284055,0 .45em #01060c,0 1.45em 4.8em #000e}
#pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard)::backdrop{background:#030810bc;backdrop-filter:blur(4px)}
#pause .sfTop{display:flex;align-items:center;justify-content:space-between;background:var(--plate);border-bottom:1px solid #64798a;box-shadow:var(--raised);padding:0 1.32em;position:sticky;top:0;z-index:2;min-height:4em}
#pause :is(#sfTitle,#sfGunTitle,#sfItemTitle,#ccTitle,#ccLogTitle,#evTitle,#tiTitle,#soTitle,#foTitle){display:flex;align-items:center;gap:.54em;font-size:2.04em;letter-spacing:.04em}
#pause :is(#sfTitle,#sfGunTitle,#sfItemTitle,#ccTitle,#ccLogTitle,#evTitle,#tiTitle,#soTitle,#foTitle) .sfIdIcon{color:var(--gold);width:1.03em}
#pause :is(#sfClose,#sfGunClose,#sfItemClose,#ccClose,#ccLogClose,#evClose,#tiClose,#soClose,#foClose){min-height:2.45em;padding:0 .8em;gap:.75em;font:.96em/1 var(--label);letter-spacing:.05em;text-transform:uppercase;color:var(--text);border-color:#486078}
#pause :is(#sfClose,#sfGunClose,#sfItemClose,#ccClose,#ccLogClose,#evClose,#tiClose,#soClose,#foClose) i{width:1em;aspect-ratio:1;background:linear-gradient(45deg,transparent 43%,currentColor 43% 57%,transparent 57%),linear-gradient(-45deg,transparent 43%,currentColor 43% 57%,transparent 57%)}
#pause .sfSpread{display:grid;grid-template-columns:42% 1fr;background:linear-gradient(115deg,#273747,#0a121b 40%);padding:.66em;gap:.66em}
#pause .sfPaper{display:flex;flex-direction:column;gap:.8em;color:#192735;padding:1.1em 1.32em 1.1em 1.85em;position:relative;isolation:isolate;overflow:hidden}
#pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard) .sfPaper small{color:#425360;font-size:.81em}
#pause .sfSeal,#pause .sfIdentity{display:flex;align-items:center;gap:.72em}
#pause .sfSeal{border-bottom:2px solid #253948;padding-bottom:.75em}
#pause .sfSeal svg{width:2.93em;aspect-ratio:1;display:block;background:#172839;padding:.25em;clip-path:polygon(0 0,100% 0,100% 82%,82% 100%,0 100%)}
#pause .sfSeal strong{font:1.4em/1.05 var(--title);text-transform:uppercase;display:block}
#pause .sfSerial{margin-left:auto;font:.88em var(--small);letter-spacing:.035em}
#pause .sfPhoto{width:7.52em}
#pause .sfIdentity{gap:1.14em}
#pause .sfName h2{font-size:2.9em;line-height:1.08;margin:.035em 0 .11em;white-space:normal;overflow-wrap:anywhere}
#pause .sfName b{font:1.21em/1.2 Space;overflow-wrap:anywhere}
#pause .sfInfo{display:grid;flex:1}
#pause .sfInfo>div{display:flex;align-items:center;justify-content:space-between;gap:.65em;border-top:1px solid #20384950;min-height:2.43em;padding:.32em 0}
#pause .sfInfo b{font-size:1.04em;text-align:right;overflow-wrap:anywhere}
#pause .sfStats{display:grid;grid-template-columns:repeat(3,1fr);padding-top:.82em;border-top:2px solid #283c49}
#pause .sfStats div{text-align:center}
#pause .sfStats div+div{border-left:1px solid #263b4b66}
#pause .sfStats b{display:block;font:1.45em/1.42 var(--reading);overflow-wrap:anywhere;margin-top:.12em}
#pause .sfTraits{display:flex;flex-direction:column;padding:1em 1.25em .8em;background:var(--plate)}
#pause .sfTraits h3{display:flex;align-items:center;gap:.65em;color:var(--gold);font-size:1.77em}
#pause .sfTraits>h3:after{content:'';height:1px;background:#486077;flex:1}
#pause .sfTraits ul{list-style:none;padding:0;margin:.28em 0 0;display:grid;flex:1}
#pause .sfTraits li{display:flex;align-items:flex-start;gap:1em;padding:.74em 0}
#pause .sfTraits li+li{border-top:1px solid #354a5c}
#pause .sfTraits li>div{flex:1}
#pause .sfTraits li i{color:var(--ice);margin-top:.06em;width:2.7em;aspect-ratio:1;display:grid;place-items:center;flex:none}
#pause .sfTraits li svg{width:79%;display:block}
#pause .sfTrait{display:flex;align-items:center;gap:.52em;justify-content:space-between}
#pause .sfTrait b{font-size:1.23em;color:#fff9e7}
#pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard) .sfTrait small{font-size:.77em;color:#93b4c8;white-space:nowrap}
#pause .sfTraits p{font:1.02em/1.35 Space;color:#bfceda;margin-top:.31em;text-wrap:pretty}
#pause .pTab[aria-current]{display:flex;align-items:center;justify-content:center;text-transform:uppercase;color:var(--gold);background:linear-gradient(0deg,#463628,#222328 90%);box-shadow:inset 0 -3px var(--gold)}
#pause .sfWeapon{display:grid;grid-template-rows:auto minmax(0,1fr) auto;flex:1;min-height:0;position:relative;isolation:isolate;overflow:hidden}
#pause .sfWeapon img{width:100%;height:100%;object-fit:contain;padding:.1em 4% .48em;position:relative;filter:drop-shadow(0 1px #7282958a) drop-shadow(.15em .32em 0 #071323bf) drop-shadow(.14em .58em .35em #01050ac2)}
#pause .sfWeapon h2{font-size:2.13em;color:var(--gold)}
#pause .sfNumbers{border-top:1px solid #627585;background:var(--plate)}
#pause .sfEquipment{display:flex;gap:.56em}
#pause .sfItem{flex:1;display:flex;align-items:center;gap:.68em;padding:.72em;min-height:5em}
#pause .sfItem .sfCross{width:1.46em;flex:none;color:#ff9386}
#pause .sfItem .pLoot{width:2.18em;height:2.18em}
#pause .sfItem b{font-size:1em}
#pause .sfItem strong{margin-left:auto;color:var(--gold);font:1.16em var(--reading);flex:none}
@media(max-height:570px),(max-width:930px){
 #pause .sfMini{width:3.25em}
 #pause .sfOrigin{padding:.58em .82em}
 #pause :is(#sfOpen,#sfGunOpen,#ccOpen,#ccLogOpen,.foAction){padding:0 .62em;min-height:2.72em}
 #pause .sfItem{gap:.42em;padding:.46em}
 #pause .sfTraits li{padding:.66em 0}
}
@media(max-height:422px) and (min-width:561px){
 #pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard){font-size:clamp(10px,min(1.5vw,2.57dvh),12.5px)}
 #pause .sfPaper{gap:.74em;padding:1em 1.28em}
 #pause .sfTraits{padding:1em 1.2em .44em}
 #pause .sfTop{min-height:3.2em}
 #pause .sfInfo>div{min-height:2.1em}
 #pause .sfPhoto{width:6.66em}
}
@media(max-width:560px),(max-aspect-ratio:4/5){
 #pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard){font-size:clamp(12px,3.28vw,17px);width:min(95vw,35em);max-height:96dvh}
 #pause .sfSpread{grid-template-columns:1fr;padding:.42em;gap:.48em}
 #pause .sfPaper{gap:.83em;padding:1em 1.18em 1em 1.52em}
 #pause .sfTop{min-height:3.7em}
 #pause :is(#sfClose,#sfGunClose,#sfItemClose,#ccClose,#ccLogClose,#evClose,#tiClose,#soClose,#foClose){min-height:2.7em}
 #pause .sfSeal{padding-bottom:.6em}
 #pause .sfPhoto{width:6.34em}
 #pause .sfStats{padding-top:.6em}
 #pause .sfInfo>div{min-height:2.32em}
 #pause .sfTraits{padding:.98em 1.36em .56em}
 #pause .sfTraits li{padding:.76em 0;gap:.78em}
 #pause .sfTrait b{font-size:1.13em}
 #pause .sfTraits p{font-size:1.04em}
 #pause .sfItem{flex-direction:column;justify-content:center;gap:.49em;text-align:center;position:relative;padding:.8em .3em}
 #pause .sfItem strong{position:absolute;top:.3em;right:.5em}
 #pause .sfSocket{margin-top:.26em}
 #pause .sfItem b{font-size:.91em}
 #pause .sfWeapon{min-height:14em}
 #pause .sfKit{min-height:26em}
}
@media(min-width:561px) and (max-aspect-ratio:1/1) and (min-height:560px){
 #pause .sfOrigin{padding:.66em .78em}
 #pause :is(#sfOpen,#sfGunOpen,#ccOpen,#ccLogOpen,.foAction){font-size:.96em}
 #pause .sfMini{width:3em}
 #pause .sfPaper{gap:.8em}
}
@media(max-width:320px){#pause :is(#sfTitle,#sfGunTitle,#sfItemTitle,#ccTitle,#ccLogTitle,#evTitle,#tiTitle,#soTitle,#foTitle){font-size:1.7em}}
#pause .sfHero,#pause .sfInspect{flex:none}
#pause .sfXP{--unfilled:#394f63;--xp:#ffce81;color:var(--gold);display:grid;gap:.42em}
#pause .sfHero .sfXP{padding:0 var(--p) .83em}
#pause .sfXP>div{display:flex;gap:.55em;align-items:center}
#pause .sfXP small,#pause .sfCondition{font:.84em/1.24 var(--label);color:var(--muted);letter-spacing:.055em;text-transform:uppercase}
#pause .sfXP b{font:1em var(--reading);white-space:nowrap}
#pause .sfXP.sfLoan b{font-family:var(--label)}
#pause .sfXP span{margin-left:auto;color:var(--text);font:1em/1.22 Space;text-align:right}
#pause .sfXP .sfProgress{height:.55em;gap:.2em;transform:skewX(-14deg);margin-inline:.07em}
#pause .sfProgress i{display:block;background:var(--unfilled);flex:1;height:100%}
#pause .sfProgress i.filled{background:var(--xp);box-shadow:inset 0 .11em #ffffff36}
#pause .sfPaper .sfXP{--unfilled:#a6afa7;--xp:#196965;color:#135b5a}
#pause .sfPaper .sfXP span{color:#1c3241}
#pause .sfLoan{display:flex;justify-content:space-between;align-items:center}
#pause .sfInspect:not(:last-child){border-bottom:1px solid var(--line)}
#pause .sfCondition{display:flex;justify-content:space-between;align-items:center;gap:.82em;border-top:1px solid var(--line);padding:.76em 1.25em;color:var(--muted);background:#0d1a27}
#pause .sfCondition span{display:flex;align-items:center;gap:.56em}
#pause .sfCondition span:first-child{color:var(--ice)}
#pause .sfCondition.damaged span:first-child{color:#ff897a}
#pause .sfCondition .sfCross{width:.94em}
#pause .sfMedical{border-top:2px solid #283c49;padding-top:.71em}
#pause .sfMedHead,#pause .sfLine,#pause .sfTreatment{display:flex;align-items:center;justify-content:space-between;gap:.44em}
#pause .sfTreatment{font:.86em var(--reading);color:#702e26;margin:.8em 0;flex-wrap:wrap}
#pause .sfMedHead h3{display:flex;align-items:center;gap:.46em;font-size:1.38em}
#pause .sfMedHead .sfCross{width:.72em;color:#9f4938}
#pause .sfMedHead b{font:.96em var(--reading);color:#11594d}
#pause .sfMedHead .damaged{color:#8b392a}
#pause .sfLine{margin:.56em 0 .08em}
#pause .sfLine b{text-align:right;overflow-wrap:anywhere}
#pause .sfAdditional{border-top:1px solid #547183;padding:.94em 0 .33em;display:grid;grid-template-columns:1fr 1fr;gap:1.32em}
#pause .sfAdditional>section+section{border-left:1px solid var(--line);padding-left:1.34em}
#pause .sfAdditional h3{display:flex;align-items:center;gap:.56em;font-size:1.38em;color:var(--gold);margin:0 0 .58em}
#pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard) .sfAdditional h3 small{font-size:.62em}
#pause .sfAdditional p{font-size:.97em}
#pause .sfExtra+.sfExtra{border-top:1px solid var(--line);margin-top:.75em;padding-top:.7em}
#pause .sfExtra b{font-size:1.12em;color:#fff9e7}
#pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard) .sfExtra small{margin-top:.24em;font-size:.75em;color:var(--ice)}
#pause .sfAdditional .sfWind{grid-column:1/-1;border-top:1px solid var(--line);padding-top:.55em;color:var(--ice)}
@media(max-height:570px),(max-width:930px){
 #pause .sfHero .sfXP{padding:0 .9em .6em}
 #pause .sfCondition{font-size:.8em;padding:.57em 1em}
 #pause .sfXP small{font-size:.78em}
 #pause .sfHero .sfXP>div{gap:.39em}
 #pause .sfHero .sfXP .sfProgress{gap:.18em}
 #pause .sfHero .sfXP span{font-size:.94em}
}
@media(max-height:460px) and (min-width:561px){
 #pause .sfPaper{gap:.52em;padding:.78em 1.08em .78em 1.39em}
 #pause .sfSeal{padding-bottom:.3em}
 #pause .sfSeal svg{width:2.4em}
 #pause .sfPhoto{width:5.67em}
 #pause .sfStats,#pause .sfMedical{padding-top:.42em}
 #pause .sfLine{margin:.33em 0 0}
 #pause .sfTraits li{padding:.5em 0}
 #pause .sfTraits p{line-height:1.22}
 #pause .sfAdditional{gap:.8em;padding:.58em 0 .25em}
 #pause .sfAdditional h3{margin-bottom:.28em}
 #pause .sfAdditional>section+section{padding-left:.95em}
}
@media(max-width:560px),(max-aspect-ratio:4/5){
 #pause .sfPaper{gap:.67em}
 #pause .sfMedical{padding-top:.53em}
 #pause .sfLine{margin:.5em 0 0}
 #pause .sfAdditional{gap:1em;padding-block:1em}
 #pause .sfAdditional>section+section{padding-left:1em}
 #pause .sfAdditional h3{margin-bottom:.37em}
 #pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard) .sfExtra small{font-size:.72em}
 #pause .sfCondition{font-size:.84em}
 #pause .sfProfile .pDock{height:clamp(8em,18dvh,18em)}
}
@media(min-width:561px) and (max-aspect-ratio:1/1) and (min-height:560px){
 #pause #pauseView0 .sfHero .pHead{border:0}
 #pause .sfHero{border-bottom:1px solid var(--line)}
 #pause .sfInspect{align-self:start}
 #pause .sfInspect:last-child{grid-row:2/4;align-self:stretch;display:flex;flex-direction:column}
 #pause .sfInspect:last-child .sfOrigin{flex:1}
 #pause :is(#sfCard,#sfGunCard,#sfItemCard,#ccCard,#ccLogCard,#evCard,#tiCard,#soCard){font-size:clamp(11px,1.42vw,20px)}
}
${starfarerSurface}
`;
