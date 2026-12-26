// bake.cjs jobs.json : each job is {src:[solids],define:{},poses:[{out,...stand,fireAt}]}: one solid seen through the
// one camera in every pose
const { chromium } = require('playwright'),
  fs = require('fs'),
  { F } = require('./view.js'),
  html = fs.readFileSync(__dirname + '/bake.html', 'utf8');
module.exports = async (jobs, done) => {
  const b = await chromium.launch({
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    }),
    left = [...jobs];
  const run = async () => {
    for (let j; (j = left.shift());) {
      const p = await b.newPage();
      p.on('console', (m) => /error/i.test(m.type()) && console.log(m.text().slice(0, 300)));
      await p.setContent(html);
      await p.evaluate(
        (m) => setup(m),
        Object.entries(j.define || {})
          .map(([k, v]) => `#define ${k} ${v}\n`)
          .join('') + [__dirname + '/solid.glsl', ...j.src].map((f) => fs.readFileSync(f, 'utf8')).join('\n'),
      );
      for (const o of j.poses) await done(j, o, await p.evaluate((o) => render(o), { f: F, line: 0.7, ...o }));
      await p.close();
    }
  };
  await Promise.all([1, 2, 3, 4].map(run));
  await b.close();
};
