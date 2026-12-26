// A static server of this folder with the page's policy. `require('./serve.cjs')(folder)` gives its address.
const http = require('http'),
  fs = require('fs'),
  path = require('path');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
};
const policy =
  "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:";
module.exports = (root) =>
  new Promise((done) => {
    const server = http
      .createServer((ask, answer) => {
        const file = path.join(root, path.normalize(decodeURIComponent(ask.url.split('?')[0])));
        if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
          return answer.writeHead(404).end();
        answer.writeHead(200, {
          'content-type': types[path.extname(file)] ?? 'application/octet-stream',
          'content-security-policy': policy,
        });
        answer.end(
          file === path.join(root, 'range/range.js') ? require('./range-script.cjs')(file) : fs.readFileSync(file),
        );
      })
      .listen(0, '127.0.0.1', () => done({ address: `http://127.0.0.1:${server.address().port}/`, server }));
  });
if (require.main === module)
  module.exports(__dirname + '/page').then(({ address }) => console.log(address + 'index.html'));
