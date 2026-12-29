// Cache the ray march, never a processed layer. A change of pose, source, options or renderer invalidates that entry.
const fs = require('node:fs'),
  { raster } = require('./view.js'),
  html = fs.readFileSync(__dirname + '/bake.html', 'utf8');
const { createHash } = require('node:crypto'),
  { gzipSync, gunzipSync } = require('node:zlib');
const cache = __dirname + '/../out/solids';
module.exports = async (jobs, done, viewport) => {
  const { F, CX, CY } = raster(viewport?.scale);
  const windowed = viewport ? { viewport, mid: [CX - viewport.left, CY - viewport.top] } : {};
  fs.mkdirSync(cache, { recursive: true });
  const left = [];
  for (const j of jobs) {
    const shader =
      Object.entries(j.define || {})
        .map(([k, v]) => '#define ' + k + ' ' + v + '\n')
        .join('') + [__dirname + '/solid.glsl', ...j.src].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    const poses = [];
    for (const o of j.poses) {
      const opts = { f: F, line: 0.7, ...windowed, ...o },
        key =
          cache +
          '/' +
          createHash('sha256')
            .update(process.env.MESA ? 'mesa' : 'webgl')
            .update(html)
            .update(shader)
            .update(JSON.stringify(opts))
            .digest('hex') +
          '.gz';
      if (fs.existsSync(key)) await done(j, o, JSON.parse(gunzipSync(fs.readFileSync(key))));
      else poses.push({ o, opts, key, task: j });
    }
    if (poses.length) {
      const same = left.find((k) => k.shader === shader);
      if (same) same.poses.push(...poses);
      else left.push({ j, shader, poses });
    }
  }
  if (!left.length) return;
  if (process.env.MESA) {
    const kit = {};
    new Function('window', 'document', html.split('<script>')[1].split('</script>')[0])(kit, {
      getElementById: () => null,
    });
    if (viewport) kit.sizeBake(viewport);
    const filter = kit.resolvePixels;
    for (const { j, poses, shader } of left) {
      let i = 0;
      for await (const { a, b, e } of require('./mesa.cjs')(
        html,
        shader,
        poses.map((p) => p.opts),
        viewport,
      )) {
        const { o, opts, key, task } = poses[i++];
        const cel = filter(opts, a, b, e);
        fs.writeFileSync(key + '.' + process.pid, gzipSync(JSON.stringify(cel), { level: 1 }));
        fs.renameSync(key + '.' + process.pid, key);
        await done(task, o, cel);
      }
      if (i !== poses.length) throw Error('Incomplete GL readback: ' + j.src);
    }
    return;
  }
  const { chromium } = require('playwright');
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const run = async () => {
    while (left.length) {
      const { poses, shader } = left.shift(),
        p = await b.newPage();
      await p.setContent(html);
      if (viewport) await p.evaluate((shape) => sizeBake(shape), viewport);
      await p.evaluate((m) => setup(m), shader);
      for (const { o, opts, key, task } of poses) {
        const source = await p.evaluate((o) => JSON.stringify(render(o)), opts);
        fs.writeFileSync(key + '.' + process.pid, gzipSync(source, { level: 1 }));
        fs.renameSync(key + '.' + process.pid, key);
        await done(task, o, JSON.parse(source));
      }
      await p.close();
    }
  };
  try {
    await Promise.all(Array.from({ length: Number(process.env.BAKE_WORKERS || 2) }, run));
  } finally {
    await b.close();
  }
};
