// The compact practice room can omit recordings present in the full mission.
// A missing recording still takes priority over the native shot bank in that
// pack. Resolve it when serving or bundling the room. Keep the source intact.
const fs = require('node:fs');
const path = require('node:path');

function rangeScript(file) {
  const source = fs.readFileSync(file, 'utf8');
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
