// outfitting.cjs out out/coded-guns/fits.json: the workshop's pictures. Reads what inventory.cjs and
// attachments/build.cjs drew.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { FOUNDERS, longwatchRail } = require('./inventory.cjs');

// Every gun's side view with each sight, underbarrel and magazine, and its loose parts, as `model/sight rail feed`.
async function outfitting(root) {
  const read = (...names) => fs.readFileSync(path.join(root, ...names)).toString('base64');
  const parts = JSON.parse(fs.readFileSync(path.join(root, 'attachments', 'manifest.json'))).items;
  const fits = {};
  for (const [foundry, ids] of Object.entries(FOUNDERS)) {
    if (foundry === 'Ordnance') continue;
    for (const id of ids) {
      const name = id === 'm16' ? 'Sentry' : id[0].toUpperCase() + id.slice(1);
      const files = fs.readdirSync(path.join(root, 'inventory', id));
      if (!files.includes('0-0-0-0-128.png')) throw Error('Missing inventory for ' + name);
      for (const file of files) {
        const match = /^([0-3])-0-([0-2])-([0-2])-128\.png$/.exec(file);
        if (match) fits[name + '/' + match.slice(1).join('')] = read('inventory', id, file);
      }
      // The base solid in the model kit carries Longwatch's scope in slot zero.
      if (id === 'longwatch')
        for (const [key, image] of Object.entries(await longwatchRail())) {
          fits[name + '/3' + key.slice(1)] = fits[name + '/' + key];
          fits[name + '/' + key] = image;
        }
      for (const item of ['dot', 'optic', 'scope', 'long', 'laser', 'extended', 'light']) {
        const compatible = parts.filter((part) => part.foundry === foundry && part.part === item);
        const art = compatible.find((part) => part.guns.includes(id)) ?? compatible[0];
        if (art) fits[name + '/' + (item === 'long' ? 'grip' : item)] = read('attachments', art.large);
      }
    }
  }
  return fits;
}
const [root, output] = process.argv.slice(2);
if (!root || !output) throw Error('Use export-root fits.json');
outfitting(root).then((fits) => fs.writeFileSync(output, JSON.stringify(fits)));
