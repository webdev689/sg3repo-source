// Reuse the Starfarer dossier, title, rack, note rows and controls in all three hosts.
export const inspectionLook = `
#pause .sfGlass,#pause .siStock,#pause .sfNoLink{display:flex;align-items:center;gap:.9em;background:var(--plate);border:1px solid var(--edge);box-shadow:var(--raised);padding:.9em 1.16em}
#pause .sfGlass{background:#09192891;margin-top:.9em;padding:.65em .8em;line-height:1.4}
#pause .sfGlass svg,#pause .siStock>svg{width:2em;flex:none;color:var(--ice)}
#pause .sfGlass div{overflow-wrap:anywhere}
#pause .sfNoLink{font:1em/1.4 var(--small);color:var(--muted)}
#pause .sfFrameInfo .sfPerksTitle,#pause .sfFrameInfo+.sfPerksTitle{margin-block:.8em .32em}
#pause .sfFrameInfo .sfPerksTitle small{text-align:right}
#pause .sfGunFile .sfRack:has(.mkGun){width:100%;height:100%;display:grid;place-items:center;grid-template-rows:minmax(0,1fr)}
#pause .sfGunFile .sfRack .mkGun{background-position:center;background-size:contain;background-repeat:no-repeat;image-rendering:pixelated;position:relative;width:90%;height:96%;filter:drop-shadow(.13em .6em .24em #040916ad)}
#pause #sfItemTitle svg{color:var(--gold);width:1.05em}
#pause .siSheet .sfGunTitle{padding-block-start:1.05em}
#pause .siSheet .sfGunTitle h2{font-size:2.08em;overflow-wrap:anywhere}
#pause .siArt{width:100%;display:grid;place-items:center;container-type:size}
#pause .siArt>svg{width:min(76cqw,87cqh);height:88%;position:relative;filter:drop-shadow(0 .64em .34em #04101ec2)}
#pause .siStats{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);background:#07152299;box-shadow:var(--socket);margin:.6em;padding:.82em 0 .92em}
#pause .siStats>div{text-align:center;display:flex;align-items:center;flex-direction:column;justify-content:space-between;gap:.4em}
#pause .siStats>div+div{border-left:1px solid #435464}
#pause .siStats b,#pause .siStock b{font:1.11em/1.1 var(--small);color:var(--gold)}
#pause #sfItemCard .siStats small{font-size:.79em;letter-spacing:.025em}
#pause .siStock{gap:1em;min-height:5.4em}
#pause .siStock>div+div{margin-left:auto;text-align:right}
#pause .siStock b{display:block;margin-top:.3em}
#pause .siStock>.siGrades{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:.65em}
#pause .siGrades div{border-top:.24em solid var(--rarity);padding:.4em .12em;text-align:center}
#pause #sfItemCard .siGrades small{font-size:.66em;letter-spacing:0}
#pause .siGrades div b{color:var(--rarity)}
#pause .siSheet .sfIntrinsic{color:var(--grade)}
#pause .siSheet .sfIntrinsic h3{color:var(--text)}
#pause #sfItemCard .sfIntrinsic small{font-size:.8em;color:var(--grade);margin-bottom:.25em}
#pause .siSheet .sfPerk>i{color:var(--grade);background:#0f2535}
#pause .siSheet .sfPerk{padding-block:1.1em}
#pause .siSheet .sfPerk p{margin-top:.48em}
#pause .sfEquipment button.sfItem{color:var(--text);text-align:left;text-transform:none;cursor:pointer}
#pause .sfEquipment button.sfItem:is(:hover,:focus-visible){border-color:var(--gold)}
#pause .sfEquipment .sfItem .sfSocket svg{width:2em;max-height:2.3em}
#pause .sfEquipment .sfItem .siPrompt{color:var(--ice);font-size:.75em;letter-spacing:.06em}
@media (max-width:560px),(max-aspect-ratio:4/5){
 #pause .sfFrameInfo .sfPerksTitle,#pause .sfFrameInfo+.sfPerksTitle{margin-block:.55em .18em}
 #pause .sfGlass{margin-top:.52em;padding:.4em .64em}
 #pause #sfGunCard .sfGlass div{font-size:.94em}
 #pause #sfGunCard .sfGlass small{display:inline;margin-right:.6em}
 #pause #sfGunCard .sfFrameInfo~ul .sfPerk{padding-block:.38em .44em}
 #pause #sfGunCard .sfFrameInfo~ul .sfAdvance{margin-block:.34em}
 #pause .sfGlass svg{width:1.5em}
 #pause #sfGunCard:has(.sfFrameInfo) .sfGunFile .sfWeapon{min-height:16.85em}
 #pause .siSheet .sfPerk{padding-block:.78em}
 #pause .siSheet .sfGunTitle h2{font-size:1.87em}
 #pause .siStock{min-height:4.7em;gap:.68em;padding:.65em .92em}
 #pause .siStock:has(.siGrades){display:grid;grid-template-columns:auto 1fr}
 #pause .siStock>.siGrades{grid-column:1/-1;justify-content:space-between;width:100%}
 #pause #sfItemCard .siStats small{font-size:.76em;letter-spacing:0}
 #pause .siStats b{font-size:1.02em}
}
@media (max-height:480px) and (min-aspect-ratio:1/1){
 #pause .siSheet .sfPerk{padding-block:.65em}
 #pause .sfGunFile .siStock{min-height:4em;padding:.62em .78em}
 #pause .sfGlass{padding:.42em .62em;margin-top:.58em}
 #pause .sfFrameInfo .sfPerksTitle{margin-top:.7em}
}
`;
