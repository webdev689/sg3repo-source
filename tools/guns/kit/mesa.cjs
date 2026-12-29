// Same vertex and fragment sources as bake.html. Feed the kit's own resolve function three float attachments.
const { spawn } = require('node:child_process');
const { once } = require('node:events');
function uniforms(o) {
  const columns = (m) => m[0].flatMap((_, i) => m.map((r) => r[i]));
  const basis = o.as
    ? o.R.map((r) => o.as.R.map((q) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2]))
    : [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
  const box = o.box || [-0.15, -0.2, -0.36, 0.15, 0.2, 1.46];
  return {
    pull: [o.pull || 0],
    ventLift: [o.lift || 0],
    T: o.T,
    R: columns(o.R),
    Q: columns(basis),
    mid3: [0, 1, 2].map((i) => (box[i] + box[i + 3]) * 0.5),
    half3: [0, 1, 2].map((i) => (box[i + 3] - box[i]) * 0.5),
    f: [o.f],
    ortho: [o.ortho || 0],
    mid: o.mid || [96, 54],
    fireAt: o.fireAt || [0.1, 0.05, 1.6],
  };
}
module.exports = async function* (html, shader, poses, viewport) {
  const [, w, h] = html.match(/W\s*=\s*(\d+),\s*H\s*=\s*(\d+)/),
    width = viewport ? viewport.width * 4 : +w,
    height = viewport ? viewport.height * 4 : +h;
  const [, vertex] = html.match(/const vs\s*=\s*'([^']+)'/);
  const [, prefix, body] = html.match(/const fs\s*=\s*'([^']+)'\s*\+\s*model\s*\+\s*`([\s\S]*?)`/);
  const vs = vertex.replaceAll('\\n', '\n'),
    fs = prefix.replaceAll('\\n', '\n') + shader + body.replaceAll('${H}', String(height));
  const child = spawn('python3', [__dirname + '/mesa.py'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const result = once(child, 'close');
  child.stdin.end(JSON.stringify({ vs, fs, width, height, poses: poses.map(uniforms) }));
  const bytes = width * height * 4 * 4;
  let frame = Buffer.allocUnsafe(3 * bytes),
    pos = 0,
    count = 0;
  try {
    for await (const chunk of child.stdout) {
      let offset = 0;
      while (offset < chunk.length) {
        const take = Math.min(chunk.length - offset, frame.length - pos);
        chunk.copy(frame, pos, offset, offset + take);
        pos += take;
        offset += take;
        if (pos === frame.length) {
          const read = (i) => new Float32Array(frame.buffer, frame.byteOffset + i * bytes, bytes / 4);
          yield { a: read(0), b: read(1), e: read(2) };
          count++;
          frame = count < poses.length ? Buffer.allocUnsafe(3 * bytes) : null;
          pos = 0;
        }
      }
    }
    const [code] = await result;
    if (code !== 0 || count !== poses.length || pos)
      throw Error('GLES worker exit ' + code + ', ' + count + ' frames of ' + poses.length);
  } finally {
    if (child.exitCode === null) child.kill();
  }
};
