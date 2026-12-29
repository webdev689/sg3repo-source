// node build.cjs --ready directory [gun ...] writes receiver and magazine surfaces for the mission.
// The hand, sight attachments, and reloads have their own exposures in the standard bake.
const fs = require('node:fs');
const path = require('node:path');
const bake = require('./bake.cjs');
const ink = require('./ink.js');

// Only the bottom right of the camera sees metal in the ready pose. Include an eight-pixel margin
// over the centre on both sides, and refuse a cut edge. Restore the full field before shading.
const viewport = { scale: 2, left: 176, top: 92, width: 208, height: 152 };
const armory = () =>
  fs
    .readdirSync(path.join(__dirname, '../guns'))
    .filter(
      (id) =>
        !['gatling', 'lobber', 'flamethrower', 'test'].includes(id) &&
        fs.existsSync(path.join(__dirname, '../guns', id, 'gun.js')),
    )
    .sort();

function full(rows) {
  const { scale, left, top, width, height } = viewport;
  if (rows.length !== width * height) throw Error('Wrong ready surface dimensions');
  const result = Array(ink.W * scale * (top + height)).fill(0);
  for (let i = 0; i < rows.length; i++) {
    if (!rows[i]) continue;
    const x = i % width,
      y = Math.floor(i / width);
    if (x < 2 || y < 2) throw Error('Ready geometry reached the sampling margin');
    result[(top + y) * ink.W * scale + left + x] = rows[i];
  }
  return result;
}

function write(output, name, data) {
  const dest = path.join(output, name + '.json');
  const temp = dest + '.' + process.pid;
  fs.writeFileSync(temp, JSON.stringify(data));
  fs.renameSync(temp, dest);
}

async function draw(name, gun, jobs, output) {
  fs.mkdirSync(output, { recursive: true });
  // A built-in scope such as Longwatch's is composited over the bare rail, even in the stock slot.
  const parts = gun.scope ? ['rail', 'mag basic'] : ['iron', 'rail', 'mag basic'];
  const tasks = parts.map((layer) => {
    const part = jobs.find((job) => job.layer === layer);
    const poses = part?.poses.filter((o) => o.name === 'ready');
    if (poses?.length !== 1) throw Error('Missing or ambiguous ready pose for ' + name + ' ' + layer);
    return { ...part, poses };
  });
  await bake(
    tasks,
    (job, pose, data) => {
      const surface = full(data);
      job.done(job, pose, surface);
      write(output, name + '.' + job.layer + '.surface', surface);
    },
    viewport,
  );
}
function save(name, ready, output) {
  const ordered = {};
  for (const key of ['iron', 'rail', 'mag basic']) {
    if (!ready[key]) continue;
    if (ready[key].length !== ink.W * ink.H * viewport.scale ** 2)
      throw Error('Ready layer size for ' + name + ' ' + key);
    ordered[key] = ready[key];
  }
  write(output, name + '.raw', ordered);
  console.log(name, Object.keys(ordered).join(', '));
}
module.exports = { armory, draw, full, save, viewport };
