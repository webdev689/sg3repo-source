// Optional native model layer for the production armory catalog. Input is the gun export root,
// containing inventory/ and attachments/. No source art is copied into the repository.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

async function addOutfitting(book, root) {
  const read = (...names) => fs.readFileSync(path.join(root, ...names));
  const parts = JSON.parse(read('attachments', 'manifest.json')).items;
  for (const [foundry, maker] of Object.entries(book.founders)) {
    for (const name of maker.arms) {
      const id = name === 'Sentry' ? 'm16' : name.toLowerCase();
      const prefix = 'fit/' + name + '/';
      const files = fs.readdirSync(path.join(root, 'inventory', id));
      if (!files.includes('0-0-0-0-128.png')) throw Error('Missing inventory for ' + name);
      for (const file of files) {
        const match = /^([0-3])-0-([0-2])-([0-2])-128\.png$/.exec(file);
        if (!match) continue;
        const image = read('inventory', id, file).toString('base64');
        book.icons[prefix + match.slice(1).join('')] = image;
        // Existing catalog keys use Rouge's original sight order and no suffix on most iron sights.
        if (match[2] === '0' && match[3] === '0') {
          const sight = Number(match[1]);
          const key =
            name === 'Rouge'
              ? ['Rouge0', null, 'Rouge1', 'Rouge'][sight]
              : name + (sight || name === 'Claret' ? sight : '');
          if (key) book.icons[key] = image;
        }
      }
      if (name === 'Longwatch') {
        // The base solid in the model kit carries the long scope in slot zero.
        const rails = await require('./inventory.cjs').longwatchRail();
        for (const [key, image] of Object.entries(rails)) {
          book.icons[prefix + '3' + key.slice(1)] = book.icons[prefix + key];
          book.icons[prefix + key] = image;
        }
        book.icons.Longwatch3 = book.icons[prefix + '300'];
        book.icons.Longwatch = book.icons[prefix + '000'];
      }
      for (const item of ['dot', 'optic', 'scope', 'long', 'laser', 'extended', 'light']) {
        const compatible = parts.filter((part) => part.foundry === foundry && part.part === item);
        const art = compatible.find((part) => part.guns.includes(id)) ?? compatible[0];
        if (art)
          book.icons[prefix + (item === 'long' ? 'grip' : item)] = read('attachments', art.large).toString('base64');
      }
    }
  }
  return book;
}
module.exports = { addOutfitting };
if (require.main === module) {
  const [root, input, output] = process.argv.slice(2);
  if (!root || !input || !output || path.resolve(input) === path.resolve(output))
    throw Error('Use export-root catalog.json new-catalog.json');
  addOutfitting(JSON.parse(fs.readFileSync(input)), root).then((book) =>
    fs.writeFileSync(output, JSON.stringify(book)),
  );
}
