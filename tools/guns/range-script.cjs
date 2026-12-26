// The compact practice room can omit recordings present in the full mission.
// A missing recording still takes priority over the native shot bank in that
// pack. Resolve it when serving or bundling the room. Keep the source intact.
const fs = require('node:fs');
const path = require('node:path');

// This compact WebGL room calculates a scope aperture on the view camera,
// but its presentation pass has no depth of field. Forward the camera
// metadata and the actual recoil displacement to the workbench below the HUD.
// Only adapt this pack revision. The full renderer owns its own focus.
function wireGlass(source) {
  const lens = 'e.zoom===2.25&&(sl[E]=[31,31,31])',
    present = '$C(pT()),_.present()',
    overlay = 'if(V){e.live?.get(V)';
  if (![lens, present, overlay].every((key) => source.includes(key))) return source;
  return source
    .replace(lens, '(e.zoom===2.25?sl[E]=e.glass??[31,31,31]:delete sl[E])')
    .replace(present, '((camera)=>{d.focus?.(camera.glass,Ye.h);$C(camera)})(pT()),_.present()')
    .replace(overlay, 'e.offset?.(O);' + overlay);
}
function rangeScript(file) {
  const source = wireGlass(fs.readFileSync(file, 'utf8'));
  const art = path.join(path.dirname(file), 'art');
  if (!source.includes('recording:"fire.furrow"') || fs.existsSync(path.join(art, 'fire.furrow.mp3'))) return source;
  if (JSON.parse(fs.readFileSync(path.join(art, 'sounds.json'), 'utf8')).routes?.['fire.furrow']) return source;
  const sheet = fs.readFileSync(path.join(art, 'cues.bin'));
  const { events, takes } = JSON.parse(sheet.toString('utf8', 4, 4 + sheet.readUInt32LE(0)));
  if (![0, 1].every((i) => events['fireFurrow' + i]?.some(([name]) => name === 'Furrow' && takes[name]?.[1] > 0))) {
    throw Error('The practice room has no Furrow shot recording or cue.');
  }
  return source.replace(/(\bfireFurrow:\{[^{}]*),recording:"fire\.furrow"/, '$1');
}
module.exports = rangeScript;
