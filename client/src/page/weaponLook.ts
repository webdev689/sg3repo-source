import { inspectionLook } from './inspectionLook.ts';
import { rarityStyle } from './rarityFrame.ts';
// The existing pause plates, weapon bay, modal header and alloy controls frame both views.
export const weaponLook = `${rarityStyle}
#pause .sfBuffs{margin:0 0 .7em;min-width:0;padding:.1em 1.1em 1em;border:1px solid var(--edge);background:var(--plate)}
#pause .sfBuffs .sfPerksTitle{margin:.7em 0}
#pause .sfBuff{position:relative;display:flex;align-items:center;gap:.75em;padding:.63em .7em;background:#081522;margin:.36em 0;--fx:var(--ice)}
#pause .sfBuff.cooling{--fx:var(--gold)}
#pause .sfBuff svg{width:1.7em;color:var(--fx);flex:none}
#pause .sfBuff span{display:block;color:#c5d6e6;font-size:.94em}
#pause .sfBuff i{position:absolute;bottom:0;left:0;height:2px;background:var(--fx)}
#pause .sfBuff strong{margin-left:auto;color:var(--fx);font:1em var(--small);white-space:nowrap}

#pause .sfGunTitle{display:flex;align-items:center;gap:1em;padding:.86em 1.13em 0;position:relative;z-index:1}
#pause .sfGunTitle>div{flex:1}
#pause .sfMake,#pause .sfLevel{font:.85em/1.3 var(--label);text-transform:uppercase;letter-spacing:.08em}
#pause .sfMake{display:flex;align-items:center;gap:.81em;color:#c0cfdb;margin-top:.26em}
#pause .sfGrade{color:var(--grade);display:flex;align-items:center;gap:.47em}
#pause .sfGrade:before{content:'';display:block;transform:rotate(45deg);width:.57em;height:.57em;background:currentColor;margin-left:.12em;box-shadow:0 0 .45em #b3c9f238}
#pause .sfMake span+span{border-left:1px solid #718698;padding-left:.8em}
#pause b.sfLevel{flex:none;font:1.09em/1.4 var(--reading);padding:.04em .46em;color:var(--grade);background:#071526bb;border:1px solid color-mix(in srgb,var(--grade) 54%,transparent);box-shadow:var(--socket);letter-spacing:.035em}
#pause .sfGunOpen svg,#pause #sfGunTitle svg{display:block;width:1.31em;flex:none}
#pause #sfGunTitle svg{color:var(--gold);width:1em}
#pause .sfLinked .sfRack{cursor:pointer}
#pause .sfLinked .sfRack img{position:absolute;inset:-10% 0 auto;height:120%;padding:0 4%}
#pause .sfNumbers{display:grid;grid-template-columns:minmax(0,1fr) 26%;padding:.85em 0 1em}
#pause .sfAmmo{grid-area:1/2;border-left:1px solid #060f1b;box-shadow:inset 1px 0 #7895aa5c;display:grid;align-content:space-between;gap:.35em;padding-inline:.64em;text-align:center}
#pause .sfAmmo div b,#pause .sfBasic div b{display:block;font:1.2em/1.16 var(--small);margin-top:.08em}
#pause .sfAmmo div:first-child b{color:#ffda96}
#pause .sfMeters{grid-area:1/1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:1.55em;row-gap:.76em;align-content:center;padding:0 1.19em}
#pause .sfReading{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.39em .22em}
#pause .sfReading b{font:1em/1.2 var(--reading);white-space:nowrap}
#pause .sfReading i,#pause .sfAdvance{grid-column:1/-1;display:block;height:.39em;background:#081321;box-shadow:inset 0 1px 2px #010914cc,0 1px #54718a99}
#pause .sfReading em,#pause .sfAdvance i{display:block;height:100%;background:linear-gradient(#f8f5e4,#c2d7db);box-shadow:inset 0 1px #ffffffa1}
#pause .sfNumbers.sfBasic{display:flex;align-items:center;justify-content:space-around;text-align:center}
#pause .sfNumbers.sfBasic>div{flex:1}
#pause .sfBasic>div+div{border-left:1px solid var(--line)}
#pause .sfNumbers.sfBlade{display:block;text-align:center;color:var(--gold);font:1em var(--small);text-transform:uppercase;letter-spacing:.09em}
#pause .sfDossier{display:grid;grid-template-columns:51% minmax(0,1fr);gap:.72em;padding:.79em;background:linear-gradient(112deg,#26394d,#111d2c 56%,#0a1320);box-shadow:var(--socket)}
#pause .sfGunFile{display:flex;flex-direction:column;gap:.67em}
#pause .sfGunFile .sfWeapon{min-height:21.2em}
#pause .sfGunFile .sfWeapon img{padding:0 5% .5em}
#pause .sfDossier .sfGunTitle h2{font-size:2.37em;}
#pause .sfDossier .sfMeters{padding-inline:1em;column-gap:1em}
#pause .sfDossier .sfReading b{font-size:.94em}
#pause #sfGunCard .sfReading small{font-size:.76em;letter-spacing:.03em}
#pause .sfDossier .sfAmmo div b{font-size:1.06em}
#pause .sfDossier .sfRack{max-height:18em;align-self:center;height:100%}
#pause .sfLevelTrack{padding:1em 1.18em 1.14em;background:var(--plate);border:1px solid;border-color:var(--edge);box-shadow:var(--raised)}
#pause .sfLevelTrack>div:not(.sfAdvance),#pause .sfPerksTitle,#pause .sfPerkHead,#pause .sfPerkStatus{display:flex;justify-content:space-between;gap:.65em;align-items:center}
#pause .sfLevelTrack h3,#pause .sfPerksTitle h3{font-size:1.58em;color:var(--gold);text-shadow:0 2px 1px #020a13}
#pause .sfLevelTrack b{font:1.1em var(--small)}
#pause .sfLevelTrack .sfAdvance{height:.73em;margin:.76em .08em .65em;transform:skew(-12deg);position:relative}
#pause .sfLevelTrack .sfAdvance:after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - .14em),#0a1624 calc(10% - .14em) 10%)}
#pause .sfAdvance i{background:linear-gradient(#ffe3a4,#f2a352);box-shadow:inset 0 1px #fff5d5,0 0 .55em #e0a75036}
#pause .sfLevelTrack span{color:var(--muted);font:.9em var(--small);text-transform:uppercase}
#pause .sfLevelTrack strong{font-size:1em;color:#ffdda6;text-align:right}
#pause .sfPerks{background:var(--grain),linear-gradient(135deg,#1d3347,#0d1b2a);padding:1.14em 1.26em .85em;box-shadow:var(--raised);border:1px solid;border-color:var(--edge)}
#pause .sfIntrinsic{display:grid;grid-template-columns:3.37em 1fr;gap:.57em .92em;align-items:center;padding:.88em 1em 1em;background:linear-gradient(121deg,#071725c9,#0b1a2bae);box-shadow:var(--socket);border-left:.15em solid var(--grade)}
#pause .sfIntrinsic svg{width:100%;filter:drop-shadow(0 .19em .17em #0209118c)}
#pause .sfIntrinsic p{grid-column:1/-1}
#pause #sfGunCard .sfIntrinsic small{color:var(--grade);font-size:.8em;margin-bottom:.24em}
#pause .sfIntrinsic h3{font-size:1.6em}
#pause .sfPerksTitle{margin:1.2em 0 .4em}
#pause .sfPerksTitle i{height:1px;flex:1;background:var(--rail);box-shadow:0 1px #030e1c}
#pause #sfGunCard .sfPerksTitle small{color:var(--ice)}
#pause .sfPerks ul{list-style:none;margin:0;padding:0}
#pause .sfPerk{display:flex;gap:.95em;padding:.72em 0 .84em;--light:#9bb2c6}
#pause .sfPerk+.sfPerk{border-top:1px solid #040f1b;box-shadow:inset 0 1px #acc7e124;padding-top:1em}
#pause .sfPerk.sfActive{--light:var(--ice)}
#pause .sfPerk>i{width:2.94em;height:2.94em;display:grid;place-items:center;flex:none;border:1px solid #526778;border-radius:50%;background:linear-gradient(120deg,#263449,#0d1d2b);box-shadow:inset 0 0 0 .18em #0a1521,0 .18em .22em #04091196;color:var(--light)}
#pause .sfActive>i{background:linear-gradient(122deg,#2c6861,#112f39);border-color:#75d9c5;box-shadow:inset 0 0 0 .18em #0a202a,0 0 .8em #3fdeb329}
#pause .sfPerk>i svg{width:66%}
#pause .sfPerk>div{flex:1}
#pause .sfPerkHead b{font-size:1.22em;color:#fff8e8}
#pause .sfPerks p{color:#c1d2dd;font:1em/1.37 Space;text-wrap:pretty}
#pause .sfPerk p{margin:.3em 0 0}
#pause #sfGunCard .sfPerkHead small{color:var(--light);letter-spacing:.045em;white-space:nowrap}
#pause .sfPerkStatus{margin-top:.57em;font:.82em/1.23 var(--small);color:var(--light);text-transform:uppercase;letter-spacing:.05em}
#pause .sfPerkStatus span{display:flex;align-items:center;gap:.61em}
#pause .sfPerkStatus span:before{content:'';width:.67em;height:.67em;border:1px solid currentColor;transform:rotate(45deg)}
#pause .sfActive .sfPerkStatus span:before{background:currentColor;box-shadow:0 0 .64em #5eeed066}
#pause .sfPerkStatus strong{color:#ffd797;letter-spacing:normal;text-transform:none;text-align:right}
#pause .sfPerk .sfAdvance{margin:.76em 0 .71em;height:.38em}
#pause .sfNone{margin:1em 0}
#pause #sfGunCard:has(.sfIssued){width:min(92vw,42em)}
#pause .sfIssued{padding:.9em}
#pause .sfIssued .sfWeapon{height:21.65em}
#pause .sfIssued .sfRack{display:grid;place-items:center;container-type:size}
#pause .sfIssued .pGun{width:min(88cqw,211cqh);filter:drop-shadow(0 .41em .26em #03091499)}
#pause .pGun[data-field-icon]{background-image:var(--field-icon,none);background-size:contain;background-repeat:no-repeat;background-position:center;image-rendering:pixelated}
#pause .sfFitting{display:grid;grid-template-columns:1fr 1fr;gap:.51em;margin-top:.75em}
#pause .sfFitting>div{display:flex;align-items:stretch;background:#091624;border:1px solid var(--edge)}
#pause .sfFitting span{display:grid;flex:1;text-align:center;align-content:center;line-height:1.25}
#pause .sfFitting small{font:.8em var(--label);color:#a7bbcc;text-transform:uppercase;letter-spacing:.1em}
#pause .sfFitting button{color:var(--ice);font:1.5em Space,sans-serif;min-width:2.3em;min-height:2.35em;background:var(--plate);box-shadow:var(--raised);padding:0}
#pause .sfFitting button:disabled{color:#8092a3;opacity:.65}
#pause .sfFitting .pEquip{grid-column:1/-1;font:1.1em Space,sans-serif;min-height:2.85em;text-transform:uppercase;letter-spacing:.06em}
#pause .sfFitting button:enabled:is(:hover,:focus-visible){color:#cdfff7;border-color:#96f2df;background:linear-gradient(#2a6d6b,#184947)}
@media(max-height:570px) and (min-aspect-ratio:7/5){
 #pause #sfGunCard:has(.sfFitting){width:min(96vw,70em)}
 #pause .sfIssued:has(.sfFitting){display:grid;grid-template-columns:1fr 1fr;gap:0 .85em}
 #pause .sfIssued:has(.sfFitting) .sfWeapon{height:clamp(14em,53vh,21em);grid-row:1/3}
 #pause .sfIssued:has(.sfFitting) p{margin:0;align-self:center}
 #pause .sfFitting{align-self:stretch}
}
#pause .sfIssued p{font-family:Space,sans-serif;margin:.82em 0 0;text-align:center}
@media(hover:hover){
 #pause .sfGunOpen:hover,#pause .sfLinked:has(.sfRack:hover) .sfGunOpen{color:#cdfff7;border-color:#96f2df;background:linear-gradient(#2a6d6b,#184947)}
}
@media(prefers-reduced-motion:no-preference){
 #pause #sfGunCard[open] .sfPerk{animation:sfRead .24s ease-out backwards}
 #pause #sfGunCard[open] .sfAdvance i{animation:sfRise .27s ease-out backwards;transform-origin:left}
}
@keyframes sfRise{from{transform:scaleX(0)}}
@media(max-height:540px) and (min-width:561px){
 #pause .sfGunTitle{padding:.56em .86em 0;gap:.82em}
 #pause .sfWeapon h2{font-size:1.91em}
 #pause .sfMake{font-size:.79em;margin-top:.1em}
 #pause .sfNumbers{padding:.68em 0}
 #pause .sfMeters{padding-inline:.97em;gap:.62em 1em}
 #pause .sfReading{row-gap:.25em}
 #pause .sfAmmo{gap:.19em}
 #pause .sfAmmo div b{font-size:1.09em}
 #pause .sfDossier{padding:.52em;gap:.52em}
 #pause .sfGunFile .sfWeapon{min-height:18em}
 #pause .sfGunFile{gap:.53em}
 #pause .sfLevelTrack{padding:.66em 1em .72em}
 #pause .sfLevelTrack .sfAdvance{margin-block:.52em}
 #pause .sfPerks{padding:.88em 1em .48em}
 #pause .sfPerks p{line-height:1.25}
 #pause .sfIntrinsic{padding:.66em .82em .78em;gap:.44em .8em}
 #pause .sfPerksTitle{margin-top:.84em}
 #pause .sfPerk{padding:.54em 0 .64em}
 #pause .sfPerk+.sfPerk{padding-top:.76em}
}
@media(min-width:561px) and (max-height:365px){
 #pause .sfGunFile .sfWeapon{min-height:16em}
 #pause .sfGunFile .sfLevelTrack{padding-block:.46em}
 #pause .sfPerksTitle{margin-top:.66em}
 #pause .sfPerk .sfAdvance{margin-block:.54em}
}
@media(min-width:561px) and (max-height:356px){
 #pause .sfKit .sfMake{display:none}
 #pause .sfNumbers{padding-block:.46em}
 #pause .sfGunTitle{padding-top:.41em}
 #pause .sfKit .sfMeters{row-gap:.4em}
}
@media(max-width:740px),(max-aspect-ratio:1/1){
 #pause .sfReading small{letter-spacing:.015em;font-size:.76em}
 #pause .sfReading b{font-size:.93em}
 #pause .sfAmmo div b{font-size:.99em}
 #pause .sfAmmo small{font-size:.75em}
 #pause .sfKit .sfMeters{padding-inline:.81em;column-gap:1em}
 #pause .sfGunTitle{gap:.68em}
 #pause .sfWeapon h2{font-size:1.85em}
 #pause .pPrimary #sfGunOpen{font-size:.96em}
}
@media(max-width:560px),(max-aspect-ratio:4/5){
 #pause .sfKit .sfWeapon{min-height:18.5em}
 #pause .sfGunTitle{padding:.78em .86em 0}
 #pause .sfGunTitle #sfGunOpen{min-height:2.8em}
 #pause .sfGunFile .sfWeapon{min-height:18em}
 #pause .sfDossier{grid-template-columns:1fr;gap:.52em;padding:.48em}
 #pause .sfGunFile{gap:.5em}
 #pause .sfLevelTrack{padding:.64em 1em .7em}
 #pause .sfLevelTrack .sfAdvance{margin-block:.54em}
 #pause .sfPerks{padding:.68em 1em .26em}
 #pause .sfIntrinsic{padding:.64em .86em .71em;gap:.45em .82em}
 #pause .sfPerksTitle{margin:.74em 0 .25em}
 #pause .sfPerks p{line-height:1.3}
 #pause .sfPerk+.sfPerk{padding-top:.68em}
 #pause .sfPerk .sfAdvance{margin-block:.52em}
 #pause .sfNumbers{padding:.8em 0;grid-template-columns:minmax(0,1fr) 25%}
 #pause .sfReading{gap:.31em .15em}
 #pause .sfKit .sfMeters,#pause .sfGunFile .sfMeters{column-gap:.81em;padding-inline:.71em}
 #pause .sfReading b,#pause .sfGunFile .sfReading b{font-size:.82em}
 #pause .sfKit .sfReading small,#pause #sfGunCard .sfReading small{font-size:.68em;letter-spacing:0}
 #pause .sfKit .sfAmmo small,#pause #sfGunCard .sfAmmo small{font-size:.72em}
 #pause .sfKit .sfAmmo b,#pause .sfGunFile .sfAmmo b{font-size:.94em}
 #pause .sfPerk{gap:.66em;padding-block:.5em .59em}
 #pause .sfPerk>i{width:2.55em;height:2.55em}
 #pause .sfDossier .sfGunTitle h2{font-size:2em}
}
/* Make the live readout, weapon art and complete perk list fit together. */
@media(min-height:635px) and (min-width:780px) and (min-aspect-ratio:1/1){
 #pause #sfGunCard:has(.sfBuff){width:min(95vw,73em);font-size:clamp(11px,min(1.22vw,1.78dvh),26px)}
 #pause #sfGunCard:has(.sfBuff) .sfGunFile{gap:.55em}
 #pause #sfGunCard:has(.sfBuff) .sfWeapon{min-height:0;flex:1 0 17.5em;height:17.5em}
 #pause #sfGunCard .sfGunFile .sfRack{min-height:0}
 #pause #sfGunCard:has(.sfBuff) .sfLevelTrack{padding-block:.63em}
 #pause #sfGunCard:has(.sfBuff) .sfAdvance{margin-block:.53em}
 #pause #sfGunCard .sfBuffs{padding:.1em .86em .47em;margin:0}
 #pause #sfGunCard .sfBuffs .sfPerksTitle{margin:.5em 0}
 #pause #sfGunCard .sfBuff{padding:.37em .65em;gap:.61em;margin:.23em 0}
 #pause #sfGunCard .sfBuff svg{width:1.49em}
}
@media(max-height:634px),(max-width:779px),(max-aspect-ratio:1/1){
}

${inspectionLook}
`;
