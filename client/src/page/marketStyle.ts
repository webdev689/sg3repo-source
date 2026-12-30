import { bannerStyle } from './commanderBanner.ts';
import { weaponLook } from './weaponLook.ts';

export const marketStyle = `
${weaponLook.replaceAll('#pause', '#envoy')}
${bannerStyle.replaceAll('#pause', '#envoy')}
#envoy[data-market] .evOffice h2{font-size:2.9em}
#envoy[data-market] .evDesk{--stock:6.8em;--hero:12.3em}
#envoy[data-market] .evRail{padding:.4em 0 .85em}
#envoy .mkOwner,#envoy .mkOwned{display:flex;align-items:center;gap:.68em}
#envoy .mkOwner svg,#envoy .mkOwned svg{height:1.7em;width:1.7em}
#envoy .mkOwned{font:1.1em var(--label);color:var(--ice)}
#envoy .mkTabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.46em;margin-bottom:.54em}
#envoy .mkTabs button{font:1em var(--label);letter-spacing:.015em;min-height:2.45em;padding:.3em .24em;color:var(--muted)}
#envoy .mkTabs [aria-pressed=true]{background:linear-gradient(110deg,#533c2b,#2c2630);border-color:var(--gold);box-shadow:inset 0 -.19em var(--gold);color:var(--gold)}
#envoy .mkStrip{display:grid;grid-auto-columns:minmax(22%,1fr);grid-auto-flow:column;gap:.76em;margin:0 -.25em .72em;padding:.25em;overflow-x:auto;scrollbar-width:thin;scrollbar-color:#baa77e #17202b}
#envoy .mkStrip button{scroll-margin-inline:.25em}
#envoy[data-market=atelier] .mkTile .mkShardPrice{position:absolute;left:.3em;top:.3em;display:flex;align-items:center;gap:.21em;padding:.14em .38em .14em .18em;background:#05151be8;border-left:2px solid var(--light);font:1em var(--reading);color:var(--ice)}
#envoy[data-market=atelier] .mkTile .mkShardPrice svg{width:1.1em;height:1.1em}
#envoy[data-market=atelier] .mkTile{background:radial-gradient(ellipse at 50% 70%,#2c555a9c,#12212e 82%),var(--plate)}
#envoy[data-market=atelier] .mkBay{background:var(--grain),radial-gradient(ellipse at 50% 85%,#346567a8,transparent 70%),linear-gradient(154deg,#091821,#1a2c3a)}
#envoy[data-market=atelier] .mkBay[data-kind=outfit]:after{height:.65em;border:1px solid #7ae4cd99;left:38%;right:38%;border-radius:100%;background:#70e1cf26;box-shadow:0 0 .75em #65dbc244}
#envoy[data-market=atelier] .mkTile[data-stock]:after{color:var(--gold)}
#envoy[data-market=atelier] .mkPrice{font-size:1.16em}
#envoy[data-market=atelier] .evBanner{background:repeating-linear-gradient(122deg,#7cebd704 0 1px,transparent 1px 6px),linear-gradient(96deg,#1a393f,#101e2b);border-color:#528078}
#envoy[data-market=atelier] .evManifest{border-bottom:1px solid #708d9538}
#envoy .evConfirm p{overflow-wrap:anywhere}
@container (max-height:400px){
 #envoy[data-market=atelier] .mkTile .mkShardPrice{font-size:.96em}
 #envoy[data-market] .evConfirm{padding:1em 1.2em}
 #envoy[data-market] .evConfirm h3{font-size:1.72em;margin:.24em 0}
 #envoy[data-market] .evConfirm .evChoices{margin-top:.8em}
 #envoy[data-market] .evConfirm .fxTerms ul{margin:.45em 0}
 #envoy[data-market] .evConfirm .fxTerms li{padding:.16em 0}
 #envoy[data-market] .evConfirm .fxTerms li svg{width:2.1em;height:2.1em}
}

#envoy .mkStrip .mkTile>b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#envoy .mkCargo{display:grid;place-items:center;width:95%;height:84%;min-height:0;filter:drop-shadow(0 .45em .22em #030717a8)}
#envoy .mkCargo>*{display:block;width:100%;height:100%;max-width:100%;max-height:100%;min-height:0;object-fit:contain;image-rendering:pixelated}
#envoy .mkSupply b{align-self:center;color:var(--ice);font:1.25em var(--small)}
#envoy .mkBay .mkSupply b{font-size:2em}
#envoy .mkFacts b{overflow-wrap:anywhere}
#envoy .mkFacts:has(>div:nth-child(2):last-child){grid-template-columns:repeat(2,minmax(0,1fr))}
#envoy .mkFacts>div+div{border-left:1px solid var(--line);padding-left:.8em}
#envoy .mkFacts .mkNumber b,#envoy[data-market] .evActions button span,#envoy[data-market] .evFunds b{font-family:var(--reading);letter-spacing:0}
#envoy[data-market] .mkStrip button:focus-visible{outline:2px solid var(--ice);outline-offset:-3px}
#envoy .mkTile{position:relative;height:var(--stock);display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;place-items:center;gap:0;background:var(--plate);border-color:#506477;box-shadow:var(--raised);padding:.16em}
#envoy .mkTile>b{display:block;width:100%;font:1.12em/1.12 var(--title);padding:.28em 0;text-transform:uppercase;letter-spacing:.04em;background:#081423cf}
#envoy .mkTile[aria-pressed=true]{box-shadow:0 0 0 1px var(--hard),0 0 0 2px var(--gold);border-color:var(--gold);background:linear-gradient(120deg,#624c38,#282838);outline:none}
#envoy .mkTile[aria-pressed=true]>b{background:var(--gold);color:#131f29}
#envoy .mkTile canvas,#envoy .mkBay canvas{height:100%;width:100%;object-fit:contain;min-height:0}
#envoy .mkGun{display:block;width:94%;height:100%;min-height:0;image-rendering:pixelated;background-position:center;background-size:contain;background-repeat:no-repeat;filter:drop-shadow(0 .21em .07em #030717a6)}
#envoy .mkFabric{position:relative;isolation:isolate;width:99%;height:96%;min-height:0;max-width:100%}
#envoy .mkFabric .pFabric i{height:min(100%,25cqw);top:50%;transform:translateY(-50%)}
#envoy .mkProduct{background:var(--plate);border:1px solid #496078;box-shadow:var(--raised);margin-bottom:1.08em}
#envoy .mkLine{display:flex;gap:.6em;align-items:center;justify-content:space-between;padding:.85em 1.15em;background:#09152472}
#envoy .mkLine h3{overflow-wrap:anywhere;font-size:2.32em;color:var(--gold)}
#envoy .mkLine .mkPrice{color:var(--ice);font:1.05em var(--reading);white-space:nowrap}
#envoy .mkTile[data-stock]:after{content:attr(data-stock);position:absolute;top:.25em;right:.25em;font:max(10px,.92em) var(--label);color:var(--ice);background:#03131bf0;padding:.15em .4em}
@media (aspect-ratio < 1/1){
 #envoy[data-market] .mkTabs button,#envoy[data-market] .evActions button{min-height:34px}
 #envoy .mkLine .mkPrice{font-size:1.1em}
 #envoy .mkLine h3{font-size:2em}
 #envoy .mkFacts b{font-size:1.2em}
}
#envoy .mkLine small,#envoy .mkFacts small,#envoy .sfNumbers small{
font:.96em/1.3 var(--label);letter-spacing:.035em;color:var(--muted)}
#envoy .mkLine small{display:block;margin-top:.22em}
#envoy .mkBay{position:relative;isolation:isolate;height:var(--hero);display:grid;place-items:center;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);overflow:hidden;
background:var(--grain),radial-gradient(ellipse at center,#41597094,transparent 75%),linear-gradient(145deg,#0a1624,#14212e 65%,#253949);box-shadow:var(--socket);padding:.54em}
#envoy .mkProduct .mkBay{cursor:zoom-in}
#envoy .mkBay:before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(#a8c6ea0a 1px,transparent 1px),linear-gradient(90deg,#a8c6ea0a 1px,transparent 1px);background-size:1.76em 1.76em}
#envoy .mkBay:after{content:'';position:absolute;left:1em;right:1em;bottom:.65em;height:.36em;background:repeating-linear-gradient(90deg,#afcbd46e 0 1px,transparent 1px .87em);z-index:-1}
#envoy .mkCompare{display:flex;gap:.5em;background:var(--grain),var(--plate);box-shadow:var(--socket)}
#envoy .mkCompare figure{display:grid;grid-template-rows:1fr auto;justify-items:center;margin:0;width:50%;padding:.6em;gap:.3em;color:var(--muted);font:1em var(--label)}
#envoy .mkCompare figure+figure{border-left:1px solid var(--line);color:var(--gold)}
#envoy .mkCompare canvas{height:clamp(65px,22cqh,13em);width:100%;min-width:0;object-fit:contain;image-rendering:pixelated}
#envoy .mkBay .mkGun{height:113%;max-width:90%;filter:drop-shadow(0 .64em .22em #0308149e)}
#envoy .mkEmblem{position:absolute;right:-4%;top:50%;width:39%;transform:translateY(-50%);filter:grayscale(1);opacity:.115;z-index:-1}
#envoy .mkBay .mkFabric{height:auto;aspect-ratio:4/1;max-height:93%;box-shadow:0 0 0 1px #627488,0 .34em 1em #0009;width:91%}
#envoy .mkBay canvas{filter:drop-shadow(0 .45em .12em #040a16b5)}
#envoy[data-market=black] .mkProduct .mkBay[data-kind=weapon]{height:calc(var(--hero)*.75)}
#envoy .mkSupply{display:flex;justify-content:center;height:88%;width:85%;filter:drop-shadow(0 .55em .21em #0509168c)}
#envoy .mkSupply svg{height:100%;width:auto;max-width:100%}
#envoy .mkFacts{display:grid;grid-template-columns:1.4fr 1fr 1fr;padding:1.14em 1.27em;gap:.55em}
#envoy .mkFacts b{display:block;font-size:1.1em;margin-top:.36em}
#envoy[data-market] .evActions button{font:600 1.13em var(--label);min-height:max(32px,3em);padding-inline:1.45em;letter-spacing:.04em}
#envoy[data-market] #sfOpen{background:var(--plate);border-color:#61788a;color:var(--text)}
#envoy[data-market] #mkBuy:disabled{color:var(--gold);opacity:.88}
#envoy .mkInspect .mkSplit{display:grid;grid-template-columns:1.32fr 1fr;align-items:center;gap:1em;padding:1em;background:var(--plate)}
#envoy .mkSplit section{padding:.6em 1em 1em}
#envoy .mkSplit h3{font-size:1.65em;color:var(--gold);margin:.5em 0 .32em}
#envoy .mkSplit p{font:1.02em/1.35 var(--label);color:#e0e9ef}
#envoy .mkSplit .mkBay{height:15em}
#envoy .mkSplit .sfNumbers small{font-size:.77em;letter-spacing:.03em}
#envoy .mkSplit .sfMeters{gap:.65em 1em}
@container (max-height:430px) and (aspect-ratio >= 1/1){
 #envoy[data-market=black] .mkProduct .mkBay[data-kind=weapon]{height:calc(var(--hero)*.7)}
 #envoy[data-market] .mkPermanent{display:none}
 #envoy[data-market] .mkTabs{margin-bottom:.4em}
 #envoy[data-market] .mkTabs button{font-size:1em}
}
@container (aspect-ratio < 1/1){
 #envoy[data-market] .evOffice h2{font-size:min(2.65em,6.45cqw)}
 #envoy[data-market=tailor] .mkProduct .mkBay{height:calc(var(--hero)*.82)}
 #envoy .mkInspect .mkSplit{grid-template-columns:1fr;gap:0}
 #envoy .mkLine h3{font-size:2em}
 #envoy .mkLine{padding-inline:.76em}
}
@container ((max-height:490px) and (aspect-ratio >= 1/1)) or ((aspect-ratio < 1/1) and (max-height:700px)){
 #envoy[data-market] .evDesk{--hero:9.9em;--stock:5.95em}
 #envoy[data-market] .evOffice h2{font-size:2.54em}
 #envoy[data-market] .evRail{padding:.25em 0 .65em}
 #envoy .mkStrip{margin-bottom:.87em}
 #envoy .mkLine{padding:.5em .85em}
 #envoy .mkLine h3{font-size:1.93em}
 #envoy .mkProduct{margin-bottom:.75em}
 #envoy[data-market] .sfNumbers{padding-block:.54em .68em}
 #envoy .mkSplit .mkBay{height:12.8em}
}
@container (max-height:390px) and (aspect-ratio >= 1/1) {
 #envoy[data-market] .evDesk{--hero:7.45em;--stock:4.94em}
 #envoy .mkLine h3{font-size:1.68em}
 #envoy .mkLine{padding:.3em .62em}
 #envoy .mkLine small,#envoy .mkFacts small,#envoy[data-market] .mkTabs button{font-size:max(10px,1em)}
 #envoy[data-market] .mkTabs button{min-height:28px}
 #envoy .mkFacts{padding:.56em .85em}
 #envoy .mkFacts b{margin-top:.16em}
 #envoy .mkStrip{margin-bottom:.44em}
 #envoy .mkTile>b{font-size:max(10px,1.1em);letter-spacing:0}
 #envoy .mkProduct .sfMeters{padding-inline:.68em;gap:.5em .7em}
 #envoy .mkProduct .sfReading{row-gap:.21em}
 #envoy .mkProduct .sfNumbers small{font-size:.77em;letter-spacing:.03em}
}
@container (max-height:350px) and (aspect-ratio >= 1/1) {
 #envoy[data-market] .evDesk{--hero:6.75em;--stock:4.55em}
 #envoy .mkStrip,#envoy .mkProduct{margin-bottom:.42em}
 #envoy[data-market] .evRail{padding-block:.08em .38em}
 #envoy[data-market] .evActions button{min-height:2.8em;padding-inline:1em}
 #envoy[data-market] .evActions{min-height:3.2em}
 #envoy .mkFacts{padding-block:.7em}
}
@container (max-height:600px) and (aspect-ratio < 1/1) {
 #envoy[data-market] .evDesk{--hero:8.75em}
}
`;
